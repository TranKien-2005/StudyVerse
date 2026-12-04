"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
import { Button, Progress, Segmented } from "antd";
import { ArrowDownRight, ArrowUpRight, CircleUserRound, Minus, Orbit, Plus, RotateCcw, RotateCw, Scan } from "lucide-react";
import { label, today } from "../../lib/calendar";
import { kindLabels, ungradedKinds } from "../../lib/model";
import type { Item, Profile } from "../../lib/model";
import { PriorityBadge, taskCompare, taskLike } from "../../components/priorities";
import type { Priorities } from "../../components/priorities";
import { SpaceStage, useSpaceProfile } from "../../space/space-stage";
import type { CameraAction, CameraCommand } from "../../space/space-stage";

/** Màu hành tinh (Giấy vở): lục mực, đào, trời, hồng đất, cát, lá. Dùng chung cho cảnh 3D. */
const colors = ["#5fd3ad", "#e0a36b", "#8db8ea", "#d98ca8", "#c9c2a8", "#9fc7a3"];
const cameraActions = [
  { id: "left", label: "Xoay trái", Icon: RotateCcw },
  { id: "right", label: "Xoay phải", Icon: RotateCw },
  { id: "closer", label: "Phóng to", Icon: Plus },
  { id: "farther", label: "Thu nhỏ", Icon: Minus },
  { id: "reset", label: "Đặt lại góc nhìn", Icon: Scan },
] as const;

