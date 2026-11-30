import { useRef, useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, CalendarDays, Check, GraduationCap, LayoutGrid, Sparkles } from "lucide-react";
import { BrandGlyph } from "../../components/study-icon";
import { StudyGlyph } from "../../components/study-glyphs";
import type { GlyphName } from "../../components/study-glyphs";
import { allowMotion, gsap, motion, useGSAP } from "../../motion/gsap";

const links = [
  { href: "#product-preview", label: "Xem giao diện" },
  { href: "#study-features", label: "Tính năng" },
  { href: "#study-levels", label: "Cấp học" },
];

const sampleDays = [
  { label: "T2", date: 24 },
  { label: "T3", date: 25 },
  { label: "T4", date: 26 },
  { label: "T5", date: 27 },
  { label: "T6", date: 28 },
];

const sampleSessions = [
  { title: "Toán", time: "08:00", slot: "math" },
  { title: "Vật lý", time: "10:00", slot: "physics" },
  { title: "Tiếng Anh", time: "08:00", slot: "english" },
  { title: "Thực hành", time: "14:00", slot: "practice" },
];

/** Decorative stars in the hero stage, in SVG viewBox units (600×480). */
const stars = [
  [64, 58, 1.6], [148, 402, 1.2], [212, 92, 1], [288, 36, 1.4], [356, 428, 1.1], [432, 74, 1.7],
  [508, 150, 1.1], [552, 318, 1.5], [96, 236, 1], [470, 392, 1.2], [34, 352, 1.4], [574, 44, 1],
] as const;

const subjects = ["Toán", "Ngữ văn", "Tiếng Anh", "Vật lý", "Hóa học", "Sinh học", "Lịch sử",
  "Địa lý", "Tin học", "Công nghệ", "Học phần", "Đồ án", "Ca thực hành"];

export function PublicNavigation({ footer = false }: { footer?: boolean }) {
  return (
    <nav className="public-navigation" aria-label={footer ? "Liên kết cuối trang" : "Điều hướng trang chủ"}>
      {links.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}
    </nav>
  );
}

function HeroOrbits() {
  return (
    <svg className="public-hero-orbits" viewBox="0 0 600 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="sv-planet-glow">
          <stop offset="0" stopColor="#9ce9ce" stopOpacity=".55" />
          <stop offset="1" stopColor="#9ce9ce" stopOpacity="0" />
        </radialGradient>
      </defs>
      {stars.map(([cx, cy, r]) => <circle data-star key={cx + "-" + cy} cx={cx} cy={cy} r={r} />)}
      <g transform="rotate(-14 300 240)">
        <path data-orbit-path d="M20 240a280 110 0 1 0 560 0a280 110 0 1 0-560 0" />
        <g data-orbit-planet="0">
          <circle r="22" fill="url(#sv-planet-glow)" />
          <circle className="public-planet public-planet-mint" r="8" />
        </g>
      </g>
      <g transform="rotate(22 300 240)">
        <path data-orbit-path d="M70 240a230 168 0 1 0 460 0a230 168 0 1 0-460 0" />
        <g data-orbit-planet="1"><circle className="public-planet public-planet-peach" r="6" /></g>
      </g>
      <g transform="rotate(-36 300 240)">
        <path data-orbit-path d="M150 240a150 62 0 1 0 300 0a150 62 0 1 0-300 0" />
        <g data-orbit-planet="2"><circle className="public-planet public-planet-sky" r="4.5" /></g>
      </g>
    </svg>
  );
}

