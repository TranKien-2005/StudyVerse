"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Button, Checkbox, Form, Input, Select } from "antd";
import { ArrowRight } from "lucide-react";
import { api, messageOf } from "../../lib/api";
import { tracks } from "../../lib/model";
import type { Session, Track } from "../../lib/model";
import { BrandGlyph } from "../../components/study-icon";
import { StudyGlyph } from "../../components/study-glyphs";
import type { GlyphName } from "../../components/study-glyphs";
import { useLandingMotion } from "../../motion/use-landing-motion";
import { PublicFooter, PublicHero, PublicNavigation, PublicProduct } from "./public-product";

export const levels = [
  { id: 1, label: "Tiểu học", range: "Lớp 1–5", description: "Việc hôm nay, mục tiêu tuần và bài luyện ngắn.", tracks: ["PRIMARY"] },
  { id: 2, label: "Trung học cơ sở", range: "Lớp 6–9", description: "Sắp xếp môn học, bài tập và lịch kiểm tra.", tracks: ["MIDDLE"] },
  { id: 3, label: "THPT / GDTX", range: "Lớp 10–12", description: "Lập kế hoạch ôn thi và theo dõi các mốc sắp tới.", tracks: ["HIGH", "CONTINUING"] },
  { id: 4, label: "Nghề nghiệp / Cao đẳng–Đại học", range: "Theo chương trình", description: "Quản lý ca thực hành, học phần, tín chỉ và đồ án.", tracks: ["VOCATIONAL", "UNIVERSITY"] },
] as const;

type Level = typeof levels[number];
const levelIcons: Record<Level["id"], GlyphName> = { 1: "spark", 2: "book", 3: "target", 4: "orbit" };
export type ProfileChoice = { track: Track; grade?: number; name: string };

export function Mark() {
  return <div className="brand"><span className="brand-mark"><BrandGlyph /></span><strong>StudyVerse</strong></div>;
}

export function LevelPicker({ onFinish, allowPrimary = true, showName = false, working = false }: {
  onFinish: (profile: ProfileChoice) => void; allowPrimary?: boolean; showName?: boolean; working?: boolean;
}) {
  const [level, setLevel] = useState<Level>();
  const [track, setTrack] = useState<Track>();
  const [grade, setGrade] = useState<number>();
  const [name, setName] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (level) heading.current?.focus(); }, [level]);
  if (!level) return <div className="level-grid">
    {levels.map((option) => <button className={"level-card level-" + option.id} key={option.id}
      disabled={option.id === 1 && !allowPrimary}
      onClick={() => {
        setLevel(option);
        setTrack(option.tracks.length === 1 ? option.tracks[0] : undefined);
        setGrade(undefined);
        setName("");
      }}>
      <span className="level-art"><StudyGlyph name={levelIcons[option.id]} size={30} /></span>
      <span className="level-card-copy"><span className="level-range">{option.range}</span>
        <strong>{option.label}</strong><span className="level-description">{option.id === 1 && !allowPrimary
          ? "Hồ sơ này cần tài khoản phụ huynh." : option.description}</span></span>
    </button>)}
  </div>;

  const program = track && tracks[track];
  const valid = program && (!program.from || grade !== undefined);
  return <div className={"level-details level-" + level.id}>
    <Button type="text" onClick={() => setLevel(undefined)}>Chọn lại cấp độ</Button>
    <h3 ref={heading} tabIndex={-1}>{level.label}</h3>
    {level.id === 1 && <p>Phụ huynh thiết lập lịch và việc cần làm. Bé xem kế hoạch ở chế độ học sinh.</p>}
    <div className="onboarding-fields">
      {level.tracks.length > 1 && <label>Chương trình
        <Select aria-label="Chương trình" placeholder="Chọn chương trình" value={track} onChange={(value) => { setTrack(value); setGrade(undefined); }}
          options={level.tracks.map((value) => ({ value, label: tracks[value].label }))} /></label>}
      {program && program.from > 0 && <label>Lớp
        <Select aria-label="Lớp" placeholder="Chọn lớp" value={grade} onChange={setGrade}
          options={Array.from({ length: program.to - program.from + 1 }, (_, index) => ({
            value: program.from + index, label: "Lớp " + (program.from + index),
          }))} /></label>}
      {showName && <label>Tên hồ sơ <Input value={name} maxLength={100} onChange={(event) => setName(event.target.value)} /></label>}
    </div>
    <Button type="primary" size="large" loading={working} disabled={!valid} onClick={() => {
      if (track && program) onFinish({ track, grade, name: name.trim() || (grade ? "Lớp " + grade + " · " + program.label : program.label) });
    }}>{showName ? "Tạo hồ sơ" : "Tiếp tục"}</Button>
  </div>;
}