export function StudyGalaxy({ profiles, profile, source, userName, selectProfile, open, add, child }: {
  profiles: Profile[]; profile?: Profile; source: Priorities; userName: string;
  selectProfile: (id: string) => void; open: (id: string, subjectId?: string) => void; add: () => void; child: boolean;
}) {
  const capability = useSpaceProfile();
  const [view, setView] = useState<"2D" | "3D">();
  const [selection, setSelection] = useState<string>();
  const [command, setCommand] = useState<CameraCommand>();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = profiles.filter((entry) => !entry.archived);
  const date = today();
  const linked = new Map<string, Item[]>();
  for (const item of profile?.items ?? []) {
    if (!item.subjectId) continue;
    const entries = linked.get(item.subjectId);
    if (entries) entries.push(item);
    else linked.set(item.subjectId, [item]);
  }
  const subjects = (profile?.semesters.flatMap((semester) => semester.subjects.map((subject) => ({ ...subject, term: semester.name }))) ?? [])
    .map((subject, index) => {
      const items = linked.get(subject.id) ?? [];
      const tracked = items.filter((item) => ungradedKinds.includes(item.kind));
      const done = tracked.filter((item) => item.done).length;
      return { ...subject, items, done, total: tracked.length, color: colors[index % colors.length],
        progress: tracked.length ? Math.round(done * 100 / tracked.length) : null };
    });
  const selected = subjects.find((subject) => subject.id === selection) ?? subjects[0];
  const work = selected?.items.filter((item) => ungradedKinds.includes(item.kind) || taskLike(item))
    .sort((a, b) => Number(a.done) - Number(b.done) || taskCompare(a, b, source, "deadline")) ?? [];
  const available = capability?.supported && !failed;
  const currentView = available && (view === "3D" || (!view && !capability?.reduced && !capability?.saveData)) ? "3D" : "2D";
  const in3D = !!selected && currentView === "3D";

  function chooseView(next: "2D" | "3D") {
    setReady(false);
    setCommand(undefined);
    setView(next);
  }

  function moveCamera(action: CameraAction) {
    setCommand((previous) => ({ action, sequence: (previous?.sequence ?? 0) + 1 }));
  }

  return <>
    <header className="galaxy-heading">
      <div><h1>Vũ trụ học tập</h1><p>{profile ? profile.name : "Chọn một hồ sơ để khám phá các môn học."}</p></div>
      <div className="galaxy-heading-actions">
        {!!subjects.length && <Segmented<"2D" | "3D"> aria-label="Chế độ hiển thị Study Galaxy" value={currentView} onChange={chooseView}
          options={[{ label: "2D", value: "2D" }, { label: "3D", value: "3D", disabled: !available }]} />}
        {!child && <Button onClick={add} icon={<Plus size={17} aria-hidden="true" />}>Thêm hồ sơ học tập</Button>}
      </div>
    </header>
    {!!subjects.length && <div className="galaxy-layout">
      <section className="galaxy-map" aria-labelledby="galaxy-map-title">
        <div className={"galaxy-viewport" + (in3D ? " galaxy-viewport-3d" : "")}>
          {in3D && <SpaceStage variant="galaxy" profile={capability} planets={subjects} selected={selected?.id} select={setSelection} command={command}
            onFailure={() => setFailed(true)} onReady={() => setReady(true)} />}
          <div className="galaxy-map-caption">
            <h2 id="galaxy-map-title"><Orbit size={20} aria-hidden="true" /> Study Galaxy</h2>
            <span>{subjects.length} môn học</span>
          </div>
          {(!in3D || !ready) && <div className="galaxy-2d">
            <div className="galaxy-center"><CircleUserRound size={20} aria-hidden="true" />{userName}</div>
            <div className="galaxy-planet-grid">
              {subjects.map((subject) => <button type="button" key={subject.id} aria-pressed={selected?.id === subject.id}
                onClick={() => setSelection(subject.id)} style={{ "--planet-color": subject.color, "--planet-progress": (subject.progress ?? 0) + "%" } as CSSProperties}>
                <span className="galaxy-planet-disc" aria-hidden="true" />
                <strong>{subject.name}</strong><small>{subject.progress === null ? "Chưa có việc" : subject.progress + "%"}</small>
              </button>)}
            </div>
          </div>}
          {in3D && !ready && <span className="galaxy-hint" role="status">Đang tải bản đồ 3D…</span>}
        </div>
        {in3D && ready && <div className="galaxy-legend">
          <div className="galaxy-map-tools">
            <div className="galaxy-center"><CircleUserRound size={16} aria-hidden="true" />{userName}</div>
            <div className="camera-actions" aria-label="Điều khiển góc nhìn" role="group">
              {cameraActions.map(({ id, label: name, Icon }) => <button type="button" aria-label={name} title={name} key={id} onClick={() => moveCamera(id)}>
                <Icon size={17} aria-hidden="true" />
              </button>)}
            </div>
          </div>
          <p>Kéo để xoay, cuộn hoặc chụm để thu phóng. Vòng sáng thể hiện tiến độ.</p>
          <ul aria-label="Chọn môn học">{subjects.map((subject) => <li key={subject.id}>
            <button type="button" aria-pressed={selected?.id === subject.id} onClick={() => setSelection(subject.id)}>
              <i style={{ backgroundColor: subject.color }} aria-hidden="true" />{subject.name}
            </button>
          </li>)}</ul>
        </div>}
        <p className="galaxy-selection-status" role="status">{selected ? "Đã chọn môn " + selected.name : ""}</p>
        <a className="galaxy-jump" href="#galaxy-subject-title">Xem môn đã chọn <ArrowDownRight size={16} aria-hidden="true" /></a>
        {(failed || capability?.supported === false) && <p className="galaxy-legend" role="status">Thiết bị đang dùng bản đồ 2D vì WebGL chưa khả dụng.</p>}
      </section>
      {selected && profile && <section className="surface galaxy-detail" aria-labelledby="galaxy-subject-title">
        <header>
          <p>{selected.term}</p>
          <h2 id="galaxy-subject-title" tabIndex={-1}>{selected.name}</h2>
        </header>
        <div className="galaxy-progress">
          <span>Tiến độ môn học</span><strong>{selected.progress === null ? "Chưa có việc" : selected.progress + "%"}</strong>
          <Progress percent={selected.progress ?? 0} strokeColor="var(--primary)" showInfo={false} aria-label={"Tiến độ " + selected.name} />
          <small>{selected.done}/{selected.total} việc đã hoàn thành{selected.completed && " · Đã hoàn thành môn học"}</small>
        </div>
        <h3>Nhiệm vụ và hạn nộp</h3>
        {work.length ? <ul className="resource-list galaxy-tasks">{work.map((item) => <li key={item.id}>
          <div>
            <strong className={item.done ? "task-done" : undefined}>{item.title}</strong>
            <small className={item.date && item.date < date && !item.done ? "galaxy-overdue" : undefined}>
              {item.done ? "Đã hoàn thành · " : item.date && item.date < date ? "Quá hạn · " : ""}
              {item.date ? label(item.date) : "Chưa đặt hạn"} · {kindLabels[item.kind]}
            </small>
          </div>
          <PriorityBadge value={source.get(item.id)} />
        </li>)}</ul> : <p className="muted">Môn này chưa có nhiệm vụ.</p>}
        <Button onClick={() => open(profile.id, selected.id)} icon={<ArrowUpRight size={17} aria-hidden="true" />} iconPlacement="end">Mở chi tiết môn học</Button>
      </section>}
    </div>}
    {profile && !subjects.length && <section className="surface galaxy-empty">
      <h2>Hồ sơ này chưa có môn học</h2><p className="muted">Mỗi môn sẽ xuất hiện trên bản đồ khi được thêm vào học kỳ.</p>
      <Button onClick={() => open(profile.id)}>{child ? "Mở hồ sơ" : "Mở hồ sơ và môn học"}</Button>
    </section>}
    {!!active.length && !child && <section className="surface galaxy-profiles" aria-labelledby="galaxy-profiles-title">
      <h2 id="galaxy-profiles-title">Hồ sơ học tập</h2>
      <ul>{active.map((entry) => <li key={entry.id}><button type="button" aria-pressed={entry.id === profile?.id} onClick={() => selectProfile(entry.id)}>
        <span>{entry.name}</span><ArrowDownRight size={17} aria-hidden="true" />
      </button></li>)}</ul>
    </section>}
  </>;
}
