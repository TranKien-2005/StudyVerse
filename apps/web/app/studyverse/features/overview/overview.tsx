"use client";

import { useEffect, useId, useState } from "react";
import type { CSSProperties } from "react";
import { Button, Checkbox, Progress } from "antd";
import { api } from "../../lib/api";
import type { Run } from "../../lib/api";
import { addDays, calendarDays, difference, label, schedule, today } from "../../lib/calendar";
import type { Slot } from "../../lib/calendar";
import { kindLabels, tracks, ungradedKinds } from "../../lib/model";
import type { Kind, Profile } from "../../lib/model";
import { matchesTaskScope, PriorityBadge, taskCompare, taskLike } from "../../components/priorities";
import type { Priorities, TaskScope } from "../../components/priorities";
import { Icon } from "../../components/study-icon";
import type { IconName } from "../../components/study-icon";
import type { CaptureIntent } from "../capture/capture-model";
import styles from "./overview.module.css";

const captureKinds: { intent: CaptureIntent; label: string; icon: IconName }[] = [
  { intent: "schedule", label: "Thời khóa biểu", icon: "calendar" },
  { intent: "tasks", label: "Thông báo, bài tập", icon: "tasks" },
  { intent: "grades", label: "Bảng điểm", icon: "grades" },
  { intent: "material", label: "Tài liệu học", icon: "note" },
];

const focus: Record<Profile["track"], { action: string; kind: Kind }> = {
  PRIMARY: { action: "Thêm việc cho bé", kind: "TASK" },
  MIDDLE: { action: "Thêm bài tập", kind: "TASK" },
  HIGH: { action: "Thêm lịch thi", kind: "EXAM" },
  CONTINUING: { action: "Thêm buổi học", kind: "CLASS" },
  VOCATIONAL: { action: "Thêm ca thực hành", kind: "PRACTICE" },
  UNIVERSITY: { action: "Thêm mốc đồ án", kind: "MILESTONE" },
};

const clockFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/* ---------- "Quỹ đạo hôm nay" geometry: an arc across the sky from 6:00 (left) to 22:00 (right) ---------- */
const DAY_START = 6 * 60;
const DAY_END = 22 * 60;
const VIEW = { width: 1000, height: 380, cx: 500, cy: 350, rx: 450, ry: 290 };
const hourMarks = [6, 10, 14, 18, 22];
const orbitKinds: Kind[] = ["CLASS", "PRACTICE", "EXAM", "TASK", "MILESTONE"];

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const percent = (value: number, total: number) => (value * 100 / total).toFixed(2) + "%";

function orbitPoint(minutes: number, scale = 1) {
  const t = Math.min(1, Math.max(0, (minutes - DAY_START) / (DAY_END - DAY_START)));
  const angle = Math.PI * (1 - t);
  return { x: VIEW.cx + VIEW.rx * scale * Math.cos(angle), y: VIEW.cy - VIEW.ry * scale * Math.sin(angle) };
}

function arcPath(from: number, to: number) {
  const start = orbitPoint(from);
  const end = orbitPoint(to);
  return "M " + start.x.toFixed(1) + " " + start.y.toFixed(1) + " A " + VIEW.rx + " " + VIEW.ry + " 0 0 1 "
    + end.x.toFixed(1) + " " + end.y.toFixed(1);
}

/** Position of a point on the orbit as CSS percentages, for HTML laid over the SVG. */
function orbitStyle(minutes: number) {
  const point = orbitPoint(minutes);
  return { "--x": percent(point.x, VIEW.width), "--y": percent(point.y, VIEW.height) } as CSSProperties;
}

/** Splits a duration into number/unit pairs so numbers can be set large and units small ("1 giờ 20 phút"). */
function durationParts(minutes: number): [number, string][] {
  if (minutes < 60) return [[minutes, "phút"]];
  const rest = minutes % 60;
  return rest ? [[Math.floor(minutes / 60), "giờ"], [rest, "phút"]] : [[minutes / 60, "giờ"]];
}

function Duration({ parts }: { parts: [number, string?][] }) {
  return <>{parts.map(([value, unit], index) =>
    <span key={unit ?? "value"}>{index ? " " : ""}{value}{unit ? <small>{" " + unit}</small> : null}</span>)}</>;
}

