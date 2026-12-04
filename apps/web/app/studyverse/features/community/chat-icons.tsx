import {
  ArrowDown, ArrowLeft, CalendarPlus, CircleAlert, ClipboardList, Copy, Download, FileText, Info, Link2,
  LogOut, MessageCircle, Paperclip, Pencil, RefreshCw, Reply, Search, SendHorizontal, Trash2, UserMinus, UserPlus, X,
} from "lucide-react";

/** Chat-only icons, drawn with the same size and stroke as `Icon` in components/study-icon.tsx. */
const icons = {
  back: ArrowLeft, down: ArrowDown, event: CalendarPlus, alert: CircleAlert, task: ClipboardList, copy: Copy, download: Download,
  file: FileText, info: Info, link: Link2, leave: LogOut, chat: MessageCircle, attach: Paperclip, edit: Pencil,
  refresh: RefreshCw, reply: Reply, search: Search, send: SendHorizontal, trash: Trash2, remove: UserMinus,
  invite: UserPlus, close: X,
} as const;

export type ChatIconName = keyof typeof icons;

export function ChatIcon({ name, size = 20 }: { name: ChatIconName; size?: number }) {
  const Glyph = icons[name];
  return <Glyph className="study-icon" aria-hidden="true" size={size} strokeWidth={1.75} />;
}
