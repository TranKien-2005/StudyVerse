"use client";

import { Fragment, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { DragEvent, ReactNode } from "react";
import { App, Button, Spin } from "antd";
import type { GetRef, Input } from "antd";
import { api, messageOf } from "../../lib/api";
import { Icon } from "../../components/study-icon";
import type { DocumentSummary, Group, GroupSummary, Message, MessagePage, Quiz } from "../../lib/model";
import { ChatIcon } from "./chat-icons";
import { Composer } from "./chat-composer";
import type { EntryInput, ReplyDraft } from "./chat-composer";
import { Avatar, OrbitArt } from "./chat-list";
import { clock, dayLabel, fileProblem, fileSize, merge, plainDate, sameDay } from "./chat-utils";
import type { ChatMessage } from "./chat-utils";

const pollMs = 3000;
const runGapMs = 5 * 60 * 1000;
let localSeq = 0;

export function ChatThread({ group, detail, userId, profileId, quizzes, documents, mobile, infoOpen,
  back, toggleInfo, play, refresh, changed, read }: {
  group: GroupSummary; detail?: Group; userId: string; profileId?: string; quizzes: Quiz[]; documents: DocumentSummary[];
  mobile: boolean; infoOpen: boolean; back: () => void; toggleInfo: () => void;
  play: (quizId: string) => void; refresh: () => Promise<void>;
  /** Called when shared files, quizzes, tasks or members may have changed. */
  changed: () => void;
  /** Called after the group was marked as read. */
  read: () => void;
}) {
  const { message, modal } = App.useApp();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [older, setOlder] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [reply, setReply] = useState<ReplyDraft | null>(null);
  const [making, setMaking] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const composerInput = useRef<GetRef<typeof Input.TextArea>>(null);
  const stick = useRef(true);
  const anchor = useRef<{ height: number; top: number } | null>(null);
  const lastAt = useRef<string | undefined>(undefined);
  const dragDepth = useRef(0);
  const base = "community/groups/" + group.id;
  const owner = group.ownerId === userId;
  const names = new Map(detail?.people.map((person) => [person.id, person.displayName]));
  const nameOf = (id: string) => id === userId ? "Bạn" : names.get(id) ?? "Thành viên";
  const people = detail ? detail.people.filter((person) => person.id === detail.ownerId
    || detail.members.some((member) => member.userId === person.id && member.accepted)) : [];

  useEffect(() => {
    if (mobile) heading.current?.focus();
  }, [mobile]);

  useEffect(() => {
    lastAt.current = messages.findLast((item) => !item.status)?.createdAt;
  }, [messages]);

  const markRead = useEffectEvent(() => {
    void api(base + "/read", "POST").then(read, () => undefined);
  });
  const noticeChanges = useEffectEvent((incoming: Message[]) => {
    if (incoming.some((item) => item.kind !== "TEXT")) changed();
  });

  useEffect(() => {
    let open = true;
    api<MessagePage>(base + "/messages?limit=50").then((page) => {
      if (!open) return;
      stick.current = true;
      setMessages(page.messages);
      setHasMore(page.hasMore);
      setReady(true);
      markRead();
    }).catch((err) => { if (open) setFailed(messageOf(err)); });
    return () => { open = false; };
  }, [base]);

  const poll = useEffectEvent(async () => {
    if (document.visibilityState !== "visible") return;
    const after = lastAt.current;
    const page = await api<MessagePage>(base + "/messages?" + (after ? "after=" + encodeURIComponent(after) + "&" : "") + "limit=50");
    const incoming = page.messages.filter((item) => !messages.some((known) => known.id === item.id));
    if (!incoming.length) return;
    setMessages((current) => merge(current, incoming));
    if (incoming.some((item) => item.authorId !== userId)) {
      markRead();
      if (!stick.current) setFresh(true);
    }
    noticeChanges(incoming);
  });

  useEffect(() => {
    if (!ready) return;
    let busy = false;
    const tick = () => {
      if (busy) return;
      busy = true;
      void poll().catch(() => undefined).finally(() => { busy = false; });
    };
    const timer = window.setInterval(tick, pollMs);
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ready]);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    if (anchor.current) {
      element.scrollTop = element.scrollHeight - anchor.current.height + anchor.current.top;
      anchor.current = null;
    } else if (stick.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages, ready]);

  const loadOlder = async () => {
    const first = messages.find((item) => !item.status);
    if (older || !hasMore || !first) return;
    setOlder(true);
    try {
      const page = await api<MessagePage>(base + "/messages?before=" + encodeURIComponent(first.createdAt) + "&limit=50");
      const element = scroller.current;
      if (element) anchor.current = { height: element.scrollHeight, top: element.scrollTop };
      setMessages((current) => merge(current, page.messages));
      setHasMore(page.hasMore);
    } catch (err) {
      void message.error(messageOf(err));
    } finally {
      setOlder(false);
    }
  };

  const toBottom = () => {
    stick.current = true;
    setFresh(false);
    const element = scroller.current;
    if (element) element.scrollTop = element.scrollHeight;
  };

  /** Shows a message immediately, then replaces it with the server copy or marks it as failed. */
  const deliver = (draft: Pick<Message, "kind" | "body" | "document" | "quiz" | "replyTo">, task: () => Promise<Message>) => {
    const id = "local-" + ++localSeq;
    const attempt = () => {
      setMessages((current) => current.map((item) => item.id === id ? { ...item, status: "sending", retry: undefined } : item));
      task().then((saved) => {
        setMessages((current) => merge(current.filter((item) => item.id !== id), [saved]));
        if (saved.kind !== "TEXT") changed();
      }, (err) => {
        setMessages((current) => current.map((item) => item.id === id ? { ...item, status: "failed", retry: attempt } : item));
        void message.error(messageOf(err), 5);
      });
    };
    stick.current = true;
    setMessages((current) => [...current, { ...draft, id, authorId: userId, createdAt: new Date().toISOString(),
      deleted: false, entry: null, status: "sending" }]);
    attempt();
  };

  const sendText = (body: string) => {
    const target = reply;
    setReply(null);
    const original = target ? messages.find((item) => item.id === target.id) : undefined;
    deliver({ kind: "TEXT", body, document: null, quiz: null,
      replyTo: original ? { id: original.id, body: target?.body ?? original.body, authorId: original.authorId } : null },
    () => api<Message>(base + "/messages", "POST", { body, replyToId: target?.id }));
  };

  const sendFiles = (files: File[]) => {
    for (const file of files) {
      const problem = fileProblem(file);
      if (problem) { void message.error(problem, 5); continue; }
      let documentId: string | undefined;
      deliver({ kind: "FILE", body: "", document: { id: "", name: file.name, size: file.size }, quiz: null, replyTo: null }, async () => {
        if (!documentId) {
          const form = new FormData();
          form.append("file", file);
          documentId = (await api<{ document: DocumentSummary }>("documents", "POST", form)).document.id;
          void refresh().catch(() => undefined);
        }
        return api<Message>(base + "/messages", "POST", { documentId });
      });
    }
  };

  const shareDocument = (document: DocumentSummary) => deliver({ kind: "FILE", body: "", document, quiz: null, replyTo: null },
    () => api<Message>(base + "/messages", "POST", { documentId: document.id }));
  const shareQuiz = (quiz: Pick<Quiz, "id" | "title">) => deliver({ kind: "QUIZ", body: "", document: null, quiz, replyTo: null },
    () => api<Message>(base + "/messages", "POST", { quizId: quiz.id }));

  const createEntry = async (entry: EntryInput) => {
    try {
      const saved = await api<Message>(base + "/entries", "POST", {
        kind: entry.kind, title: entry.title.trim(), details: entry.details?.trim() || undefined,
        date: entry.date || undefined, assigneeId: entry.assigneeId || undefined,
      });
      stick.current = true;
      setMessages((current) => merge(current, [saved]));
      changed();
      void message.success(entry.kind === "TASK" ? "Đã giao việc." : "Đã thêm lịch nhóm.");
      return true;
    } catch (err) {
      void message.error(messageOf(err), 5);
      return false;
    }
  };

  const makeQuiz = async (document: DocumentSummary) => {
    if (!profileId) { void message.info("Tạo hồ sơ học tập trước để lưu đề."); return; }
    setMaking(document.id);
    try {
      const quiz = await api<{ id: string; title: string }>("ai/documents/" + document.id + "/quiz", "POST", { profileId });
      void refresh().catch(() => undefined);
      shareQuiz(quiz);
    } catch (err) {
      void message.error(messageOf(err), 6);
    } finally {
      setMaking(null);
    }
  };

  const openQuiz = async (quizId: string) => {
    if (!quizzes.some((quiz) => quiz.id === quizId)) await refresh().catch(() => undefined);
    play(quizId);
  };

  const toggleTask = async (item: ChatMessage) => {
    const entry = item.entry;
    if (!entry) return;
    try {
      await api(base + "/entries/" + entry.id, "PATCH", { done: !entry.done });
      setMessages((current) => current.map((other) => other.entry?.id === entry.id
        ? { ...other, entry: { ...entry, done: !entry.done } } : other));
      changed();
    } catch (err) {
      void message.error(messageOf(err), 5);
    }
  };

  const remove = (item: ChatMessage) => modal.confirm({
    title: "Xóa tin nhắn này?", content: "Mọi người trong nhóm sẽ thấy dòng “Tin nhắn đã được xóa”.",
    okText: "Xóa", cancelText: "Hủy", okButtonProps: { danger: true },
    onOk: async () => {
      try {
        await api(base + "/messages/" + item.id, "DELETE");
        setMessages((current) => current.map((other) => other.id === item.id ? { ...other, deleted: true, body: "",
          document: null, quiz: null } : other));
      } catch (err) {
        void message.error(messageOf(err), 5);
      }
    },
  });

  const discard = (id: string) => setMessages((current) => current.filter((item) => item.id !== id));
  const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer.types).includes("Files");

  return <section className="chat-thread" aria-label={"Trò chuyện trong " + group.name}
    onDragEnter={(event) => { if (!hasFiles(event)) return; event.preventDefault(); dragDepth.current++; setDragging(true); }}
    onDragOver={(event) => { if (hasFiles(event)) event.preventDefault(); }}
    onDragLeave={(event) => { if (!hasFiles(event)) return; dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
    onDrop={(event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      const files = Array.from(event.dataTransfer.files);
      if (files.length) sendFiles(files);
    }}>
    <header className="chat-thread-head">
      {mobile && <button type="button" className="chat-icon-button" aria-label="Quay lại danh sách nhóm" onClick={back}>
        <ChatIcon name="back" /></button>}
      <Avatar name={group.name} seed={group.id} />
      <div className="chat-thread-title">
        <h2 ref={heading} tabIndex={mobile ? -1 : undefined}>{group.name}</h2>
        <p>{(detail ? people.length : group.memberCount || 1) + " thành viên"}{owner ? ", bạn là chủ nhóm" : ""}</p>
      </div>
      <button type="button" className="chat-icon-button" aria-label={infoOpen ? "Ẩn thông tin nhóm" : "Xem thông tin nhóm"}
        aria-expanded={infoOpen} onClick={toggleInfo}><ChatIcon name="info" /></button>
    </header>

    <div className="chat-scroll" ref={scroller} onScroll={(event) => {
      const element = event.currentTarget;
      stick.current = element.scrollHeight - element.scrollTop - element.clientHeight < 120;
      if (stick.current && fresh) setFresh(false);
      if (element.scrollTop < 160) void loadOlder();
    }}>
      {!ready ? <div className="chat-thread-state">{failed
        ? <><p>{failed}</p><Button onClick={() => window.location.reload()}>Tải lại trang</Button></>
        : <Spin aria-label="Đang tải tin nhắn" />}</div>
        : <div className="chat-log" role="log" aria-label={"Tin nhắn trong " + group.name}>
          {hasMore ? <div className="chat-older">{older ? <Spin size="small" aria-label="Đang tải tin cũ" />
            : <Button size="small" type="text" onClick={() => void loadOlder()}>Xem tin cũ hơn</Button>}</div>
            : <p className="chat-start">Đây là đầu cuộc trò chuyện của {group.name}.</p>}
          {!messages.length && <div className="chat-thread-state">
            <OrbitArt small />
            <p><strong>Nhóm còn trống</strong>Gửi lời chào, thả một tệp bài giảng vào đây, hoặc mở “Thông tin” để lấy link mời.</p>
          </div>}
          {messages.map((item, index) => {
            const prev = messages[index - 1];
            const next = messages[index + 1];
            const newDay = !prev || !sameDay(prev.createdAt, item.createdAt);
            const joins = (a?: ChatMessage, b?: ChatMessage) => Boolean(a && b && a.kind !== "SYSTEM" && b.kind !== "SYSTEM"
              && a.authorId === b.authorId && sameDay(a.createdAt, b.createdAt)
              && Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) < runGapMs);
            const first = newDay || !joins(prev, item);
            const last = !next || !joins(item, next) || !sameDay(item.createdAt, next.createdAt);
            return <Fragment key={item.id}>
              {newDay && <div className="chat-day" role="separator"><span>{dayLabel(item.createdAt)}</span></div>}
              {item.kind === "SYSTEM" ? <p className="chat-system">{item.body} <time dateTime={item.createdAt}>{clock(item.createdAt)}</time></p>
                : <Bubble item={item} mine={item.authorId === userId} first={first} last={last} author={nameOf(item.authorId)}
                  replyAuthor={item.replyTo ? nameOf(item.replyTo.authorId) : ""} owner={owner} userId={userId}
                  assignee={item.entry?.assigneeId ? nameOf(item.entry.assigneeId) : "Cả nhóm"} making={making === item.document?.id}
                  onReply={() => {
                    setReply({ id: item.id, body: item.body || (item.document?.name ?? item.quiz?.title ?? item.entry?.title ?? ""),
                      authorName: nameOf(item.authorId) });
                    composerInput.current?.focus();
                  }}
                  onDelete={() => remove(item)} onDiscard={() => discard(item.id)} onMakeQuiz={makeQuiz}
                  onPlay={(id) => void openQuiz(id)} onToggle={() => void toggleTask(item)} />}
            </Fragment>;
          })}
        </div>}
    </div>
    {fresh && <button type="button" className="chat-fresh" onClick={toBottom}><ChatIcon name="down" size={16} />Có tin nhắn mới</button>}
    {dragging && <div className="chat-drop" aria-hidden="true"><ChatIcon name="attach" size={28} /><p>Thả tệp để gửi vào {group.name}</p><small>PDF, DOCX hoặc TXT, tối đa 10 MB</small></div>}
    <Composer groupName={group.name} owner={owner} people={people} quizzes={quizzes} documents={documents} inputRef={composerInput}
      reply={reply} clearReply={() => { setReply(null); composerInput.current?.focus(); }} sendText={sendText} sendFiles={sendFiles}
      shareDocument={shareDocument} shareQuiz={shareQuiz} createEntry={createEntry} />
  </section>;
}

