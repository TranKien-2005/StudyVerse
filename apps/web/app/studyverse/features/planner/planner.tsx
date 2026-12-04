"use client";

import { useMemo, useRef, useState } from "react";
import { Button, Checkbox, Empty, Form, Input, InputNumber, Modal, Select, Space } from "antd";
import { BookOpen, CalendarDays, Camera, ChevronLeft, ChevronRight, CircleAlert, ClipboardList, Clock3, Flag, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { api } from "../../lib/api";
import type { Run } from "../../lib/api";
import { addDays, calendarDays, conflicts, difference, label, schedule, today } from "../../lib/calendar";
import type { Slot } from "../../lib/calendar";
import { kindLabels, subjectTemplates, trackKinds, tracks, ungradedKinds } from "../../lib/model";
import type { Item, Kind, Profile, Track } from "../../lib/model";

import { priorityOptions, PriorityBadge, PrioritySelect, taskCompare, taskLike } from "../../components/priorities";
import type { Priorities, Priority } from "../../components/priorities";
import styles from "../../styles/workflow.module.css";
import { DateInput, TimeInput } from "../../components/fields";
import { useStudyIntro } from "../../motion/use-study-motion";
import "./planner-calendar.css";

const monthLabel = new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric", timeZone: "UTC" });
const dayMonthLabel = new Intl.DateTimeFormat("vi-VN", { month: "long", timeZone: "UTC" });
const dateRangeLabel = new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const viewOptions = [{ value: "day", label: "Ngày" }, { value: "week", label: "Tuần" }, { value: "month", label: "Tháng" }] as const;
const slotIcons: Partial<Record<Kind, typeof CalendarDays>> = {
  CLASS: BookOpen, PRACTICE: Wrench, EXAM: ClipboardList, TASK: ClipboardList, MILESTONE: Flag,
};

type CalendarView = (typeof viewOptions)[number]["value"];

function titleFor(profile: Profile) {
  return tracks[profile.track].label + (profile.grade ? " · Lớp " + profile.grade : "");
}

function CalendarSlot({ slot, overlap, child, source, compact, showProfile, onMove }: {
  slot: Slot; overlap: boolean; child: boolean; source: Priorities; compact: boolean; showProfile: boolean; onMove: (slot: Slot) => void;
}) {
  const { item } = slot;
  const Icon = slotIcons[item.kind] ?? CalendarDays;
  return <article className="study-calendar__slot" data-kind={item.kind}>
    <div className="study-calendar__slot-time">
      <Icon aria-hidden="true" size={14} /><span>{slot.start ? slot.start + "–" + slot.end : "Cả ngày"}</span>
    </div>
    <strong className="study-calendar__slot-title">{item.title}</strong>
    {compact ? showProfile && <small className="study-calendar__slot-meta">{slot.profile.name}</small>
      : <small className="study-calendar__slot-meta">{showProfile ? slot.profile.name + ", " : ""}{kindLabels[item.kind]}</small>}
    {taskLike(item) && <div className="study-calendar__priority">
      {child ? <PriorityBadge value={source.get(item.id)} compact={compact} /> : <PrioritySelect item={item} source={source} compact={compact} />}
    </div>}
    {overlap && <span className="study-calendar__warning"><CircleAlert size={13} aria-hidden="true" />Trùng giờ</span>}
    {!!item.repeatTo && !child && <button className="study-calendar__move" type="button" onClick={() => onMove(slot)}>Đổi buổi</button>}
  </article>;
}

export function Calendar({ profiles, run, child, source, capture }: {
  profiles: Profile[]; run: Run; child: boolean; source: Priorities; capture?: () => void;
}) {
  const [anchor, setAnchor] = useState(today);
  const [view, setView] = useState<CalendarView>("week");
  const [move, setMove] = useState<Slot | null>(null);
  const [priority, setPriority] = useState<Priority>();
  const [sort, setSort] = useState<"time" | "priority">("time");
  const calendarRef = useRef<HTMLDivElement>(null);
  useStudyIntro(calendarRef, { page: "calendar" });
  const currentDate = today();
  const dates = calendarDays(anchor, view);
  const firstDate = dates[0];
  const lastDate = dates[dates.length - 1];
  const slots = useMemo(() => schedule(profiles, firstDate, lastDate), [profiles, firstDate, lastDate]);
  const overlaps = useMemo(() => conflicts(slots), [slots]);
  const firstWeekday = view === "month" ? (new Date(firstDate).getUTCDay() + 6) % 7 : 0;
  const rangeLabel = view === "month" ? monthLabel.format(new Date(anchor)) : dateRangeLabel.formatRange(new Date(firstDate), new Date(lastDate));
  const slotsByDate = new Map<string, Slot[]>();

  for (const slot of slots) {
    if (priority && (!taskLike(slot.item) || source.get(slot.item.id) !== priority)) continue;
    const daySlots = slotsByDate.get(slot.date);
    if (daySlots) daySlots.push(slot);
    else slotsByDate.set(slot.date, [slot]);
  }
  if (sort === "priority") for (const daySlots of slotsByDate.values()) {
    daySlots.sort((first, second) => {
      if (taskLike(first.item) !== taskLike(second.item)) return taskLike(first.item) ? -1 : 1;
      return taskLike(first.item) ? taskCompare(first.item, second.item, source, "priority") : 0;
    });
  }
  function step(direction: number) {
    if (view === "month") {
      const [year, month] = anchor.split("-").map(Number);
      setAnchor(new Date(Date.UTC(year, month - 1 + direction, 1)).toISOString().slice(0, 10));
    } else setAnchor(addDays(anchor, direction * (view === "week" ? 7 : 1)));
  }
  const selectedSlots = slotsByDate.get(anchor) ?? [];

  function renderSlots(items: Slot[], compact = false) {
    return items.map((slot) => <CalendarSlot key={slot.item.id + slot.original} slot={slot} overlap={overlaps.has(slot)}
      child={child} source={source} compact={compact} showProfile={profiles.length > 1} onMove={setMove} />);
  }

  return <>
    <div ref={calendarRef} className="study-calendar" data-view={view}>
      <header className="study-calendar__heading" data-study-enter>
        <div><h1>Lịch học</h1><p>{profiles.length > 1 ? "Gộp lịch của " + profiles.length + " hồ sơ đang hoạt động" : "Buổi học, hạn nộp và lịch thi của bạn"}</p></div>
        <div className="heading-actions">
          {capture && <Button type="primary" icon={<Camera size={17} aria-hidden="true" />} onClick={capture}>Chụp thời khóa biểu</Button>}
          <div className="study-calendar__views" role="group" aria-label="Khoảng thời gian hiển thị">
            {viewOptions.map(({ value, label: viewLabel }) => <button type="button" key={value}
              aria-pressed={view === value} onClick={() => setView(value)}>{viewLabel}</button>)}
          </div>
        </div>
      </header>
      <section className="study-calendar__board" aria-label="Lịch học" data-study-enter>
        <div className="study-calendar__toolbar">
          <div className="study-calendar__range">
            <span><CalendarDays size={20} aria-hidden="true" /></span><h2 aria-live="polite">{rangeLabel}</h2>
          </div>
          <div className="study-calendar__controls">
            <button type="button" className="study-calendar__today" onClick={() => setAnchor(currentDate)}>Hôm nay</button>
            <div className="study-calendar__nav" role="group" aria-label="Chuyển ngày">
              <button type="button" aria-label="Trước" onClick={() => step(-1)}><ChevronLeft size={17} aria-hidden="true" /></button>
              <DateInput value={anchor} allowClear={false} variant="borderless" aria-label="Chọn ngày" onChange={(value) => value && setAnchor(value)} />
              <button type="button" aria-label="Sau" onClick={() => step(1)}><ChevronRight size={17} aria-hidden="true" /></button>
            </div>
          </div>
        </div>
        {(!child || overlaps.size > 0) && <div className="study-calendar__tools">
          {!child && <>
            <Select aria-label="Lọc ưu tiên trong lịch" allowClear placeholder="Mọi mức ưu tiên" value={priority} onChange={setPriority} options={priorityOptions} />
            <Select aria-label="Sắp xếp trong lịch" value={sort} onChange={setSort}
              options={[{ value: "time", label: "Theo giờ" }, { value: "priority", label: "Theo ưu tiên" }]} />
          </>}
          {overlaps.size > 0 && <span className="study-calendar__warning"><CircleAlert size={15} aria-hidden="true" />{overlaps.size} mục trùng giờ</span>}
        </div>}
        {view !== "day" && <div className="study-calendar__grid">
          {view === "month" && <>
            {weekdays.map((day) => <span className="study-calendar__column" key={day} aria-hidden="true">{day}</span>)}
            {Array.from({ length: firstWeekday }, (_, index) => <div className="study-calendar__pad" key={index} aria-hidden="true" />)}
          </>}
          {dates.map((date) => {
            const items = slotsByDate.get(date) ?? [];
            const isToday = date === currentDate;
            const hasConflict = items.some((slot) => overlaps.has(slot));
            const visibleItems = view === "month" ? items.slice(0, 2) : [];
            return <div className="study-calendar__day" data-today={isToday} data-selected={date === anchor} data-calendar-date={date} key={date}>
              <button className="study-calendar__date" type="button" aria-current={isToday ? "date" : undefined}
                aria-pressed={date === anchor} onClick={() => setAnchor(date)}>
                {view === "week" && <span className="study-calendar__weekday">{weekdays[(new Date(date).getUTCDay() + 6) % 7]}</span>}
                <time dateTime={date}>{Number(date.slice(-2))}</time>
                <span className="study-calendar__sr-only">{` ${dayMonthLabel.format(new Date(date))}, `}</span>
                <span className="study-calendar__day-count" data-conflict={hasConflict} data-empty={!items.length}>
                  {items.length || <span className="study-calendar__sr-only">0</span>}
                  <span className="study-calendar__sr-only">{` mục${hasConflict ? ", có trùng giờ" : ""}`}</span>
                </span>
                {view === "month" && items.length > 0 && <span className="study-calendar__month-preview" aria-hidden="true">
                  {visibleItems.map((slot) => <span className="study-calendar__month-slot" data-kind={slot.item.kind} key={slot.item.id + slot.original}>
                    <i />{slot.item.title}
                  </span>)}
                  {items.length > visibleItems.length && <span>+{items.length - visibleItems.length} mục</span>}
                </span>}
              </button>
              {view === "week" && <div className="study-calendar__week-slots">
                {items.length ? renderSlots(items, true) : <span className="study-calendar__dash" aria-hidden="true">—</span>}
              </div>}
            </div>;
          })}
        </div>}
        <section className="study-calendar__agenda" aria-label="Việc học trong ngày">
          <div className="study-calendar__agenda-title">
            <h3 aria-live="polite">{label(anchor)}{anchor === currentDate && <span>Hôm nay</span>}</h3>
            <small>{selectedSlots.length} mục</small>
          </div>
          {selectedSlots.length > 0 ? <div className="study-calendar__agenda-list">{renderSlots(selectedSlots)}</div>
            : <div className="study-calendar__empty"><Clock3 size={17} aria-hidden="true" />{priority ? "Không có việc học ở mức ưu tiên này." : "Ngày này chưa có lịch học."}</div>}
        </section>
      </section>
    </div>
    <Modal title="Đổi một buổi trong lịch lặp" open={!!move} onCancel={() => setMove(null)} footer={null} destroyOnHidden>
      {move && <Form layout="vertical" initialValues={{ date: move.date, start: move.start, end: move.end }}
        onFinish={async (values) => {
          if (await run(() => api("learning/items/" + move.item.id + "/occurrences/" + move.original, "PUT", values), "Đã đổi buổi học.")) setMove(null);
        }}>
        <Form.Item name="date" label="Ngày học bù" rules={[{ required: true, message: "Chọn ngày." }]}><DateInput /></Form.Item>
        <div className="form-row">
          <Form.Item name="start" label="Bắt đầu" rules={[{ required: true, message: "Chọn giờ bắt đầu." }]}><TimeInput /></Form.Item>
          <Form.Item name="end" label="Kết thúc" rules={[{ required: true, message: "Chọn giờ kết thúc." }]}><TimeInput /></Form.Item>
        </div>
        <Button type="primary" htmlType="submit">Lưu buổi học</Button>
      </Form>}
    </Modal>
  </>;
}

export function ItemEditor({ profile, item, run, close, initialKind, kindChoices, prioritySource }: {
  profile: Profile; item?: Item; run: Run; close: () => void; initialKind?: Kind; kindChoices?: Kind[]; prioritySource?: Priorities;
}) {
  const [form] = Form.useForm();
  const kind: Kind = Form.useWatch("kind", form) ?? item?.kind ?? initialKind ?? "TASK";
  const subjects = profile.semesters.flatMap((semester) => semester.subjects);
  const scheduleItem = ["CLASS", "PRACTICE", "EXAM"].includes(kind);
  const initial = { ...(item ?? { kind: initialKind ?? "TASK", date: today() }), priority: item ? prioritySource?.get(item.id) : "P3" };
  return <Form layout="vertical" form={form} initialValues={initial} onFinish={async (values) => {
    const { priority, ...fields } = values;
    const data = { ...fields, subjectId: values.subjectId ?? null,
      start: scheduleItem ? values.start : null, end: scheduleItem ? values.end : null,
      repeatTo: scheduleItem ? values.repeatTo : null, value: values.value ?? null };
    const path = item ? "learning/items/" + item.id : "learning/profiles/" + profile.id + "/items";
    if (await run(async () => {
      const saved = await api<Item>(path, item ? "PATCH" : "POST", data);
      if (prioritySource && priority) prioritySource.set(saved.id, priority);
    }, "Đã lưu việc học.")) close();
  }}>
    <Form.Item name="kind" label="Loại" rules={[{ required: true }]}><Select options={(kindChoices ?? trackKinds[profile.track]).map((value) => ({
      value, label: value === "CLASS" && profile.track === "CONTINUING" ? "Buổi học GDTX" : kindLabels[value],
    }))} /></Form.Item>
    <Form.Item name="title" label="Tiêu đề" rules={[{ required: true }]}><Input maxLength={150} autoFocus /></Form.Item>
    {prioritySource && <Form.Item name="priority" label="Mức ưu tiên"><Select options={priorityOptions} /></Form.Item>}
    {subjects.length > 0 && <Form.Item name="subjectId" label="Môn hoặc mô-đun"><Select allowClear
      options={subjects.map((subject) => ({ value: subject.id, label: subject.name }))} /></Form.Item>}
    <Form.Item name="details" label={kind === "LINK" ? "Đường dẫn HTTPS" : "Nội dung / ghi chú"}>
      {kind === "LINK" ? <Input type="url" /> : <Input.TextArea rows={2} maxLength={6000} />}
    </Form.Item>
    <Form.Item name="date" label={scheduleItem ? "Ngày học / kiểm tra" : "Hạn hoặc ngày ghi nhận"}><DateInput /></Form.Item>
    {scheduleItem && <><div className="form-row">
      <Form.Item name="start" label="Giờ bắt đầu" preserve={false}><TimeInput /></Form.Item>
      <Form.Item name="end" label="Giờ kết thúc" preserve={false}><TimeInput /></Form.Item>
    </div><Form.Item name="repeatTo" label="Lặp mỗi tuần đến ngày (tuỳ chọn)" preserve={false}><DateInput placeholder="Không lặp" /></Form.Item></>}
    {["GRADE", "PRACTICE", "INTERNSHIP"].includes(kind) && <Form.Item name="value" label={kind === "GRADE" ? "Điểm trên 10" : "Số giờ ghi nhận"} preserve={false}
      rules={kind === "GRADE" ? [{ required: true, message: "Nhập điểm trên thang 10." }] : undefined}>
      <InputNumber min={0} max={kind === "GRADE" ? 10 : 10000} step={0.5} />
    </Form.Item>}
    <Button type="primary" htmlType="submit">Lưu</Button>
  </Form>;
}

export function ProfileView({ profile, run, child, busy, enterChild, initialSubject, initialKind, prioritySource }: {
  profile: Profile; run: Run; child: boolean; busy: boolean; enterChild: () => void; initialSubject?: string; initialKind?: Kind; prioritySource?: Priorities;
}) {
  const [edit, setEdit] = useState<Item | "new" | null>(initialKind ? "new" : null);
  const [term, setTerm] = useState(false);
  const [subjectTerm, setSubjectTerm] = useState<string | null>(null);
  const [subjectFilter, setSubjectFilter] = useState(initialSubject);
  const [kindFilter, setKindFilter] = useState<Kind>();
  const [deleting, setDeleting] = useState<Item | null>(null);
  const [archiving, setArchiving] = useState(false);
  const subjects = profile.semesters.flatMap((semester) => semester.subjects);
  const tasks = profile.items.filter((item) => ungradedKinds.includes(item.kind));
  const hours = profile.items.filter((item) => item.kind === "PRACTICE" || item.kind === "INTERNSHIP")
    .reduce((total, item) => total + (item.value ?? 0), 0);
  const credits = subjects.filter((subject) => subject.completed).reduce((total, subject) => total + (subject.credits ?? 0), 0);
  const planned = subjects.reduce((total, subject) => total + (subject.credits ?? 0), 0);
  const date = today();
  const exams = schedule([profile], date, addDays(date, 365)).filter((slot) => slot.item.kind === "EXAM");
  const items = profile.items.filter((item) => (!subjectFilter || item.subjectId === subjectFilter) && (!kindFilter || item.kind === kindFilter));
  const childItems = items.filter((item) => ungradedKinds.includes(item.kind) && !item.done && (!item.date || item.date <= date)).slice(0, 5);
  const list = child ? childItems : items;
  const childSchedule = child ? schedule([profile], date, date).filter(({ item }) => item.kind === "CLASS" || item.kind === "EXAM") : [];
  return <>
    <div className={"section-head " + styles.heading}>
      <div><h1>{child ? "Hôm nay của em" : "Môn học"}</h1>
        <p>{child ? profile.name : profile.name + " — " + titleFor(profile)}</p></div>
      {!child && <Space wrap>
        {profile.track === "PRIMARY" && <Button onClick={enterChild}>Chế độ học sinh</Button>}
        <Button type="primary" icon={<Plus size={17} aria-hidden="true" />} onClick={() => setEdit("new")}>Thêm việc học</Button>
      </Space>}
    </div>
    <div className={"metric-row " + styles.profileMetrics}>
      <div><strong>{tasks.filter((item) => item.done).length}/{tasks.length}</strong><span>Việc đã hoàn thành</span></div>
      {profile.track === "VOCATIONAL" && <div><strong>{hours}</strong><span>Giờ thực hành / thực tập đã ghi nhận</span></div>}
      {profile.track === "UNIVERSITY" && <div><strong>{credits}/{planned}</strong><span>Tín chỉ tích lũy / đã lên kế hoạch</span></div>}
      {["HIGH", "CONTINUING"].includes(profile.track) && exams[0] && <div>
        <strong>{difference(date, exams[0].date)} ngày</strong><span>Đến {exams[0].item.title}</span></div>}
      {profile.track === "MIDDLE" && profile.grade === 9 && <div><strong>{tasks.filter((item) => item.kind === "MILESTONE" && item.done).length}</strong>
        <span>Cột mốc hướng học tiếp đã hoàn thành</span></div>}
    </div>
    {child && <section className="surface" aria-labelledby="child-today-title">
      <div className="surface-header"><h2 id="child-today-title">Lịch hôm nay</h2></div>
      {childSchedule.length ? <ul className="resource-list">{childSchedule.map((slot) =>
        <li key={slot.item.id + slot.original} className={"item-row resource-row " + styles.resourceRow}>
          <strong className="item-content">{slot.start ? slot.start + ", " : ""}{slot.item.title}</strong></li>)}</ul>
        : <p className="muted">Hôm nay em chưa có buổi học hoặc kiểm tra trong lịch.</p>}
    </section>}
    {!child && <section className="surface" aria-labelledby="terms-title">
      <div className="surface-header">
        <h2 id="terms-title">{profile.track === "VOCATIONAL" ? "Học kỳ và mô-đun" : "Học kỳ và môn học"}</h2>
        <Button icon={<Plus size={17} aria-hidden="true" />} onClick={() => setTerm(true)}>Thêm học kỳ</Button>
      </div>
      {!profile.semesters.length && <div className="empty-action">
        <p>Môn học được xếp theo học kỳ. Tạo học kỳ đầu tiên, rồi thêm các môn bạn đang học.</p>
        <Button type="primary" icon={<Plus size={17} aria-hidden="true" />} onClick={() => setTerm(true)}>Tạo học kỳ</Button>
      </div>}
      {profile.semesters.map((semester) => <div className={styles.term} key={semester.id}>
        <div className={styles.termHeader}><h3>{semester.name}</h3>
          <span>{label(semester.startsOn.slice(0, 10))} – {label(semester.endsOn.slice(0, 10))}</span>
          <Button size="small" type="text" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setSubjectTerm(semester.id)}>Thêm môn / mô-đun</Button></div>
        <div className={styles.subjectGrid}>{semester.subjects.map((subject) => {
          const work = tasks.filter((item) => item.subjectId === subject.id);
          const done = work.filter((item) => item.done).length;
          return <div key={subject.id} className={styles.subjectCard}>
            <button type="button" aria-pressed={subjectFilter === subject.id}
              onClick={() => setSubjectFilter(subjectFilter === subject.id ? undefined : subject.id)}>
              <strong>{subject.name}</strong>
              <small>{done}/{work.length} việc{subject.credits !== null && ", " + subject.credits + " tín chỉ"}</small>
            </button>
            <span className={styles.subjectBar} aria-hidden="true"><i style={{ width: (work.length ? done * 100 / work.length : 0) + "%" }} /></span>
            {profile.track === "UNIVERSITY" && <Checkbox checked={subject.completed}
              onChange={(event) => void run(() => api("learning/subjects/" + subject.id, "PATCH", { completed: event.target.checked }))}>Đã tích lũy</Checkbox>}
          </div>;
        })}</div>
      </div>)}
    </section>}
    <section className="surface" aria-labelledby="plan-title">
      <div className="surface-header">
        <h2 id="plan-title">{child ? "Việc của em" : "Kế hoạch và tiến độ"}</h2>
        {!child && <Space wrap>
          <Select aria-label="Lọc môn" allowClear placeholder="Tất cả môn" value={subjectFilter} onChange={setSubjectFilter}
            options={subjects.map((subject) => ({ value: subject.id, label: subject.name }))} />
          <Select aria-label="Lọc loại" allowClear placeholder="Mọi loại" value={kindFilter} onChange={setKindFilter}
            options={trackKinds[profile.track].map((value) => ({ value, label: kindLabels[value] }))} />
        </Space>}
      </div>
      {!list.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có mục học tập phù hợp" />}
      {list.length > 0 && <ul className="resource-list">{list.map((item) => <li className={"item-row resource-row " + styles.resourceRow} key={item.id}>
        {ungradedKinds.includes(item.kind) && <Checkbox checked={item.done} aria-label={"Hoàn thành " + item.title}
          onChange={(event) => void run(() => api("learning/items/" + item.id, "PATCH", { done: event.target.checked }))} />}
        <div className="item-content"><div><strong className={item.done ? styles.completedText : undefined}>{item.title}</strong>
          <span className={styles.itemTag}>{kindLabels[item.kind]}</span></div>
          <div className={styles.resourceMeta}>
            {item.date && <time dateTime={item.date}>{label(item.date)}</time>}
            {item.start && <span>{item.start + "–" + item.end}</span>}
            {item.value !== null && <span>{item.kind === "GRADE" ? item.value + "/10" : item.value + " giờ"}</span>}
          </div>
          {item.details && (item.kind === "LINK" ? <a href={item.details} target="_blank" rel="noreferrer">Mở tài liệu</a>
            : <p className={styles.itemDetails}>{item.details}</p>)}
        </div>
        {!child && <div className={styles.rowActions}>
          <Button type="text" size="small" icon={<Pencil size={16} aria-hidden="true" />} aria-label={"Sửa " + item.title} title="Sửa"
            onClick={() => setEdit(item)} />
          <Button type="text" size="small" danger icon={<Trash2 size={16} aria-hidden="true" />} aria-label={"Xóa " + item.title} title="Xóa"
            onClick={() => setDeleting(item)} />
        </div>}
      </li>)}</ul>}
    </section>
    {!child && <>
      <Button className="archive-trigger" type="text" size="small" onClick={() => setArchiving(true)}>Lưu trữ hồ sơ này</Button>
      <Modal title="Lưu trữ hồ sơ học tập?" open={archiving} onCancel={() => setArchiving(false)} okText="Lưu trữ" cancelText="Hủy"
        confirmLoading={busy} onOk={async () => {
          if (await run(() => api("learning/profiles/" + profile.id, "PATCH", { archived: true }), "Đã đưa hồ sơ vào lưu trữ.")) setArchiving(false);
        }}>
        <p><strong>{profile.name}</strong> sẽ rời danh sách đang hoạt động. Bạn có thể khôi phục hồ sơ từ Cài đặt.</p>
      </Modal>
    </>}
    <Modal title={edit === "new" ? "Thêm việc học" : "Sửa việc học"} open={!!edit} onCancel={() => setEdit(null)} footer={null} destroyOnHidden>
      {edit && <ItemEditor profile={profile} item={edit === "new" ? undefined : edit} initialKind={initialKind} prioritySource={edit === "new" ? (initialKind === "TASK" || initialKind === "EXAM" || initialKind === "MILESTONE" ? prioritySource : undefined) : taskLike(edit) ? prioritySource : undefined} run={run} close={() => setEdit(null)} />}
    </Modal>
    <Modal title="Thêm học kỳ" open={term} onCancel={() => setTerm(false)} footer={null} destroyOnHidden>
      <Form layout="vertical" onFinish={async (values) => {
        if (await run(() => api("learning/profiles/" + profile.id + "/semesters", "POST", values), "Đã thêm học kỳ.")) setTerm(false);
      }}>
        <Form.Item name="name" label="Tên học kỳ" rules={[{ required: true }]}><Input /></Form.Item>
        <div className="form-row">
          <Form.Item name="startsOn" label="Bắt đầu" rules={[{ required: true, message: "Chọn ngày bắt đầu." }]}><DateInput /></Form.Item>
          <Form.Item name="endsOn" label="Kết thúc" rules={[{ required: true, message: "Chọn ngày kết thúc." }]}><DateInput /></Form.Item>
        </div>
        <Button type="primary" htmlType="submit">Lưu học kỳ</Button>
      </Form>
    </Modal>
    <Modal title="Thêm môn / mô-đun" open={!!subjectTerm} onCancel={() => setSubjectTerm(null)} footer={null} destroyOnHidden>
      <Form layout="vertical" onFinish={async (values) => {
        if (await run(() => api("learning/semesters/" + subjectTerm + "/subjects", "POST", values), "Đã thêm môn học.")) setSubjectTerm(null);
      }}>
        <Form.Item name="name" label="Tên môn" rules={[{ required: true }]}><Input /></Form.Item>
        {subjectTemplates[profile.track].length > 0 && <p className="muted">Gợi ý: {subjectTemplates[profile.track].join(", ")}.</p>}
        {profile.track === "UNIVERSITY" && <Form.Item name="credits" label="Số tín chỉ"><InputNumber min={0} max={60} /></Form.Item>}
        <Button type="primary" htmlType="submit">Lưu môn học</Button>
      </Form>
    </Modal>
    <Modal title="Xóa việc học?" open={!!deleting} onCancel={() => setDeleting(null)} okText="Xóa" cancelText="Hủy"
      okButtonProps={{ danger: true }} onOk={async () => {
        if (deleting && await run(() => api("learning/items/" + deleting.id, "DELETE"), "Đã xóa việc học.")) setDeleting(null);
      }}>{deleting?.title}</Modal>
  </>;
}
