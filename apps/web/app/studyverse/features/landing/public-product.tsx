"use client";

import type { CSSProperties } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { BrandGlyph } from "../../components/study-icon";

/* Trang giới thiệu StudyVerse — "Sắc môn": nền sáng, mỗi môn học một màu, hành tinh màu là họa tiết riêng.
   Nhịp: mở đầu sáng (ảnh Tổng quan phóng to theo cuộn) → một tuần học (cuộn ngang qua bốn nền màu)
   → vũ trụ học tập (khối xanh lục, hành tinh quay quanh ảnh) → chọn cấp học → chân trang.
   Mọi ảnh dùng chung một khung 16:10 và luôn hiện trọn; chữ nằm ở cột riêng, không đè lên ảnh. */

type MotionControl = { paused: boolean; onToggleMotion: () => void };
type Tone = "pink" | "blue" | "green" | "orange" | "yellow";

const links = [
  { href: "#mot-tuan-hoc", label: "Một tuần học" },
  { href: "#vu-tru-hoc-tap", label: "Vũ trụ học tập" },
  { href: "#study-levels", label: "Cấp học" },
];

export function PublicNavigation({ footer = false }: { footer?: boolean }) {
  return <nav className="lp-nav" aria-label={footer ? "Liên kết cuối trang" : "Điều hướng trang chủ"}>
    {links.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}
  </nav>;
}

/** Hành tinh trang trí: vỏ ngoài nhận chuyển động theo cuộn, quả cầu bên trong nhận hiệu ứng xuất hiện. */
function Planet({ tone, className, ring = false, style, angle }: { tone: Tone; className?: string; ring?: boolean; style?: CSSProperties; angle?: number }) {
  return <span className={"lp-planet-wrap " + (className ?? "")} style={style} data-planet data-angle={angle}>
    <i className="lp-planet" data-c={tone} data-ring={ring || undefined} />
  </span>;
}

export function PublicHero({ paused, onToggleMotion }: MotionControl) {
  return <section className="lp-hero" aria-labelledby="landing-title" data-hero>
    <div className="lp-hero-stage">
      <div className="lp-hero-sky" aria-hidden="true">
        <svg className="lp-hero-ring" viewBox="0 0 200 100" preserveAspectRatio="none" focusable="false" data-hero-ring>
          <ellipse cx="100" cy="50" rx="99.5" ry="49.5" />
        </svg>
        <Planet tone="pink" className="lp-p1" />
        <Planet tone="blue" className="lp-p2" ring />
        <Planet tone="orange" className="lp-p3" />
        <Planet tone="green" className="lp-p4" />
      </div>
      <div className="lp-hero-copy" data-hero-copy>
        <div>
          <p className="lp-kicker" data-hero-fade><span className="lp-live" aria-hidden="true" />Từ tiểu học đến đại học</p>
          <h1 id="landing-title" data-hero-title>Cả tuần học,<br />gọn trong một trang.</h1>
        </div>
        <div className="lp-hero-side" data-hero-fade>
          <p>Lịch học, hạn nộp và tiến độ từng môn ở cùng một chỗ. Mỗi sáng mở ra là biết nên bắt đầu từ đâu.</p>
          <div className="lp-actions">
            <a className="lp-cta" href="#study-levels">Bắt đầu miễn phí <ArrowDown size={17} aria-hidden="true" /></a>
            <button className="lp-motion" type="button" aria-pressed={paused} onClick={onToggleMotion}>{paused ? "Bật chuyển động" : "Tắt chuyển động"}</button>
          </div>
        </div>
      </div>
      {/* Khung đo phần chiều cao còn lại dưới tiêu đề; ảnh co theo khung này nên luôn hiện trọn. */}
      <div className="lp-hero-media">
        <figure className="lp-shot lp-hero-shot" data-hero-shot>
          <img src="/product/tong-quan.webp" alt="Trang Tổng quan của StudyVerse: quỹ đạo hôm nay, buổi học kế tiếp và việc sắp đến hạn" width={1600} height={1000} fetchPriority="high" />
        </figure>
      </div>
      <figure className="lp-phone lp-hero-phone">
        <img src="/product/tong-quan-mobile.webp" alt="Trang Tổng quan của StudyVerse trên điện thoại" width={780} height={1688} />
      </figure>
    </div>
  </section>;
}

const week = [
  { tone: "sky", label: "Lịch học", title: "Cả tuần trên một lịch.", copy: "Mọi buổi học nằm chung một lịch, màu theo môn. Hai buổi trùng giờ được báo ngay, đổi riêng một buổi không ảnh hưởng cả chuỗi.", image: "/product/lich-tuan.webp", alt: "Lịch học theo tuần của StudyVerse với các buổi học màu theo môn" },
  { tone: "peach", label: "Nhiệm vụ", title: "Việc gấp lên trước.", copy: "Nhiệm vụ xếp theo hạn nộp và mức ưu tiên P1–P4. Chụp ảnh thông báo bài tập, StudyVerse tạo việc giúp bạn.", image: "/product/nhiem-vu.webp", alt: "Danh sách nhiệm vụ của StudyVerse với nhãn ưu tiên và hạn nộp" },
  { tone: "pink", label: "Tập trung", title: "Ngồi xuống, tập trung.", copy: "Phiên 25 phút rồi nghỉ 5 phút. Thời gian tập trung được ghi lại để bạn thấy tiến độ cả tuần.", image: "/product/tap-trung.webp", alt: "Màn Tập trung của StudyVerse với đồng hồ 25 phút" },
  { tone: "mint", label: "Điện thoại", title: "Gọn trong một bàn tay.", copy: "Mở StudyVerse trên điện thoại: lịch tuần và việc hôm nay vẫn rõ ràng như trên máy tính.", phones: [
    { image: "/product/tong-quan-mobile.webp", alt: "Tổng quan của StudyVerse trên điện thoại" },
    { image: "/product/lich-tuan-mobile.webp", alt: "Lịch học của StudyVerse trên điện thoại" },
  ] },
] as const;

