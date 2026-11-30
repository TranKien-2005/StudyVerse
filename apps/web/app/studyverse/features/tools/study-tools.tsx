"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Alert, Button, Empty, Form, Input, InputNumber, Modal, Progress, Space } from "antd";
import { BookOpen, Camera, Check, Clock3, Layers, Plus, Target } from "lucide-react";
import { useBrowserData } from "../../lib/browser-data";
import { addDays, calendarDays, label, today } from "../../lib/calendar";
import { taskLike } from "../../components/priorities";
import type { Profile } from "../../lib/model";
import { AmbientSpace } from "../../space/space-stage";
import styles from "../../styles/workflow.module.css";

type FocusEntry = { id: string; profileId: string; date: string; minutes: number };
type Timer = { id: string; mode: "focus" | "break"; minutes: number; remaining: number; ends: number | null };
export type Flashcard = { id: string; front: string; back: string; due: string; interval: number };
const emptyLog: FocusEntry[] = [];
const emptyCards: Flashcard[] = [];
const startTimer: Timer | null = null;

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

  return <>
    <div className={"page-heading " + styles.heading}><div><h1>Tập trung</h1><p>{profile.name}</p></div></div>
    {error && <Alert type="error" title={error} />}
    {finished && <Alert type="success" title={finished} />}
    <div className="focus-space">
    <section className={"surface focus-surface " + styles.focusTimer} aria-label="Đồng hồ Pomodoro">
      <span className={styles.clockIcon}><Clock3 size={20} aria-hidden="true" /></span>
      <h2>{timer?.mode === "break" ? "Nghỉ ngắn" : "Phiên tập trung"}</h2>
      <div className="timer-digits" role="timer" aria-label={Math.floor(remaining / 60) + " phút " + remaining % 60 + " giây"}>
        {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</div>
      {!timer ? <>
        <label className="timer-duration">Số phút <InputNumber min={1} max={90} precision={0} value={minutes} onChange={(value) => setMinutes(value ?? 25)} /></label>
        <Space wrap><Button type="primary" onClick={() => begin("focus")}>Bắt đầu tập trung</Button>
          <Button onClick={() => begin("break")}>Nghỉ 5 phút</Button></Space>
      </> : <Space wrap>
        {timer.ends ? <Button type="primary" onClick={() => change({ ...timer, remaining: Math.max(0, Math.ceil((timer.ends! - Date.now()) / 1000)), ends: null })}>Tạm dừng</Button>
          : <Button type="primary" onClick={() => { const start = Date.now(); setNow(start); change({ ...timer, ends: start + timer.remaining * 1000 }); }}>Tiếp tục</Button>}
        <Button onClick={() => { setFinished(""); change(null); }}>Đặt lại</Button>
      </Space>}
    </section>
    <div className="focus-space-art">
      <AmbientSpace progress={timer ? Math.max(0, 100 - Math.round(remaining * 100 / (timer.minutes * 60))) : 0} />
    </div>
    </div>
    <section className="surface" aria-labelledby="focus-history-title">
      <div className="surface-header"><h2 id="focus-history-title">Phiên gần đây</h2>
        <span className={styles.sectionBadge}>{minutesThisWeek(history, profile.id)} phút tuần này</span></div>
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
        <span className={styles.sectionBadge} role="status">{due.length} thẻ đến hạn ôn</span></div>
      {next ? <div className={"flash-preview " + styles.flashCard}>
        <small><BookOpen size={16} aria-hidden="true" /> Câu hỏi</small>
        <p>{next.front}</p>
        {revealed === next.id ? <>
          <div className="flash-answer" aria-live="polite">{next.back}</div>
          <Space wrap><Button onClick={() => review(next, false)}>Ôn lại ngày mai</Button>
            <Button type="primary" onClick={() => review(next, true)}>Đã nhớ</Button></Space>
        </> : <Button onClick={() => setRevealed(next.id)}>Hiện đáp án</Button>}
      </div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={cards.length ? "Bạn đã ôn xong các thẻ đến hạn"
        : capture ? "Thả một tài liệu hoặc ảnh chụp bài học để AI tạo bộ thẻ đầu tiên" : "Tạo thẻ đầu tiên để bắt đầu ôn tập"} />}
    </section>
    {!!cards.length && <section className="surface" aria-label="Bộ thẻ">
      <div className="surface-header"><h2>Bộ thẻ</h2><span className={styles.sectionBadge}>{cards.length} thẻ</span></div>
      <ul className="resource-list">{cards.map((card) => <li className={"resource-row " + styles.resourceRow} key={card.id}>
        <span className={styles.resourceIcon}><Layers size={17} aria-hidden="true" /></span><div className="resource-main">
        <strong>{card.front}</strong><span>Ôn lại {label(card.due)}</span></div>
        <Button size="small" danger aria-label={"Xóa thẻ " + card.front} onClick={() => setRemoving(card)}>Xóa</Button></li>)}</ul>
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
  return <>
    <div className={"page-heading " + styles.heading}><div><h1>Tiến độ</h1><p>{profile.name}</p></div></div>
    {tabs}
    <div className={styles.analyticsStats}>
      <section className="surface"><span className={styles.statIcon}><Check size={19} aria-hidden="true" /></span>
        <h2>Nhiệm vụ hoàn thành</h2><strong>{done}/{tasks.length}</strong>
        {tasks.length > 0 && <Progress percent={Math.round(100 * done / tasks.length)} />}</section>
      <section className="surface"><span className={styles.statIcon}><Target size={19} aria-hidden="true" /></span>
        <h2>Mục tiêu đã đạt</h2><strong>{achieved}/{goals.length}</strong>
        {goals.length > 0 && <Progress percent={Math.round(100 * achieved / goals.length)} />}</section>
    </div>
    <section className="surface"><div className="surface-header"><div><h2>Thời gian tập trung tuần này</h2>
      <p>{totalMinutes ? "Các phiên Tập trung đã hoàn thành trên trình duyệt này." : "Hoàn thành một phiên ở trang Tập trung để bắt đầu ghi nhận."}</p></div>
      <strong className={styles.sectionBadge}>{totalMinutes} phút</strong></div>
      <ul className={"resource-list analytics-list " + styles.analyticsBars}>{days.map((date, index) =>
        <li key={date}><span>{label(date)}</span><span className="bar" aria-hidden="true"><i style={{ width: (minutes[index] * 100 / max) + "%" }} /></span>
          <strong>{minutes[index]} phút</strong></li>)}</ul>
    </section>
  </>;
}
