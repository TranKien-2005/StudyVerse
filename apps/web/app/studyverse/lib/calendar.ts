import type { Item, Profile } from "./model";

const clock = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
const dateLabel = new Intl.DateTimeFormat("vi-VN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "numeric" });

export function today(instant = new Date()) { return clock.format(instant).slice(0, 10); }
export function nowTime() { return clock.format(new Date()).slice(11, 16); }
export function label(day: string) { return dateLabel.format(new Date(day + "T00:00:00Z")); }
export function difference(from: string, to: string) { return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000); }
export function addDays(day: string, count: number) {
  return new Date(Date.parse(day) + count * 86_400_000).toISOString().slice(0, 10);
}

export function calendarDays(anchor: string, view: "day" | "week" | "month"): string[] {
  if (view === "day") return [anchor];
  if (view === "week") {
    const weekday = new Date(anchor).getUTCDay();
    const monday = addDays(anchor, -((weekday + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  }
  const [year, month] = anchor.split("-").map(Number);
  const first = anchor.slice(0, 7) + "-01";
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from({ length }, (_, i) => addDays(first, i));
}

export type Slot = { item: Item; profile: Profile; original: string; date: string; start: string | null; end: string | null };

export function schedule(profiles: Profile[], from: string, to: string) {
  const slots: Slot[] = [];
  const append = (item: Item, profile: Profile, original: string, date: string, start: string | null, end: string | null) => {
    if (date >= from && date <= to) slots.push({ item, profile, original, date, start, end });
  };
  for (const profile of profiles) {
    for (const item of profile.items) {
      if (!item.date || !["CLASS", "PRACTICE", "EXAM", "TASK", "MILESTONE"].includes(item.kind)) continue;
      if (!item.repeatTo) {
        append(item, profile, item.date, item.date, item.start, item.end);
        continue;
      }
      const overrides = new Map(item.overrides.map((override) => [override.originalDate, override]));
      const first = addDays(item.date, Math.max(0, Math.ceil(difference(item.date, from) / 7)) * 7);
      for (let day = first; day <= to && day <= item.repeatTo; day = addDays(day, 7)) {
        if (!overrides.has(day)) append(item, profile, day, day, item.start, item.end);
      }
      for (const override of overrides.values()) {
        append(item, profile, override.originalDate, override.date, override.start, override.end);
      }
    }
  }
  return slots.sort((first, second) => (first.date + (first.start ?? "99")).localeCompare(second.date + (second.start ?? "99")));
}

export function conflicts(slots: Slot[]) {
  const overlaps = new Set<Slot>();
  for (let i = 0; i < slots.length; i++) {
    const current = slots[i];
    if (!current.start || !current.end) continue;
    for (let j = i + 1; j < slots.length; j++) {
      const other = slots[j];
      if (other.date !== current.date || !other.start || other.start >= current.end) break;
      if (other.end && current.start < other.end) {
        overlaps.add(current);
        overlaps.add(other);
      }
    }
  }
  return overlaps;
}
