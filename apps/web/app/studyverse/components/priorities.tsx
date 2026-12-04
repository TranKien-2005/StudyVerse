"use client";

import { App, Select } from "antd";
import { useBrowserData } from "../lib/browser-data";
import type { Item } from "../lib/model";
import styles from "../styles/workflow.module.css";

export const priorities = {
  P1: "Khẩn cấp", P2: "Ưu tiên cao", P3: "Bình thường", P4: "Ưu tiên thấp",
} as const;
export type Priority = keyof typeof priorities;
export type TaskScope = "all" | "due" | "done";
export type Priorities = { get: (id: string) => Priority; set: (id: string, priority: Priority) => boolean };
export const priorityOptions = (Object.keys(priorities) as Priority[]).map((value) => ({ value, label: value + " · " + priorities[value] }));
/** Segmented options for filtering by priority, with the meaning of each level on hover. */
export const priorityFilters = [
  { value: "Tất cả" as const, label: "Tất cả" },
  ...(Object.keys(priorities) as Priority[]).map((value) => ({ value, label: value, tooltip: priorities[value] })),
];
const marks: Record<Priority, string> = { P1: "◆", P2: "▲", P3: "●", P4: "○" };
const empty: Record<string, Priority> = {};

export function usePriorities(userId: string): Priorities {
  const [values, save] = useBrowserData("priorities:" + userId, empty);
  return {
    get: (id) => Object.hasOwn(priorities, values[id]) ? values[id] : "P3",
    set: (id, priority) => save((previous) => ({ ...previous, [id]: priority })),
  };
}

export function PriorityBadge({ value, compact }: { value: Priority; compact?: boolean }) {
  return <span className={"priority-chip priority-" + value.toLowerCase()}><span aria-hidden="true">{marks[value]}</span><strong>{value}</strong>
    <span className={compact ? styles.visuallyHidden : undefined}>{priorities[value]}</span></span>;
}

export function PrioritySelect({ item, source, compact }: { item: Item; source: Priorities; compact?: boolean }) {
  const { message } = App.useApp();
  return <Select<Priority> aria-label={"Ưu tiên của " + item.title} size="small" variant="borderless" className={styles.prioritySelect}
    value={source.get(item.id)} options={priorityOptions} popupMatchSelectWidth={false}
    labelRender={({ value }) => <PriorityBadge value={value as Priority} compact={compact} />}
    onChange={(value) => { if (!source.set(item.id, value)) void message.error("Không lưu được mức ưu tiên trên trình duyệt."); }} />;
}

export function taskLike(item: Item) {
  return item.kind === "TASK" || item.kind === "MILESTONE" || item.kind === "EXAM";
}

export function matchesTaskScope(item: Item, scope: TaskScope, date: string, weekEnd: string) {
  if (scope === "done") return item.done;
  if (scope === "due") return !item.done && !!item.date && item.date >= date && item.date <= weekEnd;
  return true;
}

export function taskCompare(first: Item, second: Item, source: Priorities, sort: "priority" | "deadline") {
  const priority = source.get(first.id).localeCompare(source.get(second.id));
  const due = (first.date ?? "9999").localeCompare(second.date ?? "9999");
  return (sort === "priority" ? priority || due : due || priority) || first.title.localeCompare(second.title, "vi");
}