export function Welcome({ signedIn }: { signedIn: (session: Session) => void }) {
  const [mode, setMode] = useState<"choose" | "login" | "register">("choose");
  const [profile, setProfile] = useState<ProfileChoice>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const levelsHeading = useRef<HTMLHeadingElement>(null);
  const returningToLevels = useRef(false);
  const landing = useRef<HTMLDivElement>(null);
  useLandingMotion(landing, mode === "choose");
  const changeMode = (next: typeof mode) => {
    returningToLevels.current = next === "choose";
    setError("");
    setMode(next);
  };
  useEffect(() => {
    if (mode !== "choose") heading.current?.focus();
    else if (returningToLevels.current) {
      returningToLevels.current = false;
      levelsHeading.current?.focus();
    } else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [mode]);

  return <div ref={landing} className={"welcome study-landing" + (profile && mode === "register" ? " level-" + tracks[profile.track].level : "")}>
    {mode === "choose" && <div className="public-progress" data-progress aria-hidden="true" />}
    <a className="skip-link" href="#public-content">Đến nội dung chính</a>
    <header className={"welcome-header" + (mode === "choose" ? " public-header" : "")} id="study-home">
      {mode === "choose" ? <a className="public-wordmark" href="#study-home" aria-label="StudyVerse, đầu trang"><Mark /></a> : <Mark />}
      {mode === "choose" && <PublicNavigation />}
      <Button icon={mode === "choose" ? <ArrowRight size={17} aria-hidden="true" /> : undefined} iconPlacement="end"
        onClick={() => changeMode(mode === "login" ? "choose" : "login")}>
        {mode === "login" ? "Chọn cấp độ" : "Đăng nhập"}
      </Button>
    </header>
    <main className="welcome-layout" data-mode={mode} id="public-content" tabIndex={-1}>
      {mode === "choose" ? <PublicHero /> : <section className="landing-hero">
        <div className="landing-copy">
          <p className="landing-side-title">Trở lại nhịp học.</p>
          <p>Gom lịch học, hạn nộp và tiến độ từng môn để biết hôm nay nên bắt đầu từ đâu.</p>
        </div>
      </section>}
      {mode === "choose" && <PublicProduct />}
      <section className="welcome-panel" id="study-levels" aria-labelledby={mode === "choose" ? "study-levels-title" : undefined} tabIndex={mode === "choose" ? -1 : undefined}>
        {mode === "choose" ? <>
          <h2 id="study-levels-title" ref={levelsHeading} tabIndex={-1}>Bạn đang học cấp nào?</h2>
          <p className="welcome-lead">Chọn cấp độ để StudyVerse đưa những việc quan trọng nhất lên đầu.</p>
          <LevelPicker onFinish={(value) => { setProfile(value); changeMode("register"); }} />
          <p className="welcome-note">Bạn có thể thêm chương trình khác sau khi đăng ký.</p>
        </> : <>
          <Button type="text" onClick={() => changeMode("choose")}>Quay lại chọn cấp độ</Button>
          <h1 ref={heading} tabIndex={-1}>{mode === "login" ? "Chào mừng trở lại" : "Tạo tài khoản"}</h1>
          {mode === "register" && profile && <div className="chosen-program">
            <strong>{tracks[profile.track].label}</strong>{profile.grade && <span>Lớp {profile.grade}</span>}
          </div>}
          {error && <Alert type="error" title={error} showIcon />}
          <Form layout="vertical" key={mode} onFinish={async (values) => {
            setWorking(true);
            setError("");
            try {
              signedIn(await api<Session>("auth/" + mode, "POST", mode === "register" ? { ...values, profile } : values));
            } catch (err) { setError(messageOf(err)); }
            finally { setWorking(false); }
          }}>
            {mode === "register" && <>
              <Form.Item name="name" label="Tên hiển thị" rules={[{ required: true }]}><Input autoComplete="name" /></Form.Item>
              <Form.Item name="handle" label="Tên tài khoản" rules={[{ required: true }]}><Input autoComplete="username" spellCheck={false} placeholder="vi_du_study" /></Form.Item>
            </>}
            <Form.Item name="email" label="Email" rules={[{ required: true, type: "email" }]}>
              <Input type="email" spellCheck={false} autoComplete={mode === "login" ? "username" : "email"} /></Form.Item>
            <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, min: 8 }]}>
              <Input.Password autoComplete={mode === "login" ? "current-password" : "new-password"} /></Form.Item>
            {mode === "register" && <>
              <Form.Item name="adult" valuePropName="checked" rules={profile?.track === "PRIMARY" ? [{
                validator: (_, value) => value === true ? Promise.resolve() : Promise.reject(new Error("Phụ huynh cần xác nhận để tạo hồ sơ tiểu học.")),
              }] : undefined}><Checkbox>{profile?.track === "PRIMARY" ? "Tôi đủ 18 tuổi và đang tạo hồ sơ cho con." : "Tôi đủ 18 tuổi."}</Checkbox></Form.Item>
              <details className="invite-field"><summary>Tôi có mã mời</summary>
                <Form.Item name="inviteCode" label="Mã mời"><Input autoComplete="off" spellCheck={false} /></Form.Item></details>
            </>}
            <Button type="primary" size="large" htmlType="submit" loading={working} block>
              {mode === "login" ? "Đăng nhập" : "Tạo tài khoản và bắt đầu"}
            </Button>
          </Form>
        </>}
      </section>
    </main>
    {mode === "choose" && <PublicFooter />}
  </div>;
}
