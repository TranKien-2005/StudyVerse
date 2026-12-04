"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Alert, Button, Empty, Form, Input, InputNumber, Modal, Progress } from "antd";
import { BookOpen, Camera, Check, Clock3, Layers, Plus, Target, Trash2 } from "lucide-react";
import { useBrowserData } from "../../lib/browser-data";
import { addDays, calendarDays, label, today } from "../../lib/calendar";
import { taskLike } from "../../components/priorities";
import type { Profile } from "../../lib/model";
import { AmbientSpace } from "../../space/space-stage";
import styles from "../../styles/workflow.module.css";
import "./tools.css";

type FocusEntry = { id: string; profileId: string; date: string; minutes: number };
type Timer = { id: string; mode: "focus" | "break"; minutes: number; remaining: number; ends: number | null };
export type Flashcard = { id: string; front: string; back: string; due: string; interval: number };
const emptyLog: FocusEntry[] = [];
const emptyCards: Flashcard[] = [];
const startTimer: Timer | null = null;
const endFormat = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });

export function useFocusHistory(userId: string) {
  return useBrowserData<FocusEntry[]>("focus-history:" + userId, emptyLog);
}

/** Browser-stored flashcards of one profile (`flashcards:<userId>:<profileId>`). */
export function useFlashcards(userId: string, profileId: string) {
  return useBrowserData("flashcards:" + userId + ":" + profileId, emptyCards);
}

/** Turns generated front/back pairs into cards due today. */
export function newFlashcards(cards: Pick<Flashcard, "front" | "back">[]): Flashcard[] {
  const due = today();
  return cards.map((card) => ({ id: crypto.randomUUID(), front: card.front.trim(), back: card.back.trim(), due, interval: 0 }));
}

export function minutesThisWeek(entries: FocusEntry[], profileId: string) {
  const days = calendarDays(today(), "week");
  return entries.filter((entry) => entry.profileId === profileId && entry.date >= days[0] && entry.date <= days[6])
    .reduce((sum, entry) => sum + entry.minutes, 0);
}

export function FocusCapture({ userId, profileId }: { userId: string; profileId: string }) {
  const [timer, saveTimer] = useBrowserData<Timer | null>("timer:" + userId + ":" + profileId, startTimer);
  const [, saveHistory] = useFocusHistory(userId);
  useEffect(() => {
    if (!timer?.ends) return;
    const ends = timer.ends;
    const id = window.setTimeout(() => {
      if (timer.mode === "focus") {
        const saved = saveHistory((previous) => previous.some((entry) => entry.id === timer.id) ? previous :
          [...previous, { id: timer.id, profileId, date: today(new Date(ends)), minutes: timer.minutes }]);
        if (!saved) return;
      }
      saveTimer(null);
    }, Math.max(0, ends - Date.now()));
    return () => window.clearTimeout(id);
  }, [timer, profileId, saveHistory, saveTimer]);
  return null;
}

