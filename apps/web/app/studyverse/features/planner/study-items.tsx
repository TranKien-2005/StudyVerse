"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { Alert, Button, Checkbox, Empty, Input, Modal, Segmented, Select, Upload } from "antd";
import { Camera, CalendarClock, CircleCheck, ClipboardList, FileText, GraduationCap, Link2, NotebookPen, Pencil, Plus, Search, SlidersHorizontal, Target, Trash2, Upload as UploadIcon } from "lucide-react";
import { api } from "../../lib/api";
import type { Run } from "../../lib/api";
import { addDays, label, today } from "../../lib/calendar";
import { kindLabels } from "../../lib/model";
import type { DocumentSummary, Item, Kind, Profile } from "../../lib/model";
import { ItemEditor } from "./planner";
import { matchesTaskScope, priorities, priorityFilters, PrioritySelect, taskCompare, taskLike } from "../../components/priorities";
import type { Priorities, Priority, TaskScope } from "../../components/priorities";
import styles from "../../styles/workflow.module.css";
import type { CaptureIntent } from "../capture/capture-model";

export type Collection = "tasks" | "notes" | "documents" | "grades" | "goals";
const collections: Record<Collection, { title: string; action: string; kind: Kind; kinds: Kind[] }> = {
  tasks: { title: "Nhiệm vụ", action: "Thêm nhiệm vụ", kind: "TASK", kinds: ["TASK", "EXAM", "MILESTONE"] },
  notes: { title: "Ghi chú", action: "Thêm ghi chú", kind: "NOTE", kinds: ["NOTE"] },
  documents: { title: "Tài liệu", action: "Thêm liên kết", kind: "LINK", kinds: ["LINK"] },
  grades: { title: "Điểm số", action: "Nhập điểm", kind: "GRADE", kinds: ["GRADE"] },
  goals: { title: "Mục tiêu", action: "Thêm mục tiêu", kind: "GOAL", kinds: ["GOAL"] },
};
const collectionIcons = { tasks: ClipboardList, notes: NotebookPen, documents: Link2, grades: GraduationCap, goals: Target };
const taskStats = [
  { scope: "all", label: "Mọi nhiệm vụ", icon: ClipboardList },
  { scope: "due", label: "Sắp đến hạn", icon: CalendarClock },
  { scope: "done", label: "Đã hoàn thành", icon: CircleCheck },
] as const;
export const filters = ["Tất cả", ...Object.keys(priorities)] as ("Tất cả" | Priority)[];
const emptyText: Record<Collection, string> = {
  tasks: "Ghi lại bài tập, hạn nộp và lịch thi để không bỏ sót việc nào.",
  notes: "Ghi chú giúp bạn giữ ý chính của từng buổi học ở một chỗ.",
  documents: "Lưu đường dẫn tới bài giảng, video hoặc thư mục Drive của môn học.",
  grades: "Nhập điểm từng bài để xem điểm trung bình tham khảo.",
  goals: "Đặt mục tiêu cụ thể, ví dụ hoàn thành ba đề luyện trong tuần.",
};

/** AI capture shortcut per collection (documents use the upload + "Tạo đề" flow instead). */
const captureShortcuts: Partial<Record<Collection, { label: string; intent: CaptureIntent }>> = {
  tasks: { label: "Chụp thông báo, bài tập", intent: "tasks" },
  grades: { label: "Chụp bảng điểm", intent: "grades" },
  notes: { label: "Tóm tắt từ tài liệu", intent: "material" },
};

function formatSize(bytes: number) {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(bytes / 1024) + " KB";
}

