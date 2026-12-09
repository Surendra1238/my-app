import { NextResponse } from "next/server";
import { normalize } from "../../../lib/normalize";
import { SYSTEM_PROMPT } from "../../../lib/prompt";


export const maxDuration = 60;

// Vercel serverless request bodies are limited to about 4.5 MB.
const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return fail("The server has no GEMINI_API_KEY set. See the README.", 500);

  let file: FormDataEntryValue | null = null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return fail("Could not read the upload.", 400);
  }
  if (!(file instanceof File)) return fail("No file was uploaded.", 400);
  if (!ALLOWED.includes(file.type)) return fail("Upload a PDF, PNG, JPG or WebP file.", 400);
  if (file.size > MAX_BYTES) return fail("File is larger than 4 MB. Compress or split it.", 400);
  if (file.size === 0) return fail("The file is empty.", 400);

  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const model = process.env.GEMINI_MODEL || "gemini-3.6-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [
          {
            role: "user",
            parts: [
              { inline_data: { mime_type: file.type, data } },
              { text: "Extract the invoice data as JSON." },
            ],
          },
        ],
        generationConfig: { temperature: 0, responseMimeType: "application/json" },
      }),
    });
  } catch {
    return fail("Could not reach the AI service. Try again.", 502);
  }

  if (res.status === 429) return fail("The AI service is rate-limited right now. Wait a minute and try again.", 429);
  if (!res.ok) return fail(`The AI service returned an error (${res.status}). Check GEMINI_API_KEY and GEMINI_MODEL.`, 502);

  try {
    const json = await res.json();
    const parts: { text?: string }[] = json?.candidates?.[0]?.content?.parts ?? [];
    const text = parts.map((p) => p.text ?? "").join("").replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
    if (!text) return fail("The AI returned no result. The document may be unreadable.", 502);
    return NextResponse.json({ extracted: normalize(JSON.parse(text)) });
  } catch {
    return fail("The AI response could not be understood. Try again.", 502);
  }
}