function Bubble({ item, mine, first, last, author, replyAuthor, assignee, owner, userId, making,
  onReply, onDelete, onDiscard, onMakeQuiz, onPlay, onToggle }: {
  item: ChatMessage; mine: boolean; first: boolean; last: boolean; author: string; replyAuthor: string; assignee: string;
  owner: boolean; userId: string; making: boolean;
  onReply: () => void; onDelete: () => void; onDiscard: () => void; onMakeQuiz: (document: DocumentSummary) => void;
  onPlay: (quizId: string) => void; onToggle: () => void;
}) {
  const local = Boolean(item.status);
  const entry = item.entry;
  const card = !item.deleted && (item.kind === "FILE" || item.kind === "QUIZ" || item.kind === "TASK" || item.kind === "EVENT");
  const details = entry && item.body.startsWith(entry.title) ? item.body.slice(entry.title.length).trim() : item.body;
  const time = new Date(item.createdAt).toLocaleString("vi-VN");

  let content: ReactNode;
  if (item.deleted) content = <p className="chat-deleted">Tin nhắn đã được xóa</p>;
  else if (item.kind === "FILE") content = item.document ? <div className="chat-card" data-tone="blue">
    <span className="chat-card-icon"><ChatIcon name="file" /></span>
    <div className="chat-card-text"><strong>{item.document.name}</strong><small>{fileSize(item.document.size)}</small></div>
    {!local && <div className="chat-card-actions">
      <a className="chat-card-button" href={"/api/documents/" + item.document.id} download>
        <ChatIcon name="download" size={18} />Tải về</a>
      <Button size="small" className="chat-ai-button" icon={<Icon name="spark" />} loading={making}
        onClick={() => item.document && onMakeQuiz(item.document)}>{making ? "Đang tạo đề…" : "Tạo đề bằng AI"}</Button>
    </div>}
  </div> : <p className="chat-deleted">Tệp không còn được chia sẻ</p>;
  else if (item.kind === "QUIZ") content = item.quiz ? <div className="chat-card" data-tone="violet">
    <span className="chat-card-icon"><Icon name="quiz" /></span>
    <div className="chat-card-text"><small>Đề trắc nghiệm</small><strong>{item.quiz.title}</strong></div>
    {!local && <div className="chat-card-actions">
      <Button size="small" type="primary" onClick={() => item.quiz && onPlay(item.quiz.id)}>Làm bài</Button></div>}
  </div> : <p className="chat-deleted">Đề không còn được chia sẻ</p>;
  else if (item.kind === "TASK" && entry) content = <div className="chat-card" data-tone="mint" data-done={entry.done || undefined}>
    <span className="chat-card-icon">{entry.done ? <Icon name="check" /> : <ChatIcon name="task" />}</span>
    <div className="chat-card-text">
      <small>{entry.done ? "Đã hoàn thành" : "Việc được giao"}</small>
      <strong className="chat-task-title">{entry.title}</strong>
      <span className="chat-card-meta">Người làm: {assignee}{entry.date ? ", hạn " + plainDate(entry.date) : ""}</span>
      {details && <span className="chat-card-note">{details}</span>}
    </div>
    {(owner || entry.assigneeId === userId) && <div className="chat-card-actions">
      <Button size="small" type={entry.done ? "default" : "primary"} onClick={onToggle}>{entry.done ? "Mở lại" : "Hoàn thành"}</Button></div>}
  </div>;
  else if (item.kind === "EVENT" && entry) content = <div className="chat-card" data-tone="peach">
    <span className="chat-card-icon"><Icon name="calendar" /></span>
    <div className="chat-card-text"><small>Lịch nhóm{entry.date ? ", " + plainDate(entry.date) : ""}</small>
      <strong>{entry.title}</strong>{details && <span className="chat-card-note">{details}</span>}</div>
  </div>;
  else content = <p className="chat-text">{item.body}</p>;

  return <div className="chat-row" data-mine={mine || undefined} data-first={first || undefined} data-last={last || undefined}
    data-status={item.status}>
    {!mine && (last ? <Avatar name={author} seed={item.authorId} size="sm" /> : <span className="chat-avatar-space" aria-hidden="true" />)}
    <div className="chat-stack">
      {first && !mine && <span className="chat-author">{author}</span>}
      <div className="chat-line">
        <div className={"chat-bubble" + (card ? " is-card" : "")} title={time}>
          {item.replyTo && !item.deleted && <div className="chat-quote">
            <strong>{replyAuthor || "Trả lời"}</strong><span>{item.replyTo.body || "Tin nhắn"}</span></div>}
          {content}
        </div>
        {!local && !item.deleted && <div className="chat-actions">
          <button type="button" className="chat-icon-button" aria-label={"Trả lời tin của " + author} onClick={onReply}><ChatIcon name="reply" size={18} /></button>
          {mine && <button type="button" className="chat-icon-button" aria-label="Xóa tin nhắn" onClick={onDelete}><ChatIcon name="trash" size={18} /></button>}
        </div>}
      </div>
      {item.status === "failed" ? <span className="chat-meta chat-failed" role="status">
        <ChatIcon name="alert" size={16} />Chưa gửi được.
        <button type="button" onClick={item.retry}>Gửi lại</button>
        <button type="button" onClick={onDiscard}>Bỏ</button>
      </span> : item.status === "sending" ? <span className="chat-meta">Đang gửi…</span>
        : last && <time className="chat-meta" dateTime={item.createdAt}>{clock(item.createdAt)}</time>}
    </div>
  </div>;
}
