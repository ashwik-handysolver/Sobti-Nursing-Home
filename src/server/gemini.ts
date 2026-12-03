// Gemini writes the analysis from the transcript. Called over its REST API, so the server needs no SDK.

const API = 'https://generativelanguage.googleapis.com/v1beta/models';

export class GeminiError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
  }
}

async function call(url: string, key: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(url, { ...init, headers: { 'x-goog-api-key': key, ...(init.headers || {}) } });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const error = body?.error;
    const message = [error?.status, error?.message].filter(Boolean).join(': ') || text.slice(0, 300) || res.statusText;
    throw new GeminiError(message, res.status);
  }
  return body;
}

// Checks the key without generating anything
export const checkKey = (key: string, model: string) => call(`${API}/${encodeURIComponent(model)}`, key);

// One request to the model; returns the JSON text it wrote
export async function generate(
  key: string,
  model: string,
  system: string,
  prompt: string,
  schema: Record<string, unknown> | null,
  signal: AbortSignal
): Promise<string> {
  const body = await call(`${API}/${encodeURIComponent(model)}:generateContent`, key, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        ...(schema ? { responseJsonSchema: schema } : {}),
      },
    }),
  });
  const candidate = body?.candidates?.[0];
  const text = (candidate?.content?.parts || []).map((part: any) => (part?.thought ? '' : part?.text || '')).join('');
  if (!text.trim()) {
    const reason = candidate?.finishReason || body?.promptFeedback?.blockReason || 'empty reply';
    throw new GeminiError(`Gemini returned no analysis (${reason}).`, 502);
  }
  console.log(`Analysis answered by ${body?.modelVersion || model}`);
  return text;
}
