import type { LastMessage, Message } from "../../lib/model";

/** A message on screen: server messages plus optimistic ones still being sent. */
export type ChatMessage = Message & { status?: "sending" | "failed"; retry?: () => void };

const tones = ["violet", "mint", "blue", "peach"] as const;
export type Tone = (typeof tones)[number];

export function toneOf(seed: string): Tone {
  let hash = 0;
  for (let index = 0; index < seed.length; index++) hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  return tones[Math.abs(hash) % tones.length];
}

export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  const letters = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[words.length - 1][0];
  return letters.toLocaleUpperCase("vi-VN");
}

const pad = (value: number) => String(value).padStart(2, "0");
const dayKey = (date: Date) => date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());

export function sameDay(a: string, b: string) {
  return dayKey(new Date(a)) === dayKey(new Date(b));
}

export function clock(iso: string) {
  const date = new Date(iso);
  return pad(date.getHours()) + ":" + pad(date.getMinutes());
}

/** Short time for the group list: "14:05", "Hôm qua", "T3" or "12/11". */
export function shortTime(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  if (dayKey(date) === dayKey(now)) return clock(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(date) === dayKey(yesterday)) return "Hôm qua";
  if (now.getTime() - date.getTime() < 6 * 86400000) return ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][date.getDay()];
  return pad(date.getDate()) + "/" + pad(date.getMonth() + 1) + (date.getFullYear() === now.getFullYear() ? "" : "/" + date.getFullYear());
}

/** Divider label between days: "Hôm nay", "Hôm qua" or "Thứ Hai, 24/11". */
export function dayLabel(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  if (dayKey(date) === dayKey(now)) return "Hôm nay";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(date) === dayKey(yesterday)) return "Hôm qua";
  const weekday = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"][date.getDay()];
  return weekday + ", " + pad(date.getDate()) + "/" + pad(date.getMonth() + 1)
    + (date.getFullYear() === now.getFullYear() ? "" : "/" + date.getFullYear());
}

/** Formats a `YYYY-MM-DD` (or ISO) date as dd/MM/yyyy without timezone drift. */
export function plainDate(value: string | null) {
  if (!value) return "";
  const [year, month, day] = value.slice(0, 10).split("-");
  return day && month && year ? day + "/" + month + "/" + year : value;
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
}

export function preview(last: LastMessage | null, mine: boolean) {
  if (!last) return "Chưa có tin nhắn";
  const who = mine ? "Bạn" : last.authorName;
  switch (last.kind) {
    case "SYSTEM": return last.body;
    case "FILE": return who + " đã gửi một tệp";
    case "QUIZ": return who + " đã chia sẻ một đề";
    case "TASK": return who + " giao việc: " + last.body;
    case "EVENT": return who + " thêm lịch: " + last.body;
    default: return who + ": " + last.body;
  }
}

/** Merges incoming server messages by id and keeps the list in time order; optimistic messages stay last. */
export function merge(current: ChatMessage[], incoming: Message[]) {
  if (!incoming.length) return current;
  const byId = new Map<string, ChatMessage>();
  const pending: ChatMessage[] = [];
  for (const message of current) {
    if (message.status) pending.push(message);
    else byId.set(message.id, message);
  }
  for (const message of incoming) byId.set(message.id, message);
  const settled = [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return [...settled, ...pending];
}

export const maxUploadBytes = 10 * 1024 * 1024;

/** Same rule as the documents API: PDF, DOCX or TXT up to 10 MB. */
export function fileProblem(file: File) {
  const ext = file.name.split(".").at(-1)?.toLowerCase();
  if (ext !== "pdf" && ext !== "docx" && ext !== "txt") return "“" + file.name + "” chưa gửi được: nhóm nhận tệp PDF, DOCX hoặc TXT.";
  if (!file.size || file.size > maxUploadBytes) return "“" + file.name + "” chưa gửi được: tệp cần nhỏ hơn 10 MB.";
  return null;
}
