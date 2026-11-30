import { addDays, today } from "../../lib/calendar";
import type { Kind, Profile, Question } from "../../lib/model";

/** Request intent; `auto` lets the AI decide. */
export type CaptureIntent = "auto" | "schedule" | "tasks" | "grades" | "material";
export type DraftIntent = Exclude<CaptureIntent, "auto">;

export type ItemDraft = {
  kind: Kind; title: string; details?: string;
  date?: string; start?: string; end?: string; repeatTo?: string;
  value?: number; subject?: string;
};
export type CaptureDraft = {
  intent: DraftIntent;
  summary: string;
  document: { id: string; name: string; size: number } | null;
  items: ItemDraft[];
  subjects: string[];
  quiz: { title: string; questions: Question[] } | null;
  flashcards: { front: string; back: string }[];
  note: { title: string; details: string } | null;
  warnings: string[];
};

/** Draft item with a client key and selection state (the API does not return ids). */
export type DraftRow = ItemDraft & { key: string; selected: boolean };

/** Pages the workspace can open after saving. */
export type CaptureDestination = "calendar" | "tasks" | "grades" | "quizzes" | "flashcards" | "notes";

export const intentOptions: { value: CaptureIntent; label: string }[] = [
  { value: "auto", label: "AI tự nhận biết" },
  { value: "schedule", label: "Thời khóa biểu" },
  { value: "tasks", label: "Bài tập, thông báo" },
  { value: "grades", label: "Bảng điểm" },
  { value: "material", label: "Tài liệu học" },
];

export const maxCaptureBytes = 10 * 1024 * 1024;
export const captureAccept = ".jpg,.jpeg,.png,.webp,.pdf,.docx,.txt,image/jpeg,image/png,image/webp";
const allowed = /\.(jpe?g|png|webp|pdf|docx|txt)$/i;
const imageTypes: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };

/** Gives pasted/camera blobs a usable file name, then checks type and size before upload. */
export function prepareFile(file: File): { file: File } | { error: string } {
  let named = file;
  if (!allowed.test(file.name) && imageTypes[file.type]) {
    named = new File([file], "anh-chup-" + Date.now() + imageTypes[file.type], { type: file.type });
  }
  if (!allowed.test(named.name)) return { error: "Chỉ nhận ảnh JPG, PNG, WEBP hoặc tệp PDF, DOCX, TXT." };
  if (!named.size) return { error: "Tệp đang trống. Hãy chọn tệp khác." };
  if (named.size > maxCaptureBytes) return { error: "Tệp lớn hơn 10 MB. Hãy chọn tệp nhỏ hơn hoặc chụp lại." };
  return { file: named };
}

export function formatSize(bytes: number) {
  if (bytes >= 1024 * 1024) return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(bytes / 1048576) + " MB";
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(Math.max(1, bytes / 1024)) + " KB";
}

export const weekdayNames = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"];
/** 0 = Monday ... 6 = Sunday. */
export function weekdayIndex(day: string) {
  return (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7;
}

/** Same default the API uses: the semester containing today, otherwise today + 15 weeks. */
export function defaultRange(profile: Profile) {
  const date = today();
  const semester = profile.semesters.find((term) => term.startsOn.slice(0, 10) <= date && date <= term.endsOn.slice(0, 10));
  if (semester) return { startsOn: semester.startsOn.slice(0, 10), endsOn: semester.endsOn.slice(0, 10) };
  return { startsOn: date, endsOn: addDays(date, 105) };
}

/** Recovers the range the server used for weekly items, falling back to the profile default. */
export function rangeOf(rows: ItemDraft[], profile: Profile) {
  const weekly = rows.filter((row) => row.date && row.repeatTo);
  const fallback = defaultRange(profile);
  if (!weekly.length) return fallback;
  const first = weekly.reduce((min, row) => row.date! < min ? row.date! : min, weekly[0].date!);
  const last = weekly.reduce((max, row) => row.repeatTo! > max ? row.repeatTo! : max, weekly[0].repeatTo!);
  const startsOn = fallback.startsOn <= first && addDays(fallback.startsOn, 7) > first ? fallback.startsOn : first;
  return { startsOn, endsOn: last };
}

/**
 * Moves weekly rows into a new term range on the client (no second AI call):
 * each row keeps its weekday, starts on the first matching day ≥ startsOn and repeats until endsOn.
 */
export function shiftWeekly(rows: DraftRow[], startsOn: string, endsOn: string): DraftRow[] {
  const startWeekday = weekdayIndex(startsOn);
  return rows.map((row) => {
    if (!row.date || !row.repeatTo) return row;
    const offset = (weekdayIndex(row.date) - startWeekday + 7) % 7;
    return { ...row, date: addDays(startsOn, offset), repeatTo: endsOn };
  });
}

const timed: Kind[] = ["CLASS", "PRACTICE"];
/** Mirrors the API's `itemData` checks so problems show inline before saving. */
export function rowProblem(row: ItemDraft): string | null {
  const title = row.title.trim();
  if (!title) return "Nhập tiêu đề.";
  if (title.length > 150) return "Tiêu đề tối đa 150 ký tự.";
  if (timed.includes(row.kind) && (!row.date || !row.start || !row.end)) return "Cần ngày, giờ bắt đầu và giờ kết thúc.";
  if ((row.start || row.end) && (!row.date || !row.start || !row.end)) return "Nhập đủ ngày, giờ bắt đầu và giờ kết thúc.";
  if (row.start && row.end && row.start >= row.end) return "Giờ kết thúc phải sau giờ bắt đầu.";
  if (row.repeatTo && row.date && row.repeatTo < row.date) return "Ngày bắt đầu nằm sau ngày kết thúc học kỳ.";
  if (row.kind === "GRADE" && row.value != null && (row.value < 0 || row.value > 10)) return "Điểm từ 0 đến 10.";
  return null;
}

/** Payload for `items/bulk`: drops client-only fields and empty values. */
export function toBulk(row: DraftRow): ItemDraft {
  const { kind, title, details, date, start, end, repeatTo, value, subject } = row;
  const item: ItemDraft = { kind, title: title.trim() };
  if (details?.trim()) item.details = details.trim();
  if (date) item.date = date;
  if (start) item.start = start;
  if (end) item.end = end;
  if (repeatTo && date) item.repeatTo = repeatTo;
  if (value != null) item.value = value;
  if (subject?.trim()) item.subject = subject.trim();
  return item;
}

export function withKeys(items: ItemDraft[]): DraftRow[] {
  return items.map((item) => ({ ...item, key: crypto.randomUUID(), selected: true }));
}

export const destinationFor: Record<Exclude<DraftIntent, "material">, CaptureDestination> = {
  schedule: "calendar", tasks: "tasks", grades: "grades",
};
