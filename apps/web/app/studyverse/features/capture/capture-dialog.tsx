"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ChangeEvent, DragEvent as ReactDragEvent, ReactNode, Ref } from "react";
import { Alert, Button, Modal } from "antd";
import type { ModalProps } from "antd";
import { ApiError, api, messageOf } from "../../lib/api";
import type { Run } from "../../lib/api";
import type { Profile } from "../../lib/model";
import { Icon } from "../../components/study-icon";
import { newFlashcards, useFlashcards } from "../tools/study-tools";
import { captureAccept, destinationFor, formatSize, intentOptions, prepareFile, rangeOf, rowProblem, toBulk, withKeys } from "./capture-model";
import type { CaptureDestination, CaptureDraft, CaptureIntent, DraftRow } from "./capture-model";
import { ItemsReview, MaterialReview } from "./capture-review";
import type { MaterialChoice } from "./capture-review";
import { useWindowFiles } from "./capture-drop";
import "./capture.css";

export type CaptureRequest = { key: number; intent: CaptureIntent; file?: File };
type Stage = "pick" | "wait" | "review" | "error" | "done";
type Failure = { message: string; status: number };
type Saved = { title: string; lines: string[]; destination: CaptureDestination; quizId?: string };

const waitSteps = ["Đang tải lên", "Đang đọc nội dung", "Đang soạn bản nháp"];
const flowSteps = ["Chọn tệp", "AI đọc", "Xem lại", "Lưu"];
const flowIndex: Record<Stage, number> = { pick: 0, wait: 1, error: 1, review: 2, done: flowSteps.length };

/** Glass dialog: padding lives on header/body/footer so the body can scroll under a fixed footer. */
const modalStyles: ModalProps["styles"] = {
  container: {
    padding: 0, display: "flex", flexDirection: "column", maxHeight: "calc(100dvh - 2rem)", overflow: "hidden",
    background: "var(--aurora), color-mix(in srgb, var(--surface-solid) 90%, transparent)",
    border: "1px solid var(--border-strong)", borderRadius: "var(--radius-xl)", boxShadow: "var(--glass-edge), var(--shadow-lg)",
    backdropFilter: "var(--glass-blur)", WebkitBackdropFilter: "var(--glass-blur)",
  },
  header: { margin: 0, padding: "1.25rem var(--capture-pad, 1.5rem) .35rem", background: "transparent" },
  title: { fontFamily: "var(--study-display-font)", fontSize: "1.4rem", fontWeight: 700, letterSpacing: "var(--tracking-title)", lineHeight: 1.2 },
  body: {
    padding: ".85rem var(--capture-pad, 1.5rem) 1.4rem", overflowY: "auto", overscrollBehavior: "contain",
    scrollPaddingBlock: ".85rem", flex: "1 1 auto", minHeight: 0,
  },
  footer: { margin: 0, padding: ".85rem var(--capture-pad, 1.5rem)", borderTop: "1px solid var(--hairline)", background: "var(--surface-soft)" },
};

/** Progress through the four steps of the flow; the current one is announced with aria-current. */
function FlowSteps({ stage }: { stage: Stage }) {
  const current = flowIndex[stage];
  return <ol className="capture-track" aria-label="Các bước Chụp & tạo">
    {flowSteps.map((title, index) => {
      const state = index < current ? "done" : index > current ? "next" : stage === "error" ? "error" : "active";
      return <li key={title} data-state={state} aria-current={index === current ? "step" : undefined}>
        <span className="capture-track__mark" aria-hidden="true">
          {state === "done" ? <Icon name="check" /> : state === "error" ? <Icon name="alert" /> : index + 1}</span>
        <span className="capture-track__label">{title}{state === "done" && <span className="capture-sr"> (xong)</span>}
          {state === "error" && <span className="capture-sr"> (chưa xong)</span>}</span>
      </li>;
    })}
  </ol>;
}

