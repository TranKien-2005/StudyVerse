import {
  ArrowRight, ArrowUpDown, BookOpen, CalendarDays, Camera, ChartNoAxesColumn, Check, CircleAlert, ClipboardPenLine, CornerDownLeft,
  FileUp, Files, FolderClosed, GraduationCap, House, Layers, ListTodo, LogOut, Menu, Moon, Orbit, Plus, Search,
  Settings2, Sparkles, Sun, Target, Timer, UsersRound, X,
} from "lucide-react";

const icons = {
  home: House, tasks: ListTodo, book: BookOpen, calendar: CalendarDays,
  note: Files, folder: FolderClosed, timer: Timer, cards: Layers,
  quiz: ClipboardPenLine, grades: GraduationCap, target: Target, chart: ChartNoAxesColumn,
  orbit: Orbit, people: UsersRound, settings: Settings2, menu: Menu, logout: LogOut,
  arrow: ArrowRight, plus: Plus, check: Check, spark: Sparkles,
  camera: Camera, upload: FileUp, alert: CircleAlert,
  search: Search, sun: Sun, moon: Moon, enter: CornerDownLeft, updown: ArrowUpDown, close: X,
} as const;

export type IconName = keyof typeof icons;

export function Icon({ name }: { name: IconName }) {
  const Glyph = icons[name];
  return <Glyph className="study-icon" aria-hidden="true" size={20} strokeWidth={1.75} />;
}

export function BrandGlyph() {
  return <svg className="study-icon" aria-hidden="true" width="24" height="24" viewBox="0 0 28 28" fill="none">
    <path d="M12.5 4.5 15 11l6.5 2.5L15 16l-2.5 6.5L10 16l-6.5-2.5L10 11l2.5-6.5Z"
      fill="currentColor" />
    <path d="M21.6 6.9c2.8-.5 4.8-.1 5.3 1.2 1 2.7-3.9 7.5-10.7 10.8-6.8 3.2-13.1 3.7-14.2 1-.5-1.2.3-2.8 1.9-4.5"
      stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    <circle cx="21.6" cy="6.9" r="1.9" fill="currentColor" />
  </svg>;
}