export function FocusRoom({ userId, profile }: { userId: string; profile: Profile }) {
  const [timer, saveTimer] = useBrowserData<Timer | null>("timer:" + userId + ":" + profile.id, startTimer);
  const [history, saveHistory] = useFocusHistory(userId);
  const [minutes, setMinutes] = useState(25);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState("");
  const [finished, setFinished] = useState("");
  const remaining = timer?.ends ? Math.max(0, Math.ceil((timer.ends - now) / 1000)) : timer?.remaining ?? minutes * 60;
  const recent = history.filter((entry) => entry.profileId === profile.id).slice(-5).reverse();

  useEffect(() => {
    if (!timer?.ends) return;
    const id = window.setInterval(() => setNow(Date.now()), 300);
    return () => window.clearInterval(id);
  }, [timer?.ends]);

  useEffect(() => {
    if (!timer?.ends || now < timer.ends) return;
    if (timer.mode === "focus") {
      const ok = saveHistory((previous) => previous.some((entry) => entry.id === timer.id) ? previous :
        [...previous, { id: timer.id, profileId: profile.id, date: today(new Date(timer.ends!)), minutes: timer.minutes }]);
      if (!ok) { setError("Không lưu được phiên tập trung trong trình duyệt."); return; }
    }
    setFinished(timer.mode === "focus" ? "Hoàn thành phiên tập trung." : "Đã hết giờ nghỉ.");
    if (!saveTimer(null)) setError("Không cập nhật được bộ đếm giờ.");
  }, [timer, now, profile.id, saveHistory, saveTimer]);

  function change(next: Timer | null) {
    setError(saveTimer(next) ? "" : "Trình duyệt chưa cho phép lưu bộ đếm giờ.");
  }

  function begin(mode: Timer["mode"]) {
    const duration = mode === "focus" ? minutes : 5;
    const start = Date.now();
    setNow(start);
    setFinished("");
    change({ id: crypto.randomUUID(), mode, minutes: duration, remaining: duration * 60, ends: start + duration * 60_000 });
  }

  const total = (timer?.minutes ?? minutes) * 60;
  const elapsed = timer ? Math.min(100, Math.max(0, 100 - remaining * 100 / total)) : 0;
  const state = !timer ? "idle" : timer.ends ? "running" : "paused";
  const status = state === "running" ? "Đang chạy, xong lúc " + endFormat.format(timer!.ends!)
    : state === "paused" ? "Đã tạm dừng" : "Sẵn sàng cho " + minutes + " phút";

  return <>
    <div className={"page-heading " + styles.heading}><div><h1>Tập trung</h1><p>{profile.name}</p></div></div>
    {error && <Alert type="error" title={error} />}
    {finished && <Alert type="success" title={finished} />}
    <div className="focus-room" data-state={state}>
      <section className="focus-room__timer" aria-label="Đồng hồ Pomodoro">
        <h2 className="focus-room__mode"><i aria-hidden="true" />{timer?.mode === "break" ? "Nghỉ ngắn" : "Phiên tập trung"}</h2>
        <div className="focus-room__dial">
          <svg className="focus-room__ring" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id="focus-ring-gradient" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" className="focus-room__stop-a" />
                <stop offset="1" className="focus-room__stop-b" />
              </linearGradient>
            </defs>
            <circle className="focus-room__track" cx="60" cy="60" r="54" />
            <circle className="focus-room__ticks" cx="60" cy="60" r="46" pathLength={60} />
            {elapsed > 0 && <circle className="focus-room__progress" cx="60" cy="60" r="54" pathLength={100}
              stroke="url(#focus-ring-gradient)" strokeDasharray={elapsed.toFixed(2) + " 100"} transform="rotate(-90 60 60)" />}
          </svg>
          <div className="timer-digits focus-room__digits" role="timer" aria-label={Math.floor(remaining / 60) + " phút " + remaining % 60 + " giây"}>
            {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</div>
        </div>
        <p className="focus-room__status" aria-live="polite">{status}</p>
        {!timer ? <>
          <label className="focus-room__duration">Số phút <InputNumber min={1} max={90} precision={0} value={minutes} onChange={(value) => setMinutes(value ?? 25)} /></label>
          <div className="focus-room__actions"><Button type="primary" size="large" onClick={() => begin("focus")}>Bắt đầu tập trung</Button>
            <Button size="large" onClick={() => begin("break")}>Nghỉ 5 phút</Button></div>
        </> : <div className="focus-room__actions">
          {timer.ends ? <Button type="primary" size="large" onClick={() => change({ ...timer, remaining: Math.max(0, Math.ceil((timer.ends! - Date.now()) / 1000)), ends: null })}>Tạm dừng</Button>
            : <Button type="primary" size="large" onClick={() => { const start = Date.now(); setNow(start); change({ ...timer, ends: start + timer.remaining * 1000 }); }}>Tiếp tục</Button>}
          <Button size="large" onClick={() => { setFinished(""); change(null); }}>Đặt lại</Button>
        </div>}
      </section>
      <div className="focus-room__art">
        <AmbientSpace progress={timer ? Math.max(0, 100 - Math.round(remaining * 100 / (timer.minutes * 60))) : 0} />
      </div>
    </div>
    <section className="surface" aria-labelledby="focus-history-title">
      <div className="surface-header"><h2 id="focus-history-title">Phiên gần đây</h2>
        <span className="tool-badge">{minutesThisWeek(history, profile.id)} phút tuần này</span></div>
      {recent.length ? <ul className="resource-list">{recent.map((entry) =>
        <li key={entry.id} className={"resource-row " + styles.resourceRow}>
          <span className={styles.resourceIcon}><Clock3 size={17} aria-hidden="true" /></span>
          <time dateTime={entry.date} className="resource-main">{label(entry.date)}</time><strong>{entry.minutes} phút</strong></li>)}</ul>
        : <p className="muted">Phiên đầu tiên sẽ xuất hiện ở đây khi đồng hồ kết thúc.</p>}
    </section>
    <p className="device-note">Đồng hồ và lịch sử tập trung được lưu trên trình duyệt này.</p>
  </>;
}

export function Flashcards({ userId, profile, capture }: { userId: string; profile: Profile; capture?: () => void }) {
  const [cards, save] = useFlashcards(userId, profile.id);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Flashcard | null>(null);
  const [revealed, setRevealed] = useState<string>();
  const [error, setError] = useState("");
  const due = cards.filter((card) => card.due <= today());
  const next = due[0];

  function write(update: (previous: Flashcard[]) => Flashcard[]) {
    const success = save(update);
    setError(success ? "" : "Trình duyệt chưa cho phép lưu thẻ.");
    return success;
  }

  function review(card: Flashcard, remembered: boolean) {
    const interval = remembered ? Math.min(30, Math.max(1, card.interval * 2)) : 1;
    if (write((previous) => previous.map((entry) => entry.id === card.id ? { ...entry, interval, due: addDays(today(), interval) } : entry))) {
      setRevealed(undefined);
    }
  }

  return <>
    <div className={"page-heading " + styles.heading}><div><h1>Flashcards</h1><p>{profile.name}</p></div>
      <div className="heading-actions">
        {capture && <Button type="primary" icon={<Camera size={17} aria-hidden="true" />} onClick={capture}>Tạo từ tài liệu</Button>}
        <Button type={capture ? "default" : "primary"} icon={<Plus size={17} aria-hidden="true" />} onClick={() => setAdding(true)}>Thêm thẻ</Button>
      </div></div>
    {error && <Alert type="error" title={error} />}
    <section className="surface" aria-labelledby="review-title">
      <div className="surface-header"><h2 id="review-title">Ôn tập hôm nay</h2>
        <span className="tool-badge" role="status">{due.length} thẻ đến hạn ôn</span></div>
      {next ? <div className="flash-deck" data-stack={due.length > 1 ? Math.min(3, due.length) : undefined}>
        <span className="flash-deck__label"><BookOpen size={16} aria-hidden="true" />Câu hỏi</span>
        <p className="flash-deck__front">{next.front}</p>
        {revealed === next.id ? <>
          <div className="flash-answer" aria-live="polite">{next.back}</div>
          <div className="flash-deck__actions"><Button size="large" onClick={() => review(next, false)}>Ôn lại ngày mai</Button>
            <Button type="primary" size="large" onClick={() => review(next, true)}>Đã nhớ</Button></div>
        </> : <div className="flash-deck__actions"><Button type="primary" size="large" onClick={() => setRevealed(next.id)}>Hiện đáp án</Button></div>}
      </div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={cards.length ? "Bạn đã ôn xong các thẻ đến hạn"
        : capture ? "Thả một tài liệu hoặc ảnh chụp bài học để AI tạo bộ thẻ đầu tiên" : "Tạo thẻ đầu tiên để bắt đầu ôn tập"} />}
    </section>
    {!!cards.length && <section className="surface" aria-labelledby="deck-title">
      <div className="surface-header"><h2 id="deck-title">Bộ thẻ</h2><span className="tool-badge">{cards.length} thẻ</span></div>
      <ul className="resource-list">{cards.map((card) => <li className={"resource-row " + styles.resourceRow} key={card.id}>
        <span className={styles.resourceIcon}><Layers size={17} aria-hidden="true" /></span><div className="resource-main">
        <strong>{card.front}</strong><span>Ôn lại {label(card.due)}</span></div>
        <div className={styles.rowActions}><Button type="text" size="small" danger icon={<Trash2 size={16} aria-hidden="true" />}
          aria-label={"Xóa thẻ " + card.front} title="Xóa" onClick={() => setRemoving(card)} /></div></li>)}</ul>
    </section>}
    <p className="device-note">Thẻ và lịch ôn được lưu trên trình duyệt này.</p>
    <Modal title="Thêm thẻ ôn tập" open={adding} onCancel={() => setAdding(false)} footer={null} destroyOnHidden>
      <Form layout="vertical" onFinish={(values: Pick<Flashcard, "front" | "back">) => {
        if (write((previous) => [...previous, { id: crypto.randomUUID(), front: values.front.trim(), back: values.back.trim(), due: today(), interval: 0 }])) {
          setAdding(false);
        }
      }}>
        <Form.Item name="front" label="Câu hỏi" rules={[{ required: true, whitespace: true, message: "Nhập câu hỏi." }]}><Input.TextArea maxLength={500} /></Form.Item>
        <Form.Item name="back" label="Đáp án" rules={[{ required: true, whitespace: true, message: "Nhập đáp án." }]}><Input.TextArea maxLength={1500} /></Form.Item>
        <Button type="primary" htmlType="submit">Lưu thẻ</Button>
      </Form>
    </Modal>
    <Modal title="Xóa thẻ ôn tập?" open={!!removing} okText="Xóa" cancelText="Hủy" okButtonProps={{ danger: true }}
      onCancel={() => setRemoving(null)} onOk={() => {
        if (removing && write((previous) => previous.filter((card) => card.id !== removing.id))) setRemoving(null);
      }}>{removing?.front}</Modal>
  </>;
}

export function Analytics({ userId, profile, tabs }: { userId: string; profile: Profile; tabs?: ReactNode }) {
  const [history] = useFocusHistory(userId);
  const days = calendarDays(today(), "week");
  const minutes = days.map((date) => history.filter((entry) => entry.profileId === profile.id && entry.date === date)
    .reduce((sum, entry) => sum + entry.minutes, 0));
  const max = Math.max(1, ...minutes);
  const tasks = profile.items.filter(taskLike);
  const done = tasks.filter((item) => item.done).length;
  const goals = profile.items.filter((item) => item.kind === "GOAL");
  const achieved = goals.filter((goal) => goal.done).length;
  const totalMinutes = minutes.reduce((total, entry) => total + entry, 0);
  const date = today();
  return <>
    <div className={"page-heading " + styles.heading}><div><h1>Tiến độ</h1><p>{profile.name}</p></div></div>
    {tabs}
    <div className="progress-board">
      <section className="surface" aria-labelledby="tasks-done-title"><span className={styles.statIcon + " tone-mint"}><Check size={19} aria-hidden="true" /></span>
        <h2 id="tasks-done-title">Nhiệm vụ hoàn thành</h2>
        <strong className="progress-board__value">{done}<small>/{tasks.length}</small></strong>
        {tasks.length > 0 && <Progress className="progress-board__bar" percent={Math.round(100 * done / tasks.length)} strokeColor="var(--brand-gradient)"
          railColor="var(--surface-sunken)" aria-label="Tỉ lệ nhiệm vụ hoàn thành" />}</section>
      <section className="surface" aria-labelledby="goals-done-title"><span className={styles.statIcon + " tone-violet"}><Target size={19} aria-hidden="true" /></span>
        <h2 id="goals-done-title">Mục tiêu đã đạt</h2>
        <strong className="progress-board__value">{achieved}<small>/{goals.length}</small></strong>
        {goals.length > 0 && <Progress className="progress-board__bar" percent={Math.round(100 * achieved / goals.length)} strokeColor="var(--brand-gradient)"
          railColor="var(--surface-sunken)" aria-label="Tỉ lệ mục tiêu đã đạt" />}</section>
    </div>
    <section className="surface" aria-labelledby="focus-week-title"><div className="surface-header"><div><h2 id="focus-week-title">Thời gian tập trung tuần này</h2>
      <p>{totalMinutes ? "Các phiên Tập trung đã hoàn thành trên trình duyệt này." : "Hoàn thành một phiên ở trang Tập trung để bắt đầu ghi nhận."}</p></div>
      <strong className="tool-badge">{totalMinutes} phút</strong></div>
      <ul className="resource-list analytics-list progress-week">{days.map((day, index) =>
        <li key={day} data-today={day === date}><span>{label(day)}</span><span className="bar" aria-hidden="true"><i style={{ width: (minutes[index] * 100 / max) + "%" }} /></span>
          <strong>{minutes[index]} phút</strong></li>)}</ul>
    </section>
  </>;
}