/** One plain sentence about today, so the dashboard says where to start. */
function todayLead(classes: number, dueToday: number, overdue: number) {
  const parts = [
    classes && classes + " buổi học",
    dueToday && dueToday + " việc đến hạn",
    overdue && overdue + " việc đã quá hạn",
  ].filter(Boolean);
  if (!parts.length) return "Hôm nay chưa có buổi học hay hạn nộp nào.";
  const last = parts.pop();
  return "Hôm nay có " + (parts.length ? parts.join(", ") + " và " + last : last) + ".";
}

function greetingFor(clock: string) {
  const hour = Number(clock.slice(0, 2));
  if (hour >= 4 && hour < 12) return "Chào buổi sáng";
  if (hour >= 12 && hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

const slotKey = (slot: Slot) => slot.item.id + slot.original;
const slotTime = (slot: Slot) => slot.start ? slot.start + (slot.end ? "–" + slot.end : "") : "Cả ngày";

function TodayOrbit({ slots, clock, onOpen, onAdd }: {
  slots: Slot[]; clock: string; onOpen: () => void; onAdd: () => void;
}) {
  const gradientId = "orbit-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const timed = slots.filter((slot) => slot.start);
  const allDay = slots.filter((slot) => !slot.start);
  const now = toMinutes(clock);
  const live = now >= DAY_START && now <= DAY_END;
  const head = orbitPoint(now);
  const tail = orbitPoint(Math.max(DAY_START, now - 110));

  return <section className={styles.orbit} aria-labelledby="orbit-title">
    <div className={styles.orbitHeader}>
      <div><h2 id="orbit-title">Quỹ đạo hôm nay</h2>
        <p>Từ 6:00 đến 22:00{timed.length + allDay.length ? ", " + (timed.length + allDay.length) + " mục trong ngày" : ""}</p></div>
    </div>
    <div className={styles.orbitStage}>
      <svg className={styles.orbitArt} viewBox={"0 0 " + VIEW.width + " " + VIEW.height} aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={gradientId + "-tail"} gradientUnits="userSpaceOnUse"
            x1={tail.x} y1={tail.y} x2={head.x} y2={head.y}>
            <stop offset="0" className={styles.tailStart} />
            <stop offset="1" className={styles.tailEnd} />
          </linearGradient>
        </defs>
        <path className={styles.orbitTrack} d={arcPath(DAY_START, DAY_END)} />
        {hourMarks.map((hour) => {
          const inner = orbitPoint(hour * 60, .965);
          const outer = orbitPoint(hour * 60, 1.035);
          return <line key={hour} className={styles.orbitTick} x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} />;
        })}
        {now > DAY_START && <path className={styles.orbitPast} pathLength={1} d={arcPath(DAY_START, Math.min(now, DAY_END))} />}
        {timed.map((slot) => slot.end && toMinutes(slot.end) > toMinutes(slot.start!) &&
          <path key={slotKey(slot)} className={styles.orbitSpan} data-kind={slot.item.kind}
            d={arcPath(toMinutes(slot.start!), toMinutes(slot.end))} />)}
        {live && now - DAY_START > 4 && <path className={styles.cometTail} stroke={"url(#" + gradientId + "-tail)"}
          d={arcPath(Math.max(DAY_START, now - 110), now)} />}
        {live && <circle className={styles.cometHead} cx={head.x} cy={head.y} r={8} />}
      </svg>
      {hourMarks.map((hour) => <span key={hour} className={styles.hourMark} aria-hidden="true"
        style={orbitStyle(hour * 60)} data-edge={hour === 6 ? "start" : hour === 22 ? "end" : undefined}>{hour}:00</span>)}
      {timed.map((slot) => {
        const start = toMinutes(slot.start!);
        const x = orbitPoint(start).x / VIEW.width;
        return <div key={slotKey(slot)} className={styles.planetSpot} style={orbitStyle(start)} data-kind={slot.item.kind}
          data-done={slot.item.done || undefined} data-align={x < .2 ? "start" : x > .8 ? "end" : undefined}>
          <button type="button" className={styles.planet} onClick={onOpen}
            aria-label={slot.item.title + ", " + slotTime(slot) + ", " + kindLabels[slot.item.kind] + (slot.item.done ? ", đã xong" : "") + ". Mở Lịch học"} />
          <span className={styles.planetLabel} aria-hidden="true"><strong>{slot.item.title}</strong><small>{slotTime(slot)}</small></span>
        </div>;
      })}
      <div className={styles.orbitCenter}>
        {slots.length ? <>
          <span className={styles.nowLabel}>{live ? "Bây giờ" : now < DAY_START ? "Ngày học chưa bắt đầu" : "Ngày học đã khép lại"}</span>
          <time className={styles.nowTime} dateTime={clock}>{clock}</time>
        </> : <>
          <p>Hôm nay quỹ đạo còn trống.</p>
          <Button onClick={onAdd} icon={<Icon name="plus" />}>Thêm buổi học</Button>
        </>}
      </div>
    </div>
    {timed.length > 0 && <ol className={styles.orbitList} aria-label="Lịch hôm nay theo giờ">
      {timed.map((slot) => <li key={slotKey(slot)} data-kind={slot.item.kind}>
        <time dateTime={slot.start!}>{slotTime(slot)}</time>
        <strong>{slot.item.title}</strong>
        <span>{kindLabels[slot.item.kind]}{slot.item.done ? ", đã xong" : ""}</span>
      </li>)}
    </ol>}
    {allDay.length > 0 && <div className={styles.allDay}>
      <span>Trong ngày</span>
      <ul>{allDay.map((slot) => <li key={slotKey(slot)}>
        <button type="button" data-kind={slot.item.kind} data-done={slot.item.done || undefined} onClick={onOpen}
          aria-label={slot.item.title + ", cả ngày, " + kindLabels[slot.item.kind] + (slot.item.done ? ", đã xong" : "") + ". Mở Lịch học"}>
          <i aria-hidden="true" />{slot.item.title}</button>
      </li>)}</ul>
    </div>}
  </section>;
}

export function Overview({ profile, userName, source, run, busy, minutes, open, showTasks, showCalendar, showGalaxy, showFocus, capture }: {
  profile: Profile; userName?: string; source: Priorities; run: Run; busy: boolean; minutes: number; capture?: (intent?: CaptureIntent) => void;
  open: (id: string, subjectId?: string, kind?: Kind) => void;
  showTasks: (scope?: TaskScope) => void; showCalendar: () => void; showGalaxy: () => void; showFocus: () => void;
}) {
  const [selectedDay, setSelectedDay] = useState<string>();
  const [expandedDay, setExpandedDay] = useState<string>();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const clock = clockFormat.format(now);
  const date = today(new Date(now));
  const week = calendarDays(date, "week");
  const activeDay = selectedDay && week.includes(selectedDay) ? selectedDay : date;
  const weekEnd = addDays(date, 7);
  const upcoming = schedule([profile], week[0], weekEnd);
  const slotsByDate = new Map<string, typeof upcoming>();
  for (const slot of upcoming) {
    const slots = slotsByDate.get(slot.date);
    if (slots) slots.push(slot);
    else slotsByDate.set(slot.date, [slot]);
  }
  const activeSlots = slotsByDate.get(activeDay) ?? [];
  const todaySlots = (slotsByDate.get(date) ?? []).filter((slot) => orbitKinds.includes(slot.item.kind));
  const subjects = profile.semesters.flatMap((semester) => semester.subjects);
  const subjectNames = new Map(subjects.map((subject) => [subject.id, subject.name]));
  const progressBySubject = new Map<string, { done: number; total: number }>();
  for (const item of profile.items) {
    if (!item.subjectId || !ungradedKinds.includes(item.kind)) continue;
    const progress = progressBySubject.get(item.subjectId) ?? { done: 0, total: 0 };
    progress.total++;
    if (item.done) progress.done++;
    progressBySubject.set(item.subjectId, progress);
  }
  const progressSubjects = [...subjects].sort((a, b) => Number(progressBySubject.has(b.id)) - Number(progressBySubject.has(a.id)));
  const taskItems = profile.items.filter(taskLike);
  const due = taskItems.filter((item) => matchesTaskScope(item, "due", date, weekEnd));
  const complete = taskItems.filter((item) => item.done).length;
  const next = upcoming.find((slot) => (slot.item.kind === "CLASS" || slot.item.kind === "PRACTICE")
    && (slot.date > date || (slot.date === date && (slot.end ?? slot.start ?? "24:00") > clock)));
  const shown = [...taskItems].sort((a, b) => Number(a.done) - Number(b.done) || taskCompare(a, b, source, "deadline"));
  const lead = todayLead(
    todaySlots.filter(({ item }) => item.kind === "CLASS" || item.kind === "PRACTICE").length,
    taskItems.filter((item) => !item.done && item.date === date).length,
    taskItems.filter((item) => !item.done && !!item.date && item.date < date).length,
  );

  // Countdown for "Buổi học kế tiếp": time left until it starts, or until it ends while it is running.
  const at = (time: string | null) => next && time ? Date.parse(next.date + "T" + time + ":00+07:00") : null;
  const nextStart = at(next?.start ?? null);
  const nextEnd = at(next?.end ?? null);
  const running = nextStart !== null && nextStart <= now;
  const untilStart = nextStart === null ? 0 : Math.max(1, Math.ceil((nextStart - now) / 60_000));
  const countdown: [number, string?][] | null = !next || nextStart === null ? null
    : running ? durationParts(Math.max(1, Math.ceil(((nextEnd ?? nextStart) - now) / 60_000)))
      : untilStart < 24 * 60 ? durationParts(untilStart) : [[difference(date, next.date), "ngày"]];

  const action = focus[profile.track];
  const steps = [
    { done: subjects.length > 0, title: "Thêm môn học", detail: "Tạo học kỳ rồi thêm các môn bạn đang học.", action: () => open(profile.id) },
    { done: profile.items.length > 0, title: action.action, detail: "Thêm việc đầu tiên để Tổng quan và Lịch học có dữ liệu.",
      action: () => open(profile.id, undefined, action.kind) },
    { done: minutes > 0, title: "Thử một phiên Tập trung", detail: "Đặt đồng hồ 25 phút và học không xao nhãng.", action: showFocus },
  ];
  const setup = !(subjects.length && profile.items.length);
  const summaries: { value: [number, string?][]; label: string; icon: IconName; tone: string; action: () => void }[] = [
    { value: [[due.length]], label: "Sắp đến hạn", icon: "calendar", tone: "amber", action: () => showTasks("due") },
    { value: [[complete]], label: "Đã hoàn thành", icon: "check", tone: "mint", action: () => showTasks("done") },
    { value: [[subjects.length]], label: "Môn học", icon: "book", tone: "violet", action: () => open(profile.id) },
    { value: durationParts(minutes), label: "Tập trung tuần này", icon: "timer", tone: "blue", action: showFocus },
  ];

  return <div className={styles.overview} data-capture={capture ? "" : undefined}>
    <header className={styles.greeting}>
      <h1 id="overview-title">{greetingFor(clock)}, {userName?.trim() || profile.name}</h1>
      <div className={styles.greetingText}>
        <p className={styles.greetingMeta}>
          <time dateTime={date}><Icon name="calendar" />{label(date)}</time>
          <span className={styles.profileChip}>{profile.name}<span>{tracks[profile.track].label}{profile.grade ? ", lớp " + profile.grade : ""}</span></span>
        </p>
        <p className={styles.greetingLead}>{lead}</p>
      </div>
      <div className={styles.heroActions}>
        {subjects.length ? <Button type="primary" size="large" icon={<Icon name="plus" />}
          onClick={() => open(profile.id, undefined, action.kind)}>{action.action}</Button>
          : <Button type="primary" size="large" icon={<Icon name="plus" />} onClick={() => open(profile.id)}>Thêm môn học</Button>}
        <Button size="large" icon={<Icon name="timer" />} onClick={showFocus}>Tập trung</Button>
      </div>
    </header>
    <TodayOrbit slots={todaySlots} clock={clock} onOpen={showCalendar} onAdd={() => open(profile.id, undefined, "CLASS")} />
    <button className={styles.next} type="button" onClick={showCalendar}>
      <span className={styles.nextLabel}><Icon name="calendar" />{running ? "Đang diễn ra" : "Buổi học kế tiếp"}</span>
      {next ? <>
        <span className={styles.nextCountdown}>
          {countdown ? <><span className={styles.nextLead}>{running ? "Còn" : "Bắt đầu sau"}</span>
            <strong><Duration parts={countdown} /></strong></>
            : <strong>Cả ngày</strong>}
        </span>
        <span className={styles.nextTitle}>{next.item.title}</span>
        <span className={styles.nextTime}>
          <time dateTime={next.start ? next.date + "T" + next.start + "+07:00" : next.date}>
            {next.date === date ? "Hôm nay" : label(next.date)}{next.start ? ", " + slotTime(next) : ""}
          </time>
        </span>
      </> : <span className={styles.nextTitle}>Chưa có buổi học trong 7 ngày tới</span>}
      <span className={styles.nextFoot}>Mở lịch học<Icon name="arrow" /></span>
    </button>
    {capture && <section className={styles.capture} data-compact={!setup || undefined} aria-labelledby="capture-hero-title">
      <div className={styles.captureFrame}>
        <span className={styles.captureLens} aria-hidden="true"><Icon name="spark" /></span>
        <div className={styles.captureCopy}>
          <h2 id="capture-hero-title">Thả ảnh hay tài liệu vào đây</h2>
          <p>AI đọc thời khóa biểu, thông báo bài tập, bảng điểm hay tài liệu học, rồi soạn sẵn lịch, nhiệm vụ, đề và flashcards. Bạn chỉ cần duyệt.</p>
        </div>
        <button type="button" className={styles.captureMain} onClick={() => capture()}><Icon name="camera" />Chụp hoặc chọn tệp</button>
        <div className={styles.captureKinds} role="group" aria-label="Chọn trước loại nội dung">
          {captureKinds.map((kind) => <button type="button" key={kind.intent} onClick={() => capture(kind.intent)}>
            <Icon name={kind.icon} />{kind.label}</button>)}
        </div>
        {setup && <p className={styles.captureManual}>Muốn tự nhập?{" "}
          <button type="button" onClick={() => open(profile.id)}>Thêm môn học</button>{" "}hoặc{" "}
          <button type="button" onClick={() => open(profile.id, undefined, action.kind)}>{action.action.toLocaleLowerCase("vi")}</button>.</p>}
      </div>
    </section>}
    {setup && !capture && <section className={styles.setup} aria-labelledby="setup-title">
      <div><h2 id="setup-title">Bắt đầu với hồ sơ này</h2><p>{steps.filter((step) => step.done).length}/{steps.length} bước đã xong</p></div>
      <ol>{steps.map((step, index) => <li key={step.title} data-done={step.done}>
        <button type="button" onClick={step.action} disabled={step.done}>
          <span className={styles.stepMark} aria-hidden="true">{step.done ? <Icon name="check" /> : index + 1}</span>
          <span><strong>{step.title}</strong><small>{step.done ? "Đã xong" : step.detail}</small></span>
        </button>
      </li>)}</ol>
    </section>}
    <ul className={styles.stats} aria-label="Tổng quan học tập">
      {summaries.map((stat) => <li key={stat.label}><button type="button" onClick={stat.action}>
        <span className={styles.statIcon + " tone-" + stat.tone}><Icon name={stat.icon} /></span>
        <span className={styles.statArrow}><Icon name="arrow" /></span>
        <strong className={styles.statValue}><Duration parts={stat.value} /></strong>
        <span className={styles.statLabel}>{stat.label}</span>
      </button></li>)}
    </ul>
    <section className={styles.panel + " " + styles.tasks} aria-labelledby="overview-task-title">
      <div className={styles.panelHeader}>
        <div><h2 id="overview-task-title">Nhiệm vụ học tập</h2><p>{complete}/{taskItems.length} đã hoàn thành</p></div>
        <Button className={styles.panelLink} type="link" icon={<Icon name="arrow" />} iconPlacement="end" onClick={() => showTasks()}>Tất cả nhiệm vụ</Button>
      </div>
      {shown.length ? <ul className={styles.taskList}>{shown.slice(0, 6).map((item) => {
        const overdue = item.date && item.date < date && !item.done;
        const subject = item.subjectId ? subjectNames.get(item.subjectId) : undefined;
        return <li className={styles.taskRow} key={item.id}>
          <Checkbox className={styles.checkbox} checked={item.done} disabled={busy} aria-label={(item.done ? "Mở lại " : "Hoàn thành ") + item.title}
            onChange={(event) => void run(() => api("learning/items/" + item.id, "PATCH", { done: event.target.checked }))} />
          <div className={styles.taskMain}>
            <strong className={item.done ? "task-done" : undefined}>{item.title}</strong>
            <span>
              {item.date ? <time className={overdue ? styles.overdue : undefined} dateTime={item.date}>{overdue ? "Quá hạn, " : ""}{label(item.date)}</time> : "Chưa đặt hạn"}
              {subject && <span className={styles.taskSubject}>{subject}</span>}
            </span>
          </div>
          <div className={styles.priority}><PriorityBadge value={source.get(item.id)} /></div>
        </li>;
      })}</ul> : <div className={styles.empty}>
        <span className={styles.emptyIcon}><Icon name="tasks" /></span>
        <p>Chưa có nhiệm vụ học tập</p>
        <Button className={styles.panelLink} type="link" onClick={() => open(profile.id, undefined, action.kind)}>{action.action}</Button>
      </div>}
    </section>
    <div className={styles.aside}>
      <section className={styles.panel} aria-labelledby="week-title">
        <div className={styles.panelHeader}>
          <div><h2 id="week-title">Tuần học</h2><p>{label(week[0])} – {label(week[6])}</p></div>
          <Button className={styles.panelLink} type="link" onClick={showCalendar}>Mở lịch học</Button>
        </div>
        <div className={styles.weekDays} role="group" aria-label="Chọn ngày trong tuần">
          {week.map((day, index) => {
            const count = slotsByDate.get(day)?.length ?? 0;
            const dayLabel = index === 6 ? "CN" : "T" + (index + 2);
            const dayNumber = Number(day.slice(-2));
            return <button key={day} type="button" aria-pressed={activeDay === day} aria-current={day === date ? "date" : undefined}
              aria-label={dayLabel + " " + dayNumber}
              aria-description={label(day) + (day === date ? ", hôm nay" : "") + ", " + count + " mục lịch"}
              onClick={() => setSelectedDay(day)}>
              <span>{dayLabel}{" "}</span>
              <strong>{dayNumber}</strong>
              {count > 0 && <i aria-hidden="true" />}
            </button>;
          })}
        </div>
        <div className={styles.agenda} aria-live="polite">
          <h3><time dateTime={activeDay}>{activeDay === date ? "Hôm nay" : label(activeDay)}</time></h3>
          {activeSlots.length ? <ul>
            {activeSlots.slice(0, expandedDay === activeDay ? undefined : 3).map(({ original, item, start }) => <li key={item.id + original} data-kind={item.kind}>
              {start ? <time dateTime={start}>{start}</time> : <span>Cả ngày</span>}
              <strong>{item.title}</strong>
            </li>)}
          </ul> : <p className="muted">Không có mục lịch trong ngày này.</p>}
          {activeSlots.length > 3 && <Button className={styles.panelLink} type="link" aria-expanded={expandedDay === activeDay}
            onClick={() => setExpandedDay(expandedDay === activeDay ? undefined : activeDay)}>
            {expandedDay === activeDay ? "Thu gọn" : "Xem thêm " + (activeSlots.length - 3) + " mục"}
          </Button>}
        </div>
      </section>
      <section className={styles.panel + " " + styles.progress} aria-labelledby="progress-title">
        <div className={styles.panelHeader}><h2 id="progress-title">Tiến độ môn học</h2></div>
        <div className={styles.progressBody}>
          {progressSubjects.length ? <ul className="progress-list">{progressSubjects.slice(0, 5).map((subject) => {
            const progress = progressBySubject.get(subject.id);
            const share = progress ? Math.round(progress.done * 100 / progress.total) : null;
            return <li key={subject.id}><button type="button" onClick={() => open(profile.id, subject.id)}>
              <strong>{subject.name}</strong><span>{share === null ? "Chưa có việc" : share + "%"}</span>
            </button>{share !== null && <Progress percent={share} size="small" strokeColor="var(--brand-gradient)" railColor="var(--surface-sunken)"
              showInfo={false} aria-label={"Tiến độ " + subject.name} />}</li>;
          })}</ul> : <p className="muted">Thêm môn học để theo dõi việc đã hoàn thành.</p>}
        </div>
        <button className={styles.galaxy} type="button" onClick={showGalaxy}>
          <span className={styles.galaxyIcon}><Icon name="orbit" /></span>
          <span><strong>Vũ trụ học tập</strong><small>Xem tiến độ từng môn như một hành tinh</small></span>
          <Icon name="arrow" />
        </button>
      </section>
    </div>
  </div>;
}