export function StudyItems({ collection, profile, source, documents, run, busy, scope, setScope, heading, tabs, capture, quizReady }: {
  collection: Collection; profile: Profile; source: Priorities; run: Run; documents: DocumentSummary[]; busy: boolean;
  scope: TaskScope; setScope: (scope: TaskScope) => void; heading?: string; tabs?: ReactNode;
  capture?: (intent: CaptureIntent) => void; quizReady?: (quizId: string) => void;
}) {
  const config = collections[collection];
  const shortcut = capture && captureShortcuts[collection];
  const [uploaded, setUploaded] = useState<DocumentSummary | null>(null);
  const [quizFor, setQuizFor] = useState<string | null>(null);
  async function quizFrom(document: DocumentSummary) {
    let quiz: { id: string; title: string } | undefined;
    setQuizFor(document.id);
    const ok = await run(async () => {
      quiz = await api<{ id: string; title: string }>("ai/documents/" + document.id + "/quiz", "POST", { profileId: profile.id });
    }, "Đã tạo đề từ " + document.name + ".");
    setQuizFor(null);
    if (ok && quiz) {
      setUploaded(null);
      quizReady?.(quiz.id);
    }
  }
  const [term, setTerm] = useState("");
  const [subjectId, setSubjectId] = useState<string>();
  const [priority, setPriority] = useState<(typeof filters)[number]>("Tất cả");
  const [sort, setSort] = useState<"priority" | "deadline">("priority");
  const [deadline, setDeadline] = useState<"late" | "today" | "week" | "none">();
  const [showFilters, setShowFilters] = useState(false);
  const [view, setView] = useState<"list" | "board">("list");
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [deleting, setDeleting] = useState<Item | null>(null);
  const [reading, setReading] = useState<Item | null>(null);
  const subjects = profile.semesters.flatMap((semester) => semester.subjects);
  const subjectNames = new Map(subjects.map((subject) => [subject.id, subject.name]));
  const items = profile.items.filter((item) => config.kinds.includes(item.kind));
  const date = today();
  const limit = addDays(date, 7);
  const matchesDeadline = (item: Item) => {
    if (!deadline) return true;
    if (deadline === "none") return !item.date;
    if (deadline === "late") return !item.done && !!item.date && item.date < date;
    if (deadline === "today") return item.date === date;
    return !!item.date && item.date >= date && item.date <= limit;
  };
  const result = items.filter((item) => matchesDeadline(item) && (collection !== "tasks" || matchesTaskScope(item, scope, date, limit)) &&
    (!subjectId || item.subjectId === subjectId) && (priority === "Tất cả" || source.get(item.id) === priority) &&
    (item.title + " " + (item.details ?? "")).toLocaleLowerCase("vi").includes(term.trim().toLocaleLowerCase("vi")));
  if (collection === "tasks") result.sort((first, second) => taskCompare(first, second, source, sort));
  const hasStatus = collection === "tasks" || collection === "goals";
  const CollectionIcon = collectionIcons[collection];
  const stats = collection === "tasks" ? {
    all: items.length,
    due: items.filter((item) => matchesTaskScope(item, "due", date, limit)).length,
    done: items.filter((item) => item.done).length,
  } : null;
  const advancedCount = Number(Boolean(subjectId)) + Number(Boolean(deadline)) + Number(sort !== "priority");
  const subjectFilter = <Select allowClear aria-label="Lọc theo môn học" placeholder="Tất cả môn học" value={subjectId}
    onChange={setSubjectId} options={subjects.map((subject) => ({ value: subject.id, label: subject.name }))} />;

  function row(item: Item) {
    return <li className={"resource-row " + styles.resourceRow} data-complete={hasStatus && item.done} key={item.id}>
      {hasStatus && <Checkbox checked={item.done} disabled={busy} aria-label={(item.done ? "Mở lại " : "Hoàn thành ") + item.title}
        onChange={(event) => void run(() => api("learning/items/" + item.id, "PATCH", { done: event.target.checked }))} />}
      {!hasStatus && <span className={styles.resourceIcon}><CollectionIcon size={17} aria-hidden="true" /></span>}
      <div className="resource-main"><strong className={item.done && hasStatus ? styles.completedText : undefined}>{item.title}</strong>
        <div className={styles.resourceMeta}>
          {collection === "tasks" && <span>{kindLabels[item.kind]}</span>}
          {item.subjectId && subjectNames.has(item.subjectId) && <span>{subjectNames.get(item.subjectId)}</span>}
          {item.date && <time dateTime={item.date} data-late={hasStatus && !item.done && item.date < date}>{label(item.date)}</time>}
        </div>
        {collection === "documents" && item.details && <a href={item.details} target="_blank" rel="noreferrer">Mở tài liệu</a>}
        {collection === "grades" && item.value !== null && <span className={styles.gradeValue}>{item.value}/10</span>}
        {collection === "notes" && item.details && <Button size="small" type="link" onClick={() => setReading(item)}>Đọc ghi chú</Button>}
      </div>
      <div className="resource-actions">
        {taskLike(item) && <PrioritySelect item={item} source={source} />}
        <div className={"resource-edit-actions " + styles.rowActions}>
          <Button type="text" size="small" icon={<Pencil size={16} aria-hidden="true" />} aria-label={"Sửa " + item.title} title="Sửa"
            onClick={() => setEditing(item)} />
          <Button type="text" size="small" danger icon={<Trash2 size={16} aria-hidden="true" />} aria-label={"Xóa " + item.title} title="Xóa"
            onClick={() => setDeleting(item)} />
        </div>
      </div>
    </li>;
  }

  return <>
    <div className={"page-heading " + styles.heading}><div><h1>{heading ?? config.title}</h1><p>{profile.name}</p></div>
      <div className="heading-actions">
        {collection === "documents" && <Upload accept=".pdf,.docx,.txt" showUploadList={false} disabled={busy} beforeUpload={(file) => {
          const data = new FormData();
          data.append("file", file);
          void run(async () => {
            const result = await api<{ document: DocumentSummary }>("documents", "POST", data);
            setUploaded(result.document);
          }, "Đã lưu tệp.");
          return false;
        }}><Button type={quizReady ? "primary" : "default"} icon={<UploadIcon size={17} aria-hidden="true" />} loading={busy}>Tải tệp lên</Button></Upload>}
        {shortcut && <Button type="primary" icon={<Camera size={17} aria-hidden="true" />} onClick={() => capture(shortcut.intent)}>{shortcut.label}</Button>}
        <Button type={shortcut || (collection === "documents" && quizReady) ? "default" : "primary"} icon={<Plus size={17} aria-hidden="true" />}
          onClick={() => setEditing("new")}>{config.action}</Button>
      </div>
    </div>
    {tabs}
    {stats && <div className={styles.taskStats} role="group" aria-label="Lọc nhiệm vụ theo trạng thái">
      {taskStats.map(({ scope: value, label: title, icon: Icon }) => <button type="button" key={value} aria-pressed={scope === value}
        onClick={() => setScope(value)}>
        <span className={styles.statIcon}><Icon size={19} aria-hidden="true" /></span>
        <span>{title}<strong>{stats[value]}</strong></span>
      </button>)}
    </div>}
    {collection === "grades" && <GradeSummary items={items} profile={profile} />}
    {collection === "documents" && uploaded && quizReady && <Alert type="success" showIcon closable={{ "aria-label": "Đóng gợi ý", onClose: () => setUploaded(null) }}
      title={"Đã lưu " + uploaded.name + "."}
      description="AI có thể tạo ngay một đề trắc nghiệm 10 câu từ tệp này để bạn ôn tập."
      action={<Button type="primary" loading={quizFor === uploaded.id} disabled={busy && quizFor !== uploaded.id}
        onClick={() => void quizFrom(uploaded)}>Tạo đề luyện tập</Button>} />}
    {collection === "documents" && <section className="surface resource-surface" aria-labelledby="uploaded-title">
      <div className={styles.collectionHeader}><h2 id="uploaded-title">Tệp đã tải lên</h2>
        <span>{documents.length} tệp · PDF, DOCX, TXT tối đa 10 MB</span></div>
      {documents.length ? <ul className="resource-list">{documents.map((document) => <li className={"resource-row " + styles.resourceRow} key={document.id}>
        <span className={styles.resourceIcon}><FileText size={17} aria-hidden="true" /></span>
        <a className="resource-main" href={"/api/documents/" + document.id}>{document.name}</a><span className="muted">{formatSize(document.size)}</span>
        {quizReady && <Button size="small" loading={quizFor === document.id} disabled={busy && quizFor !== document.id}
          aria-label={"Tạo đề từ " + document.name} onClick={() => void quizFrom(document)}>Tạo đề</Button>}
      </li>)}</ul> : <p className="muted">Tải giáo trình, đề cương hoặc bài giảng để mở lại nhanh và tạo đề luyện tập.</p>}
    </section>}
    <section className={["surface", "resource-surface", styles.resourceSurface, collection === "tasks" ? "task-collection" : ""].join(" ")} aria-label={config.title}>
      <div className={styles.collectionHeader}>
        <h2>{collection === "tasks" ? "Danh sách nhiệm vụ" : collection === "documents" ? "Liên kết đã lưu" : config.title + " đã lưu"}</h2>
        <span role="status">{result.length === items.length ? items.length + " mục" : result.length + "/" + items.length + " mục"}</span>
      </div>
      {items.length > 0 && <>
      <div className="collection-tools task-primary">
        <div className={styles.searchField}>
          <Input type="search" aria-label={"Tìm trong " + config.title.toLowerCase()} placeholder="Tìm theo nội dung…" value={term}
            prefix={<Search size={16} aria-hidden="true" />} onChange={(event) => setTerm(event.target.value)} />
        </div>
        {collection === "tasks" ? <>
          <Button className="task-filter-toggle" aria-expanded={showFilters} aria-controls="advanced-task-filters"
            icon={<SlidersHorizontal size={16} aria-hidden="true" />} onClick={() => setShowFilters((open) => !open)}>
            Bộ lọc{advancedCount ? " (" + advancedCount + ")" : ""}
          </Button>
        </> : subjectFilter}
      </div>
      {collection === "tasks" && <div className="collection-tools task-advanced" id="advanced-task-filters" data-expanded={showFilters}>
        {subjectFilter}
        <Select aria-label="Sắp xếp nhiệm vụ" value={sort} onChange={setSort}
          options={[{ value: "priority", label: "Theo mức ưu tiên" }, { value: "deadline", label: "Theo hạn nộp" }]} />
        <Select aria-label="Lọc hạn nộp" allowClear placeholder="Mọi hạn nộp" value={deadline} onChange={setDeadline}
          options={[{ value: "late", label: "Quá hạn" }, { value: "today", label: "Hôm nay" },
            { value: "week", label: "7 ngày tới" }, { value: "none", label: "Chưa đặt hạn" }]} />
      </div>}
      {collection === "tasks" && <div className="collection-tools task-tools">
        <Segmented aria-label="Lọc mức ưu tiên" value={priority} onChange={setPriority} options={priorityFilters} />
        <Segmented aria-label="Kiểu hiển thị" value={view} onChange={setView}
          options={[{ value: "list", label: "Danh sách" }, { value: "board", label: "Kanban" }]} />
      </div>}
      </>}
      {result.length ? (view === "board" && collection === "tasks" ? <div className={"task-board " + styles.taskBoard}>
        {[false, true].map((done) => {
          const column = result.filter((item) => item.done === done);
          return <section key={String(done)}><h2>{done ? "Đã hoàn thành" : "Cần làm"} <span>{column.length}</span></h2>
            {column.length ? <ul className="resource-list">{column.map(row)}</ul> : <p className="muted">Chưa có nhiệm vụ</p>}</section>;
        })}
      </div> : <ul className="resource-list">{result.map(row)}</ul>) :
        items.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có mục phù hợp với bộ lọc" />
          : <div className="empty-action"><p>{emptyText[collection]}</p>
            <Button icon={<Plus size={17} aria-hidden="true" />} onClick={() => setEditing("new")}>{config.action}</Button></div>}
    </section>
    <Modal title={editing === "new" ? config.action : "Chỉnh sửa " + config.title.toLowerCase()} open={!!editing}
      footer={null} onCancel={() => setEditing(null)} destroyOnHidden>
      {editing && <ItemEditor profile={profile} item={editing === "new" ? undefined : editing} run={run}
        close={() => setEditing(null)} initialKind={config.kind} kindChoices={config.kinds} prioritySource={collection === "tasks" ? source : undefined} />}
    </Modal>
    <Modal title="Xóa mục này?" open={!!deleting} onCancel={() => setDeleting(null)} okText="Xóa" cancelText="Hủy"
      confirmLoading={busy} okButtonProps={{ danger: true }} onOk={async () => {
        if (deleting && await run(() => api("learning/items/" + deleting.id, "DELETE"), "Đã xóa mục.")) setDeleting(null);
      }}>{deleting?.title}</Modal>
    <Modal title={reading?.title} open={!!reading} footer={null} onCancel={() => setReading(null)} width={680} destroyOnHidden>
      <article className="reading-content">{reading?.details}</article>
    </Modal>
  </>;
}