/** Object URL for an image file, created and revoked inside the effect so Strict Mode remounts stay valid. */
function useImagePreview(file: File) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file.type.startsWith("image/")) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
      setUrl(null);
    };
  }, [file]);
  return url;
}

function WaitPanel({ file, cancel, headingRef }: { file: File; cancel: () => void; headingRef: Ref<HTMLHeadingElement> }) {
  const [elapsed, setElapsed] = useState(0);
  const preview = useImagePreview(file);
  useEffect(() => {
    const started = Date.now();
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);
  const step = elapsed < 3 ? 0 : elapsed < 10 ? 1 : 2;
  return <div className="capture-wait">
    <div className="capture-scan" data-image={preview ? true : undefined}>
      {/* A local blob preview, so a plain <img> rather than next/image. */}
      {preview && <img className="capture-scan__image" src={preview} alt="" />}
      <span className="capture-scan__beam" aria-hidden="true" />
      <div className="capture-scan__file">
        <span className="capture-scan__icon" aria-hidden="true"><Icon name={preview ? "camera" : "upload"} /></span>
        <span className="capture-scan__name"><strong>{file.name}</strong><small>{formatSize(file.size)}</small></span>
      </div>
    </div>
    <h2 className="capture-wait__title" ref={headingRef} tabIndex={-1}>AI đang đọc tệp của bạn</h2>
    <ol className="capture-steps" role="status" aria-live="polite">
      {waitSteps.map((title, index) => <li key={title} data-state={index < step ? "done" : index === step ? "active" : "next"}>
        <span className="capture-steps__mark" aria-hidden="true">{index < step ? <Icon name="check" /> : index + 1}</span>
        <span>{title}{index === step ? "…" : ""}{index < step && <span className="capture-sr"> (xong)</span>}</span>
      </li>)}
    </ol>
    <p className="capture-wait__hint">Đã chờ {elapsed} giây. Tệp dài có thể mất tới 2 phút.</p>
    <Button onClick={cancel}>Hủy xử lý</Button>
  </div>;
}

export function CaptureDialog({ request, profile, userId, run, close, manual, go, play }: {
  request: CaptureRequest; profile: Profile; userId: string; run: Run;
  close: () => void; manual: (intent: CaptureIntent) => void;
  go: (destination: CaptureDestination) => void; play: (quizId: string) => void;
}) {
  const [stage, setStage] = useState<Stage>("pick");
  const [intent, setIntent] = useState<CaptureIntent>(request.intent);
  const [file, setFile] = useState<File | null>(null);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [draft, setDraft] = useState<CaptureDraft | null>(null);
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [range, setRange] = useState({ startsOn: "", endsOn: "" });
  const [choice, setChoice] = useState<MaterialChoice>({ quiz: true, cards: true, note: true, quizTitle: "", noteTitle: "" });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [dragging, setDragging] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const partial = useRef<{ quizId?: string; quizDraftId?: string; cards?: boolean; note?: boolean }>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const previousStage = useRef<Stage>("pick");
  const intentName = "capture-intent-" + useId();
  const [, saveCards] = useFlashcards(userId, profile.id);
  const pickable = stage === "pick" || stage === "error";

  async function begin(next: File) {
    const prepared = prepareFile(next);
    if ("error" in prepared) {
      setNotice(prepared.error);
      setStage("pick");
      return;
    }
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setFile(prepared.file);
    setNotice("");
    setFailure(null);
    setStage("wait");
    const form = new FormData();
    form.append("profileId", profile.id);
    if (intent !== "auto") form.append("intent", intent);
    form.append("file", prepared.file);
    try {
      const result = await api<CaptureDraft>("ai/capture", "POST", form, current.signal);
      if (controller.current !== current) return;
      controller.current = null;
      partial.current = {};
      setDraft(result);
      setRows(withKeys(result.items));
      setRange(rangeOf(result.items, profile));
      setChoice({ quiz: Boolean(result.quiz), cards: result.flashcards.length > 0, note: Boolean(result.note),
        quizTitle: result.quiz?.title ?? "", noteTitle: result.note?.title ?? "" });
      setStage("review");
    } catch (error) {
      if (current.signal.aborted || controller.current !== current) return;
      controller.current = null;
      setFailure({ message: messageOf(error), status: error instanceof ApiError ? error.status : 0 });
      setStage("error");
    }
  }

  function cancel() {
    controller.current?.abort();
    controller.current = null;
    setStage("pick");
    setNotice("Đã hủy. Bạn có thể chọn tệp khác.");
  }

  function restart() {
    setDraft(null); setRows([]); setSaved(null); setFailure(null); setNotice("");
    setStage("pick");
  }

  // A file dropped on the workspace or pasted opens the dialog already holding it.
  const initial = useRef(request.file);
  useEffect(() => {
    if (initial.current) void begin(initial.current);
    return () => controller.current?.abort();
  }, []);

  useEffect(() => {
    if (stage === "pick") {
      if (previousStage.current !== "pick") fileInput.current?.focus();
    } else {
      heading.current?.focus();
    }
    previousStage.current = stage;
  }, [stage]);

  // Always swallow drops while open so a stray drop never navigates away from a draft; only pick/error stages accept files.
  useWindowFiles({ enabled: true, onFile: (next) => { if (pickable) void begin(next); },
    onDragging: (value) => setDragging(value && pickable), pasteInFields: true });

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0];
    event.target.value = "";
    if (next) void begin(next);
  }

  const chosen = rows.filter((row) => row.selected);
  const invalid = chosen.filter((row) => rowProblem(row)).length;
  const materialParts = draft ? [draft.quiz && "quiz", draft.flashcards.length && "cards", draft.note && "note"].filter(Boolean) as ("quiz" | "cards" | "note")[] : [];
  const materialChosen = materialParts.filter((part) => choice[part]);

  async function saveItems() {
    if (!draft || draft.intent === "material" || !chosen.length || invalid) return;
    const kind = draft.intent;
    let result: { created: number; subjectsCreated: number } | undefined;
    setSaving(true);
    const ok = await run(async () => {
      result = await api("learning/profiles/" + profile.id + "/items/bulk", "POST", { items: chosen.map(toBulk) });
    }, kind === "schedule" ? "Đã thêm " + chosen.length + " buổi vào lịch." : "Đã lưu " + chosen.length + " mục.");
    setSaving(false);
    if (!ok || !result) return;
    const destination = destinationFor[kind];
    const lines = [(kind === "schedule" ? result.created + " buổi học đã vào Lịch học" : result.created + " mục đã được lưu") + "."];
    if (result.subjectsCreated) lines.push("Tạo thêm " + result.subjectsCreated + " môn học mới trong học kỳ hiện tại.");
    setSaved({ title: kind === "schedule" ? "Đã thêm vào lịch" : "Đã lưu", lines, destination });
    setStage("done");
    go(destination);
  }

  async function saveMaterial() {
    if (!draft || !materialChosen.length) return;
    const lines: string[] = [];
    setSaving(true);
    const ok = await run(async () => {
      const done = partial.current;
      if (choice.cards && !done.cards) {
        if (!saveCards((previous) => [...previous, ...newFlashcards(draft.flashcards)])) {
          throw new Error("Trình duyệt chưa cho phép lưu flashcards.");
        }
        done.cards = true;
      }
      if (choice.quiz && draft.quiz && !done.quizId) {
        const title = choice.quizTitle.trim() || draft.quiz.title;
        done.quizDraftId ??= (await api<{ id: string }>("quizzes", "POST",
          { profileId: profile.id, title, questions: draft.quiz.questions })).id;
        await api("quizzes/" + done.quizDraftId + "/versions", "POST", { questions: draft.quiz.questions, approved: true });
        done.quizId = done.quizDraftId;
      }
      if (choice.note && draft.note && !done.note) {
        await api("learning/profiles/" + profile.id + "/items/bulk", "POST",
          { items: [{ kind: "NOTE", title: choice.noteTitle.trim() || draft.note.title, details: draft.note.details }] });
        done.note = true;
      }
    }, "Đã lưu bản nháp từ tài liệu.");
    setSaving(false);
    if (!ok) return;
    const done = partial.current;
    if (choice.quiz && draft.quiz) lines.push("Đề " + (choice.quizTitle.trim() || draft.quiz.title) + " đã sẵn sàng, " + draft.quiz.questions.length + " câu.");
    if (choice.cards) lines.push(draft.flashcards.length + " flashcards đến hạn ôn hôm nay.");
    if (choice.note && draft.note) lines.push("Ghi chú tóm tắt đã vào mục Ghi chú.");
    if (draft.document) lines.push("Tệp " + draft.document.name + " nằm trong Tài liệu.");
    const destination: CaptureDestination = done.quizId && choice.quiz ? "quizzes" : choice.cards ? "flashcards" : "notes";
    setSaved({ title: "Đã lưu tất cả", lines, destination, quizId: choice.quiz ? done.quizId : undefined });
    setStage("done");
    go(destination);
  }

  const itemsLabel = draft?.intent === "schedule" ? "Thêm " + chosen.length + " buổi vào lịch" : "Lưu " + chosen.length + " mục";
  const materialLabel = materialChosen.length === materialParts.length ? "Lưu tất cả" : "Lưu " + materialChosen.length + " phần";
  const empty = draft && (draft.intent === "material" ? !materialParts.length : !rows.length);
  const manualButton = <Button key="manual" onClick={() => { manual(draft?.intent ?? intent); close(); }}>Nhập tay</Button>;

  let footer: ReactNode = null;
  if (stage === "review" && draft) {
    footer = <div className="capture-footer">
      {draft.intent !== "material" && invalid > 0 && <p className="capture-row__problem capture-footer__notice" role="status">
        <Icon name="alert" />Sửa hoặc bỏ chọn {invalid} mục chưa hợp lệ để lưu.</p>}
      <Button onClick={restart} disabled={saving}>Chọn tệp khác</Button>
      {empty ? manualButton : draft.intent === "material"
        ? <Button type="primary" loading={saving} disabled={!materialChosen.length} onClick={() => void saveMaterial()}>{materialLabel}</Button>
        : <Button type="primary" loading={saving} disabled={!chosen.length || invalid > 0} onClick={() => void saveItems()}>{itemsLabel}</Button>}
    </div>;
  } else if (stage === "error") {
    footer = <div className="capture-footer">
      {manualButton}
      <Button onClick={restart}>Chọn tệp khác</Button>
      {file && failure?.status !== 400 && <Button type="primary" onClick={() => void begin(file)}>Thử lại</Button>}
    </div>;
  } else if (stage === "done" && saved) {
    footer = <div className="capture-footer">
      <Button onClick={restart}>Chụp tệp khác</Button>
      {saved.quizId ? <Button type="primary" onClick={() => { play(saved.quizId!); close(); }}>Làm bài ngay</Button>
        : <Button type="primary" onClick={close}>{saved.destination === "calendar" ? "Xem lịch học"
          : saved.destination === "flashcards" ? "Ôn flashcards" : "Xem kết quả"}</Button>}
    </div>;
  }

  return <Modal title="Chụp & tạo" open width={760} footer={footer} onCancel={close} mask={{ closable: false, blur: true }}
    className="capture-modal" styles={modalStyles} centered destroyOnHidden>
    <div className="capture-body" data-dragging={dragging || undefined}
      onDragOver={(event: ReactDragEvent) => { if (pickable) event.preventDefault(); }}>
      <FlowSteps stage={stage} />
      {stage === "pick" && <>
        <p className="capture-lead">Chụp hoặc chọn một tệp. AI soạn bản nháp cho hồ sơ <strong>{profile.name}</strong>, bạn xem lại rồi mới lưu.</p>
        <div className="capture-zone">
          <span className="capture-zone__lens" aria-hidden="true"><Icon name="camera" /></span>
          <strong>{dragging ? "Thả để AI xử lý" : "Thả tệp vào đây hoặc dán ảnh bằng Ctrl+V"}</strong>
          <span>Ảnh JPG, PNG, WEBP hoặc PDF có lớp chữ, DOCX, TXT. Tối đa 10 MB.</span>
          <div className="capture-zone__actions">
            <label className="capture-pick capture-pick--camera">
              <input type="file" accept="image/*" capture="environment" onChange={choose} />
              <Icon name="camera" /><span>Chụp ảnh</span>
            </label>
            <label className="capture-pick">
              <input ref={fileInput} type="file" accept={captureAccept} onChange={choose} />
              <Icon name="upload" /><span>Chọn tệp</span>
            </label>
          </div>
        </div>
        {notice && <Alert type={notice.startsWith("Đã hủy") ? "info" : "warning"} title={notice} showIcon />}
        <fieldset className="capture-intent">
          <legend>Đây là gì?</legend>
          <div className="capture-chips">
            {intentOptions.map((option) => <label key={option.value} className="capture-chip">
              <input type="radio" name={intentName} value={option.value} checked={intent === option.value}
                onChange={() => setIntent(option.value)} />
              <span>{option.label}</span>
            </label>)}
          </div>
        </fieldset>
        <button type="button" className="capture-manual" onClick={() => { manual(intent); close(); }}>Không có tệp? Nhập tay</button>
      </>}
      {stage === "wait" && file && <WaitPanel file={file} cancel={cancel} headingRef={heading} />}
      {stage === "error" && failure && <div className="capture-state">
        <span className="capture-state__icon" data-tone="danger" aria-hidden="true"><Icon name="alert" /></span>
        <h2 ref={heading} tabIndex={-1}>{failure.status === 503 ? "AI chưa xử lý được tệp này" : "Chưa đọc được tệp"}</h2>
        <p>{failure.message}</p>
        {failure.status === 503 && <p className="capture-muted">Bạn có thể nhập tay ngay, dữ liệu vẫn lưu như bình thường.</p>}
      </div>}
      {stage === "review" && draft && <div className="capture-review">
        <header className="capture-summary">
          <span className="capture-state__icon" aria-hidden="true"><Icon name="spark" /></span>
          <div>
            <h2 ref={heading} tabIndex={-1}>{empty ? "AI chưa tìm thấy nội dung để lưu" : "Bản nháp đã sẵn sàng"}</h2>
            <p>{draft.summary || "AI đã đọc " + (file?.name ?? "tệp") + "."}</p>
          </div>
        </header>
        {draft.warnings.length > 0 && <Alert type="warning" showIcon title="Cần kiểm tra lại"
          description={<ul className="capture-warnings">{draft.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>} />}
        {draft.document && <p className="capture-muted">Tệp {draft.document.name} đã được lưu vào Tài liệu.</p>}
        {draft.intent === "material"
          ? <MaterialReview draft={draft} choice={choice} setChoice={setChoice} />
          : rows.length > 0 && <ItemsReview intent={draft.intent} rows={rows} setRows={setRows} range={range} setRange={setRange} />}
      </div>}
      {stage === "done" && saved && <div className="capture-state">
        <span className="capture-state__icon" data-tone="mint" aria-hidden="true"><Icon name="check" /></span>
        <h2 ref={heading} tabIndex={-1}>{saved.title}</h2>
        <ul className="capture-done">{saved.lines.map((line) => <li key={line}>{line}</li>)}</ul>
      </div>}
    </div>
  </Modal>;
}
