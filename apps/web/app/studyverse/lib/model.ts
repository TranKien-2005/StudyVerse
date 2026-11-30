export const tracks = {
  PRIMARY: { level: 1, label: "Tiểu học", from: 1, to: 5, feature: "Checklist và mục tiêu tuần" },
  MIDDLE: { level: 2, label: "Trung học cơ sở", from: 6, to: 9, feature: "Kế hoạch theo môn và hướng học tiếp" },
  HIGH: { level: 3, label: "Trung học phổ thông", from: 10, to: 12, feature: "Kế hoạch ôn thi và đếm ngược" },
  CONTINUING: { level: 3, label: "Giáo dục thường xuyên", from: 10, to: 12, feature: "Lịch học theo buổi và kế hoạch ôn thi" },
  VOCATIONAL: { level: 4, label: "Giáo dục nghề nghiệp", from: 0, to: 0, feature: "Mô-đun, thực hành và thực tập" },
  UNIVERSITY: { level: 4, label: "Cao đẳng / Đại học", from: 0, to: 0, feature: "Tín chỉ, học phần và đồ án" },
} as const;

export type Track = keyof typeof tracks;
export const kindLabels = {
  CLASS: "Buổi học", TASK: "Bài tập / Việc cần làm", EXAM: "Kiểm tra / Kỳ thi", GOAL: "Mục tiêu",
  NOTE: "Ghi chú", LINK: "Liên kết tài liệu", GRADE: "Điểm tự nhập", PRACTICE: "Ca thực hành",
  SKILL: "Kỹ năng", INTERNSHIP: "Nhật ký thực tập", MILESTONE: "Cột mốc",
} as const;
export type Kind = keyof typeof kindLabels;
export type Subject = { id: string; name: string; credits: number | null; completed: boolean };
export type Semester = { id: string; name: string; startsOn: string; endsOn: string; subjects: Subject[] };
export type Override = { originalDate: string; date: string; start: string; end: string };
export type Item = {
  id: string; profileId: string; subjectId: string | null; kind: Kind; title: string;
  date: string | null; start: string | null; end: string | null; repeatTo: string | null;
  details: string | null; value: number | null; done: boolean; overrides: Override[];
};
export type Profile = { id: string; name: string; track: Track; grade: number | null; archived: boolean;
  semesters: Semester[]; items: Item[] };
export type Session = { user: { id: string; name: string; handle: string; adult: boolean }; childProfileId: string | null };
export type Question = { prompt: string; options: string[]; answer: number; explanation: string; excerpt: string };
export type Quiz = { id: string; title: string; profileId: string | null; editable: boolean; approved: boolean };
export type Attempt = { id: string; title: string; questions: Pick<Question, "prompt" | "options">[] };
export type Result = { score: number; total: number; questions: Question[]; answers: number[] };
export type Person = { id: string; displayName: string; handle: string };
export type Friend = { pair: string; incoming: boolean; accepted: boolean; person: Person };
export type MessageKind = "TEXT" | "FILE" | "QUIZ" | "TASK" | "EVENT" | "SYSTEM";
export type LastMessage = { body: string; kind: MessageKind; authorId: string; authorName: string; createdAt: string };
/** `members` holds only the current user's membership row (kept for older callers). */
export type GroupSummary = { id: string; name: string; ownerId: string; description: string;
  members: { accepted: boolean }[]; memberCount: number; unread: number; lastMessage: LastMessage | null };
export type DocumentSummary = { id: string; name: string; size: number };
export type Group = { id: string; name: string; description: string; ownerId: string; people: Person[];
  inviteCode?: string | null;
  members: { userId: string; accepted: boolean }[];
  entries: { id: string; authorId: string; assigneeId: string | null; kind: string;
    title: string; details: string; date: string | null; done: boolean }[];
  documents: { document: DocumentSummary }[]; quizzes: { quiz: Pick<Quiz, "id" | "title"> }[] };
export type MessageEntry = { id: string; kind: string; title: string; date: string | null; assigneeId: string | null; done: boolean };
export type Message = { id: string; kind: MessageKind; body: string; authorId: string; createdAt: string; deleted: boolean;
  replyTo: { id: string; body: string; authorId: string } | null; document: DocumentSummary | null;
  quiz: Pick<Quiz, "id" | "title"> | null; entry: MessageEntry | null };
export type MessagePage = { messages: Message[]; hasMore: boolean };
export type JoinPreview = { id: string; name: string; memberCount: number; joined: boolean };

export const ungradedKinds: Kind[] = ["TASK", "GOAL", "MILESTONE", "SKILL"];
export const trackKinds: Record<Track, Kind[]> = {
  PRIMARY: ["CLASS", "TASK", "GOAL", "EXAM", "MILESTONE"],
  MIDDLE: ["CLASS", "TASK", "EXAM", "GOAL", "NOTE", "LINK", "GRADE", "MILESTONE"],
  HIGH: ["CLASS", "TASK", "EXAM", "GOAL", "NOTE", "LINK", "GRADE", "MILESTONE"],
  CONTINUING: ["CLASS", "TASK", "EXAM", "GOAL", "NOTE", "LINK", "GRADE", "MILESTONE"],
  VOCATIONAL: ["CLASS", "TASK", "EXAM", "GOAL", "PRACTICE", "SKILL", "INTERNSHIP", "NOTE", "LINK", "GRADE", "MILESTONE"],
  UNIVERSITY: ["CLASS", "TASK", "EXAM", "GOAL", "NOTE", "LINK", "GRADE", "MILESTONE"],
};

export const subjectTemplates: Record<Track, string[]> = {
  PRIMARY: ["Toán", "Tiếng Việt", "Mĩ thuật"], MIDDLE: ["Toán", "Ngữ văn", "Khoa học tự nhiên", "Lịch sử và Địa lí"],
  HIGH: ["Toán", "Ngữ văn", "Lịch sử", "Ngoại ngữ 1"],
  CONTINUING: ["Toán", "Ngữ văn", "Lịch sử"],
  VOCATIONAL: [], UNIVERSITY: [],
};