function PublicHeroPreview() {
  return (
    <figure className="public-hero-preview" data-hero-stage>
      <HeroOrbits />
      <Sparkles className="public-orbit-spark" size={30} strokeWidth={1.4} aria-hidden="true" data-hero-spark />

      <div className="public-hero-layer public-hero-layer-main" data-depth="0.35" aria-hidden="true">
        <div className="public-schedule-window" data-hero-card data-float="6">
          <div className="public-schedule-header">
            <span className="public-schedule-icon"><CalendarDays size={21} strokeWidth={1.75} /></span>
            <span><strong>Lịch học</strong><small>24–28 tháng 8</small></span>
            <span className="public-schedule-live"><i />Tuần này</span>
          </div>
          <div className="public-schedule-days">
            {sampleDays.map(({ label, date }) => (
              <div className={date === 26 ? "public-schedule-current" : undefined} key={date}>
                <span>{label}</span><strong>{date}</strong>
              </div>
            ))}
          </div>
          <div className="public-schedule-grid">
            {sampleSessions.map(({ title, time, slot }) => (
              <div className="public-schedule-session" data-slot={slot} data-session key={slot}>
                <span>{time}</span><strong>{title}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="public-hero-layer public-hero-layer-focus" data-depth="0.8" aria-hidden="true">
        <div className="public-focus-chip" data-hero-card data-float="9">
          <svg viewBox="0 0 40 40" width="40" height="40">
            <circle cx="20" cy="20" r="16" className="public-focus-track" />
            <circle cx="20" cy="20" r="16" className="public-focus-ring" data-focus-ring transform="rotate(-90 20 20)" />
          </svg>
          <div><strong>25:00</strong><small>Phiên tập trung</small></div>
        </div>
      </div>

      <div className="public-hero-layer public-hero-layer-reminder" data-depth="1.1" aria-hidden="true">
        <div className="public-schedule-reminder" data-hero-card data-float="7">
          <span>
            <svg viewBox="0 0 24 24" width="17" height="17"><path data-hero-check d="m5.5 12.5 4.2 4.2 8.8-9.2" /></svg>
          </span>
          <div><strong>Đã nộp bài Toán</strong><small>Danh sách nhiệm vụ</small></div>
        </div>
      </div>

      <figcaption>Lịch học và nhiệm vụ minh họa</figcaption>
    </figure>
  );
}

export function PublicHero() {
  return (
    <section className="product-hero" aria-labelledby="landing-title">
      <div className="landing-copy">
        <p className="public-eyebrow" data-hero-fade>
          <StudyGlyph name="spark" size={22} />Không gian học tập cho học sinh, sinh viên
        </p>
        <h1 id="landing-title" data-hero-title>
          Làm chủ <span className="public-highlight">tuần học
            <svg className="public-underline" viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path data-hero-underline d="M4 16C58 7 118 5 172 9c42 3 82 7 124 2" />
            </svg>
          </span><br />của bạn.
        </h1>
        <p data-hero-fade>Gom lịch học, hạn nộp và tiến độ từng môn vào một nơi để biết hôm nay nên bắt đầu từ đâu.</p>
        <div className="landing-actions" data-hero-fade>
          <a className="landing-cta" href="#study-levels" data-magnetic>Chọn cấp học <ArrowDown size={18} aria-hidden="true" /></a>
          <a className="landing-cta landing-cta-secondary" href="#product-preview" data-magnetic>Xem giao diện</a>
        </div>
        <ul className="public-hero-facts" data-hero-fade>
          <li><GraduationCap size={17} aria-hidden="true" />Tiểu học đến đại học</li>
          <li><Check size={17} aria-hidden="true" />Lịch, nhiệm vụ và tập trung</li>
        </ul>
      </div>
      <PublicHeroPreview />
    </section>
  );
}

function SubjectMarquee() {
  // The row is rendered twice so the track can loop seamlessly at -50%.
  const row = (copy: string) => subjects.map((subject) => <li key={copy + subject}><span>{subject}</span>
    <svg viewBox="0 0 16 16" width="14" height="14" focusable="false"><path d="M8 0 9.8 6.2 16 8l-6.2 1.8L8 16l-1.8-6.2L0 8l6.2-1.8L8 0Z" /></svg></li>);
  return (
    <div className="public-marquee" data-marquee aria-hidden="true">
      <ul data-marquee-track>{row("a-")}{row("b-")}</ul>
    </div>
  );
}

const previews = [
  {
    title: "Tổng quan",
    icon: LayoutGrid,
    image: "/product/tong-quan.webp",
    mobile: "/product/tong-quan-mobile.webp",
    description: "Nắm việc cần làm, buổi học kế tiếp và tiến độ từng môn ngay khi mở StudyVerse.",
    alt: "Tổng quan StudyVerse với danh sách nhiệm vụ, lịch sắp tới và tiến độ môn học.",
  },
  {
    title: "Lịch học",
    icon: CalendarDays,
    image: "/product/lich-tuan.webp",
    mobile: "/product/lich-tuan-mobile.webp",
    description: "Xem lịch từ nhiều hồ sơ cùng lúc và nhận ra ngay các buổi học trùng giờ.",
    alt: "Lịch học của StudyVerse với các buổi từ nhiều hồ sơ và nhãn cảnh báo trùng giờ.",
  },
];

const features: { title: string; description: string; glyph: GlyphName; tone: string }[] = [
  { title: "Việc cần làm", description: "Sắp xếp theo hạn nộp và bốn mức ưu tiên.", glyph: "tasks", tone: "violet" },
  { title: "Lịch học", description: "Gộp lịch nhiều hồ sơ và phát hiện trùng giờ.", glyph: "calendar", tone: "mint" },
  { title: "Tiến độ từng môn", description: "Xem tiến độ và hạn nộp trong Study Galaxy.", glyph: "orbit", tone: "blue" },
  { title: "Phiên tập trung", description: "Đặt Pomodoro và xem lại thời gian đã học.", glyph: "timer", tone: "peach" },
];

const steps: { title: string; description: string; glyph: GlyphName }[] = [
  { title: "Gom lịch học", description: "Nhập lịch của từng hồ sơ. StudyVerse gộp lại và báo khi hai buổi trùng giờ.", glyph: "calendar" },
  { title: "Chọn việc quan trọng", description: "Nhiệm vụ xếp theo hạn nộp và mức ưu tiên P1–P4, việc gấp luôn nằm trên cùng.", glyph: "target" },
  { title: "Học và nhìn tiến độ", description: "Bật phiên tập trung, ôn bằng flashcards rồi xem từng môn tiến lên trong Study Galaxy.", glyph: "orbit" },
];

export function PublicProduct() {
  const frameRef = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState(0);
  const preview = previews[selected];
  const firstRender = useRef(true);

  useGSAP(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    gsap.matchMedia().add(allowMotion, () => {
      gsap.fromTo("picture", { autoAlpha: 0, y: 18, scale: 0.985 },
        { autoAlpha: 1, y: 0, scale: 1, duration: motion.base, ease: motion.ease, clearProps: "all" });
      gsap.fromTo(".public-preview-note", { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: motion.quick * 2, ease: motion.ease });
    });
  }, { scope: frameRef, dependencies: [selected], revertOnUpdate: true });

  return (
    <div className="public-product">
      <SubjectMarquee />
      <section className="public-preview" id="product-preview" aria-labelledby="product-preview-title" tabIndex={-1} ref={frameRef}>
        <div className="public-preview-description" data-reveal>
          <header className="public-section-heading">
            <p className="public-kicker">Giao diện</p>
            <h2 id="product-preview-title" data-split>Cả tuần học, trong tầm mắt.</h2>
          </header>
          <div className="public-preview-switch" role="group" aria-label="Chọn giao diện xem trước">
            {previews.map(({ title, icon: Glyph }, index) => (
              <button key={title} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}>
                <Glyph size={17} aria-hidden="true" />{title}
              </button>
            ))}
          </div>
          <p className="public-preview-note" aria-live="polite">{preview.description}</p>
        </div>
        <figure className="public-preview-frame" data-reveal-clip>
          <picture key={preview.image}>
            <source media="(max-width: 650px)" srcSet={preview.mobile} width={390} height={700} />
            <Image src={preview.image} alt={preview.alt} width={1320} height={780} unoptimized />
          </picture>
          <figcaption>Ảnh giao diện với dữ liệu mẫu</figcaption>
        </figure>
      </section>

      <section className="public-features" id="study-features" aria-labelledby="study-features-title" tabIndex={-1}>
        <header className="public-section-heading">
          <p className="public-kicker">Tính năng</p>
          <h2 id="study-features-title" data-split>Học theo nhịp của bạn.</h2>
        </header>
        <ul>
          {features.map(({ title, description, glyph, tone }) => (
            <li key={title} data-glyph-card data-tone={tone}>
              <span className="public-feature-icon"><StudyGlyph name={glyph} size={44} /></span>
              <div><h3>{title}</h3><p>{description}</p></div>
            </li>
          ))}
        </ul>
      </section>

      <section className="public-flow" aria-labelledby="study-flow-title" data-flow>
        <div className="public-flow-inner">
          <header className="public-section-heading">
            <p className="public-kicker">Cách dùng</p>
            <h2 id="study-flow-title" data-split>Ba bước cho một tuần nhẹ nhàng.</h2>
          </header>
          <div className="public-flow-track">
            <svg className="public-flow-line" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path className="public-flow-line-base" d="M20 20C180 2 320 38 500 20s320-18 480 0" />
              <path data-flow-line d="M20 20C180 2 320 38 500 20s320-18 480 0" />
            </svg>
            <ol>
              {steps.map(({ title, description, glyph }, index) => (
                <li key={title} data-flow-step>
                  <span className="public-flow-badge"><StudyGlyph name={glyph} size={40} /></span>
                  <span className="public-flow-number">0{index + 1}</span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </div>
  );
}

export function PublicFooter() {
  return (
    <footer className="public-footer">
      <p className="public-footer-word" data-footer-word aria-hidden="true">StudyVerse</p>
      <div className="public-footer-bar">
        <a href="#study-home" className="public-footer-brand">
          <span className="brand-mark"><BrandGlyph /></span><strong translate="no">StudyVerse</strong>
        </a>
        <PublicNavigation footer />
        <a href="#study-home" className="public-back-top">
          Về đầu trang <ArrowUp size={16} aria-hidden="true" />
        </a>
      </div>
    </footer>
  );
}