function GradeSummary({ items, profile }: { items: Item[]; profile: Profile }) {
  const subjects = profile.semesters.flatMap((semester) => semester.subjects);
  const scores = items.flatMap((item) => item.value === null ? [] : [item.value]);
  const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  const totals = subjects.reduce((result, subject) => {
    if (!subject.credits) return result;
    const grades = items.flatMap((item) => item.subjectId === subject.id && item.value !== null ? [item.value] : []);
    const score = average(grades);
    return score === null ? result : { value: result.value + score * subject.credits, credits: result.credits + subject.credits };
  }, { value: 0, credits: 0 });
  const mean = totals.credits ? totals.value / totals.credits : average(scores);
  return <section className={"surface " + styles.gradeSummary} aria-labelledby="grade-summary-title">
    {mean !== null && <strong>{new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(mean)}<small>/10</small></strong>}
    <h2 id="grade-summary-title">{mean === null ? "Chưa có điểm để tính trung bình" : "Điểm trung bình tham khảo"}</h2>
    <p>{totals.credits ? "Tính theo tín chỉ của các môn đã nhập điểm. Kết quả có thể khác cách tính chính thức của trường."
      : "Tính trung bình các điểm đã nhập. Trọng số theo tín chỉ được áp dụng khi môn học có tín chỉ và điểm."}</p>
  </section>;
}
