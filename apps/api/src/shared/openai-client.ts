import { choice } from "./validation";

export async function openai(path: "moderations" | "responses", key: string, body: object, timeout?: number) {
  const response = await fetch("https://api.openai.com/v1/" + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout ?? (path === "responses" ? 55_000 : 15_000)),
  });
  if (!response.ok) throw new Error("OpenAI returned HTTP " + response.status);
  return response.json();
}

/** Returns the first output_text of a Responses API result. */
export function outputText(response: { output?: { content?: { type: string; text?: string }[] }[] }) {
  return response.output?.flatMap((entry) => entry.content ?? [])
    .find((entry) => entry.type === "output_text")?.text;
}

export const contactPattern = /@[\w.-]+\.[a-z]{2,}|(?:\+84|0)(?:[ .-]?\d){9,10}\b/i;

export function aiProvider() {
  return choice(process.env.STUDYVERSE_AI_PROVIDER ?? "openai", ["openai", "demo"] as const, "Chế độ tạo đề");
}