function WeekSection() {
  return <section className="lp-week" id="mot-tuan-hoc" aria-labelledby="week-title" data-week data-step={0} style={{ "--n": week.length } as CSSProperties}>
    <div className="lp-week-stage">
      <header className="lp-week-head">
        <div>
          <p className="lp-kicker">Một tuần học</p>
          <h2 id="week-title" data-split>Lịch, việc, giờ học —<br />đâu vào đấy.</h2>
        </div>
        <ol className="lp-week-steps" aria-hidden="true">
          {week.map((item, index) => <li key={item.label}><span className="mono">0{index + 1}</span>{item.label}</li>)}
        </ol>
      </header>
      <div className="lp-week-track" data-week-track>
        {week.map((item, index) => <article key={item.label} className="lp-panel" data-tone={item.tone} aria-labelledby={"week-" + index}>
          <div className="lp-panel-copy" data-panel-copy>
            <p className="lp-panel-no mono">0{index + 1} · {item.label}</p>
            <h3 id={"week-" + index}>{item.title}</h3>
            <p>{item.copy}</p>
          </div>
          <div className="lp-panel-media" data-panel-media>
            {"phones" in item
              ? <div className="lp-phones">{item.phones.map((phone) => <figure key={phone.image} className="lp-phone"><img src={phone.image} alt={phone.alt} width={780} height={1688} decoding="async" /></figure>)}</div>
              : <figure className="lp-shot"><img src={item.image} alt={item.alt} width={1600} height={1000} decoding="async" /></figure>}
          </div>
        </article>)}
      </div>
    </div>
  </section>;
}

/* Góc xuất phát (độ) của từng hành tinh trên quỹ đạo quanh ảnh Vũ trụ học tập. */
const orbit: { tone: Tone; angle: number; size: number; ring?: boolean }[] = [
  { tone: "pink", angle: 200, size: 96 },
  { tone: "yellow", angle: 252, size: 44 },
  { tone: "blue", angle: 318, size: 74, ring: true },
  { tone: "orange", angle: 20, size: 58 },
  { tone: "green", angle: 128, size: 66 },
  { tone: "yellow", angle: 92, size: 30 },
];

function GalaxySection() {
  return <section className="lp-galaxy" id="vu-tru-hoc-tap" aria-labelledby="galaxy-title">
    <header className="lp-galaxy-head">
      <div>
        <p className="lp-kicker">Vũ trụ học tập</p>
        <h2 id="galaxy-title" data-split>Mỗi môn học là<br />một hành tinh.</h2>
      </div>
      <p data-reveal>Tiến độ từng môn hiện thành vòng sáng quanh hành tinh của nó. Xoay, phóng to, chạm vào một hành tinh để xem việc còn lại của môn ấy.</p>
    </header>
    <div className="lp-galaxy-scene" data-galaxy>
      <div className="lp-galaxy-stage">
        <div className="lp-orbit" aria-hidden="true">
          <svg viewBox="0 0 200 100" preserveAspectRatio="none" focusable="false"><ellipse cx="100" cy="50" rx="99.5" ry="49.5" /></svg>
          {orbit.map((planet, index) => <Planet key={index} tone={planet.tone} ring={planet.ring} angle={planet.angle}
            style={{ "--a": planet.angle + "deg", "--d": planet.size + "px" } as CSSProperties} />)}
        </div>
        <figure className="lp-shot lp-galaxy-shot" data-galaxy-shot>
          <img src="/product/vu-tru.webp" alt="Vũ trụ học tập trong StudyVerse: các hành tinh môn học với vòng tiến độ" width={1600} height={1000} decoding="async" />
        </figure>
      </div>
    </div>
    <ul className="lp-facts">
      <li data-reveal><strong className="mono">4</strong><span>cấp học, từ tiểu học đến đại học và học nghề</span></li>
      <li data-reveal><strong className="mono">P1–P4</strong><span>mức ưu tiên cho mọi nhiệm vụ</span></li>
      <li data-reveal><strong className="mono">25:00</strong><span>một phiên tập trung, rồi nghỉ 5 phút</span></li>
    </ul>
  </section>;
}

export function PublicProduct({ motionPaused }: { motionPaused: boolean }) {
  return <div className="lp-product" data-motion-paused={motionPaused || undefined}>
    <WeekSection />
    <GalaxySection />
  </div>;
}

export function PublicFooter() {
  return <footer className="lp-footer">
    <div className="lp-footer-bar">
      <a href="#study-home" className="lp-footer-brand"><span className="brand-mark"><BrandGlyph /></span><strong translate="no">StudyVerse</strong></a>
      <PublicNavigation footer />
      <a href="#study-home" className="lp-top">Về đầu trang <ArrowUp size={15} aria-hidden="true" /></a>
    </div>
    <p className="lp-footer-word" aria-hidden="true">StudyVerse</p>
  </footer>;
}
