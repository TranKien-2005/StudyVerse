"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Alert, Button, Checkbox, ConfigProvider, Form, Input, Select } from "antd";
import type { ThemeConfig } from "antd";
import viVN from "antd/locale/vi_VN";
import { ArrowLeft } from "lucide-react";
import { api, messageOf } from "../../lib/api";
import { themeFor } from "../../lib/design";
import { tracks } from "../../lib/model";
import type { Session, Track } from "../../lib/model";
import { BrandGlyph } from "../../components/study-icon";
import { StudyGlyph } from "../../components/study-glyphs";
import type { GlyphName } from "../../components/study-glyphs";
import { useVividLanding } from "../../motion/use-vivid-landing";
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

/** Trang công khai (giới thiệu, đăng nhập, đăng ký) luôn dùng giao diện sáng, bất kể lựa chọn trong ứng dụng. */
const paperTheme: ThemeConfig = { ...themeFor("light"), inherit: false };

export function Mark() {
  return <div className="brand"><span className="brand-mark"><BrandGlyph /></span><strong translate="no">StudyVerse</strong></div>;
}

export function LevelPicker({ onFinish, allowPrimary = true, showName = false, working = false }: {
  onFinish: (profile: ProfileChoice) => void; allowPrimary?: boolean; showName?: boolean; working?: boolean;
}) {
  const [level, setLevel] = useState<Level>();
  const [track, setTrack] = useState<Track>();
  const [grade, setGrade] = useState<number>();
  const [name, setName] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const buttons = useRef<Partial<Record<Level["id"], HTMLButtonElement | null>>>({});
  const lastLevel = useRef<Level["id"]>(undefined);
  const fieldId = useId();
  useEffect(() => {
    if (level) heading.current?.focus();
    else if (lastLevel.current) buttons.current[lastLevel.current]?.focus();
  }, [level]);
  if (!level) return <div className="level-grid">
    {levels.map((option) => <button className={"level-card level-" + option.id} key={option.id}
      type="button" ref={(button) => { buttons.current[option.id] = button; }}
      disabled={option.id === 1 && !allowPrimary}
      onClick={() => {
        lastLevel.current = option.id;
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
    <Button type="text" icon={<ArrowLeft size={16} aria-hidden="true" />} onClick={() => setLevel(undefined)}>Chọn lại cấp độ</Button>
    <div className="level-details-head">
      <span className="level-art"><StudyGlyph name={levelIcons[level.id]} size={30} /></span>
      <div className="level-card-copy"><span className="level-range">{level.range}</span>
        <h3 ref={heading} tabIndex={-1}>{level.label}</h3></div>
    </div>
    {level.id === 1 && <p className="level-details-note">Phụ huynh thiết lập lịch và việc cần làm. Bé xem kế hoạch ở chế độ học sinh.</p>}
    <div className="onboarding-fields">
      {level.tracks.length > 1 && <label htmlFor={fieldId + "-program"}>Chương trình
        <Select id={fieldId + "-program"} placeholder="Chọn chương trình" value={track} onChange={(value) => { setTrack(value); setGrade(undefined); }}
          options={level.tracks.map((value) => ({ value, label: tracks[value].label }))} /></label>}
      {program && program.from > 0 && <label htmlFor={fieldId + "-grade"}>Lớp
        <Select id={fieldId + "-grade"} placeholder="Chọn lớp" value={grade} onChange={setGrade}
          options={Array.from({ length: program.to - program.from + 1 }, (_, index) => ({
            value: program.from + index, label: "Lớp " + (program.from + index),
          }))} /></label>}
      {showName && <label>Tên hồ sơ <Input name="profileName" autoComplete="off" value={name} maxLength={100} onChange={(event) => setName(event.target.value)} /></label>}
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
  const [motionPaused, setMotionPaused] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const levelsHeading = useRef<HTMLHeadingElement>(null);
  const returningToLevels = useRef(false);
  const landing = useRef<HTMLDivElement>(null);
  useVividLanding(landing, mode === "choose" && !motionPaused);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (mode !== "choose") return;
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [mode]);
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

  const program = profile && tracks[profile.track];
  // `id="study-home"` sits on the root (not the sticky header) so "back to top" links always scroll to the top.
  return <ConfigProvider locale={viVN} theme={paperTheme}><div ref={landing} id="study-home"
    className={"welcome study-landing vivid " + (mode === "choose" ? "is-public" : "is-auth")}
    data-motion-paused={motionPaused || undefined}>
    <a className="skip-link" href="#public-content">Đến nội dung chính</a>
    <header className={"welcome-header" + (mode === "choose" ? " public-header" : "")} data-scrolled={(mode === "choose" && scrolled) || undefined}>
      {mode === "choose" ? <a className="public-wordmark" href="#study-home" aria-label="StudyVerse, đầu trang"><Mark /></a> : <Mark />}
      {mode === "choose" && <PublicNavigation />}
      {mode !== "login" && <Button shape="round" disabled={working} onClick={() => changeMode("login")}>Đăng nhập</Button>}
    </header>
    <main className="welcome-layout" data-mode={mode} id="public-content" tabIndex={-1}>
      {mode === "choose" ? <PublicHero paused={motionPaused} onToggleMotion={() => setMotionPaused((paused) => !paused)} /> : <section className="landing-hero">
        <div className="landing-art" aria-hidden="true"><i /><i /><i /></div>
        <div className="landing-copy">
          <p className="landing-side-title">{mode === "login" ? "Trở lại nhịp học." : "Bắt đầu tuần học mới."}</p>
          <p>{mode === "register" && program
            ? "Tài khoản mới đi kèm hồ sơ " + program.label + ", sẵn sàng để thêm lịch học và nhiệm vụ."
            : "Gom lịch học, hạn nộp và tiến độ từng môn để biết hôm nay nên bắt đầu từ đâu."}</p>
        </div>
      </section>}
      {mode === "choose" && <PublicProduct motionPaused={motionPaused} />}
      <section className="welcome-panel" id="study-levels" aria-labelledby={mode === "choose" ? "study-levels-title" : undefined} tabIndex={mode === "choose" ? -1 : undefined}>
        {mode === "choose" ? <>
          <h2 id="study-levels-title" ref={levelsHeading} tabIndex={-1}>Bạn đang học cấp nào?</h2>
          <p className="welcome-lead">Chọn cấp độ để StudyVerse đưa những việc quan trọng nhất lên đầu.</p>
          <LevelPicker onFinish={(value) => { setProfile(value); changeMode("register"); }} />
          <p className="welcome-note">Bạn có thể thêm chương trình khác sau khi đăng ký.</p>
        </> : <>
          <Button type="text" icon={<ArrowLeft size={16} aria-hidden="true" />} disabled={working} onClick={() => changeMode("choose")}>Quay lại chọn cấp độ</Button>
          <h1 ref={heading} tabIndex={-1}>{mode === "login" ? "Chào mừng trở lại" : "Tạo tài khoản"}</h1>
          {mode === "login" && <p className="welcome-lead">Đăng nhập để xem việc hôm nay và lịch sắp tới.</p>}
          {mode === "register" && profile && program && <div className={"chosen-program level-" + program.level}>
            <span className="level-art"><StudyGlyph name={levelIcons[program.level]} size={22} /></span>
            <strong>{program.label}</strong>{profile.grade && <span>Lớp {profile.grade}</span>}
          </div>}
          {error && <Alert type="error" title={error} showIcon />}
          <Form layout="vertical" size="large" key={mode} noValidate scrollToFirstError={{ focus: true }} onFinish={async (values) => {
            setWorking(true);
            setError("");
            try {
              signedIn(await api<Session>("auth/" + mode, "POST", mode === "register" ? { ...values, profile } : values));
            } catch (err) { setError(messageOf(err)); }
            finally { setWorking(false); }
          }}>
            {mode === "register" && <>
              <Form.Item name="name" label="Tên hiển thị" rules={[{ required: true, whitespace: true, message: "Nhập tên hiển thị." }]}>
                <Input name="name" autoComplete="name" maxLength={100} />
              </Form.Item>
              <Form.Item name="handle" label="Tên tài khoản" rules={[
                { required: true, message: "Nhập tên tài khoản." },
                { pattern: /^[a-z0-9_]{3,32}$/i, transform: (value) => value?.trim(), message: "Dùng 3–32 chữ không dấu, chữ số hoặc dấu gạch dưới." },
              ]}>
                <Input name="handle" autoComplete="username" spellCheck={false} placeholder="vi_du_study" />
              </Form.Item>
            </>}
            <Form.Item name="email" label="Email" rules={[
              { required: true, message: "Nhập email." },
              { type: "email", transform: (value) => value?.trim(), message: "Nhập địa chỉ email hợp lệ." },
            ]}>
              <Input name="email" type="email" spellCheck={false} autoComplete={mode === "login" ? "username" : "email"} />
            </Form.Item>
            <Form.Item name="password" label="Mật khẩu" rules={[
              { required: true, message: "Nhập mật khẩu." },
              { min: 8, message: "Mật khẩu cần ít nhất 8 ký tự." },
            ]}>
              <Input.Password name="password" autoComplete={mode === "login" ? "current-password" : "new-password"} />
            </Form.Item>
            {mode === "register" && <>
              <Form.Item name="adult" valuePropName="checked" rules={profile?.track === "PRIMARY" ? [{
                validator: (_, value) => value === true ? Promise.resolve() : Promise.reject(new Error("Phụ huynh cần xác nhận để tạo hồ sơ tiểu học.")),
              }] : undefined}><Checkbox>{profile?.track === "PRIMARY" ? "Tôi đủ 18 tuổi và đang tạo hồ sơ cho con." : "Tôi đủ 18 tuổi."}</Checkbox></Form.Item>
              <details className="invite-field"><summary>Tôi có mã mời</summary>
                <Form.Item name="inviteCode" label="Mã mời"><Input name="inviteCode" autoComplete="off" spellCheck={false} /></Form.Item></details>
            </>}
            <Button type="primary" size="large" htmlType="submit" loading={working} block>
              {mode === "login" ? "Đăng nhập" : "Tạo tài khoản và bắt đầu"}
            </Button>
          </Form>
        </>}
      </section>
    </main>
    {mode === "choose" && <PublicFooter />}
  </div></ConfigProvider>;
}
