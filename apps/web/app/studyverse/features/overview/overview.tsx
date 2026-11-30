"use client";

import { useState } from "react";
import { Button, Checkbox, Progress } from "antd";
import { api } from "../../lib/api";
import type { Run } from "../../lib/api";
import { addDays, calendarDays, label, nowTime, schedule, today } from "../../lib/calendar";
import { tracks, ungradedKinds } from "../../lib/model";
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

export function Overview({ profile, source, run, busy, minutes, open, showTasks, showCalendar, showGalaxy, showFocus, capture }: {
  profile: Profile; source: Priorities; run: Run; busy: boolean; minutes: number; capture?: (intent?: CaptureIntent) => void;
  open: (id: string, subjectId?: string, kind?: Kind) => void;
  showTasks: (scope?: TaskScope) => void; showCalendar: () => void; showGalaxy: () => void; showFocus: () => void;
}) {
  const [selectedDay, setSelectedDay] = useState<string>();
  const [expandedDay, setExpandedDay] = useState<string>();
  const date = today();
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
  const clock = nowTime();
  const next = upcoming.find((slot) => (slot.item.kind === "CLASS" || slot.item.kind === "PRACTICE")
    && (slot.date > date || (slot.date === date && (slot.end ?? slot.start ?? "24:00") > clock)));
  const shown = [...taskItems].sort((a, b) => Number(a.done) - Number(b.done) || taskCompare(a, b, source, "deadline"));

  const action = focus[profile.track];
  const time = minutes >= 60 ? Math.floor(minutes / 60) + " giờ" + (minutes % 60 ? " " + minutes % 60 + " phút" : "") : minutes + " phút";
  const steps = [
    { done: subjects.length > 0, title: "Thêm môn học", detail: "Tạo học kỳ rồi thêm các môn bạn đang học.", action: () => open(profile.id) },
    { done: profile.items.length > 0, title: action.action, detail: "Thêm việc đầu tiên để Tổng quan và Lịch học có dữ liệu.",
      action: () => open(profile.id, undefined, action.kind) },
    { done: minutes > 0, title: "Thử một phiên Tập trung", detail: "Đặt đồng hồ 25 phút và học không xao nhãng.", action: showFocus },
  ];
  const setup = !(subjects.length && profile.items.length);
  const summaries: { value: number | string; label: string; icon: IconName; tone: string; action: () => void }[] = [
    { value: due.length, label: "Sắp đến hạn", icon: "calendar", tone: "amber", action: () => showTasks("due") },
    { value: complete, label: "Đã hoàn thành", icon: "check", tone: "mint", action: () => showTasks("done") },
    { value: subjects.length, label: "Môn học", icon: "book", tone: "violet", action: () => open(profile.id) },
    { value: time, label: "Tập trung tuần này", icon: "timer", tone: "blue", action: showFocus },
  ];

  return <div className={styles.overview}>
    <section className={styles.hero} aria-labelledby="overview-title">
      <div className={styles.heroContent}>
        <time className={styles.heroDate} dateTime={date}><Icon name="calendar" />{label(date)}</time>
        <h1 id="overview-title">{profile.name}</h1>
        <p className={styles.profile}>{tracks[profile.track].label}{profile.grade ? " · Lớp " + profile.grade : ""}</p>
        <div className={styles.heroActions}>
          {subjects.length ? <button type="button" className={styles.add} onClick={() => open(profile.id, undefined, action.kind)}><Icon name="plus" />{action.action}</button>
            : <button type="button" className={styles.add} onClick={() => open(profile.id)}><Icon name="plus" />Thêm môn học</button>}
          <button type="button" className={styles.focus} onClick={showFocus}><Icon name="timer" />Tập trung</button>
        </div>
      </div>
      <button className={styles.next} type="button" onClick={showCalendar}>
        <span className={styles.nextIcon}><Icon name="calendar" /></span>
        <span className={styles.nextLabel}>Buổi học kế tiếp</span>
        <strong>{next ? next.item.title : "Chưa có buổi học trong 7 ngày tới"}</strong>
        <span className={styles.nextDetail}>
          {next ? <time dateTime={next.start ? next.date + "T" + next.start + "+07:00" : next.date}>
            {next.date === date ? "Hôm nay" : label(next.date)}{next.start ? " · " + next.start : " · Cả ngày"}
          </time> : "Mở lịch học"}
          <Icon name="arrow" />
        </span>
      </button>
    </section>
    {capture && <section className={styles.capture} data-compact={!setup || undefined} aria-labelledby="capture-hero-title">
      <div className={styles.captureFrame}>
        <span className={styles.captureLens} aria-hidden="true"><Icon name="camera" /></span>
        <div className={styles.captureCopy}>
          <h2 id="capture-hero-title">Thả bất kỳ thứ gì vào đây</h2>
          <p>Ảnh thời khóa biểu, thông báo bài tập, bảng điểm hay tài liệu học. AI soạn sẵn lịch, nhiệm vụ, đề và flashcards, bạn chỉ xem lại rồi lưu.</p>
        </div>
        <button type="button" className={styles.captureMain} onClick={() => capture()}><Icon name="camera" />Chụp hoặc chọn tệp</button>
      </div>
      <div className={styles.captureKinds} role="group" aria-label="Chọn trước loại nội dung">
        {captureKinds.map((kind) => <button type="button" key={kind.intent} onClick={() => capture(kind.intent)}>
          <Icon name={kind.icon} />{kind.label}</button>)}
      </div>
      {setup && <p className={styles.captureManual}>Muốn tự nhập?{" "}
        <button type="button" onClick={() => open(profile.id)}>Thêm môn học</button>{" "}hoặc{" "}
        <button type="button" onClick={() => open(profile.id, undefined, action.kind)}>{action.action.toLocaleLowerCase("vi")}</button>.</p>}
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
        <span className={styles.statInfo}><span>{stat.label}</span><strong>{stat.value}</strong></span>
        <span className={styles.statArrow}><Icon name="arrow" /></span>
      </button></li>)}
    </ul>
    <div className={styles.board}>
      <section className={styles.panel} aria-labelledby="overview-task-title">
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
                {item.date ? <time className={overdue ? styles.overdue : undefined} dateTime={item.date}>{overdue ? "Quá hạn · " : ""}{label(item.date)}</time> : "Chưa đặt hạn"}
                {subject && " · " + subject}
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
              {activeSlots.slice(0, expandedDay === activeDay ? undefined : 3).map(({ original, item, start }) => <li key={item.id + original}>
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
        <section className={styles.panel} aria-labelledby="progress-title">
          <div className={styles.panelHeader}><h2 id="progress-title">Tiến độ môn học</h2><span className={styles.statIcon + " tone-violet"}><Icon name="chart" /></span></div>
          <div className={styles.progressBody}>
            {progressSubjects.length ? <ul className="progress-list">{progressSubjects.slice(0, 5).map((subject) => {
              const progress = progressBySubject.get(subject.id);
              const percent = progress ? Math.round(progress.done * 100 / progress.total) : null;
              return <li key={subject.id}><button type="button" onClick={() => open(profile.id, subject.id)}>
                <strong>{subject.name}</strong><span>{percent === null ? "Chưa có việc" : percent + "%"}</span>
              </button>{percent !== null && <Progress percent={percent} strokeColor="var(--overview-accent)" showInfo={false} aria-label={"Tiến độ " + subject.name} />}</li>;
            })}</ul> : <p className="muted">Thêm môn học để theo dõi việc đã hoàn thành.</p>}
          </div>
          <button className={styles.galaxy} type="button" onClick={showGalaxy}>
            <span className={styles.galaxyIcon}><Icon name="orbit" /></span>
            <span><strong>Study Galaxy</strong><small>Khám phá tiến độ theo môn</small></span>
            <Icon name="arrow" />
          </button>
        </section>
      </div>
    </div>
  </div>;
}
