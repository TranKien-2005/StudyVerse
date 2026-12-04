"use client";

import type { RefObject } from "react";
import Lenis from "lenis";
import { allowMotion, gsap, ScrollTrigger, SplitText, useGSAP } from "./gsap";

const wide = "(min-width: 961px)";

/**
 * Chuyển động của trang giới thiệu "Sắc môn". Chỉ chạy khi người dùng cho phép chuyển động và chưa bấm tắt.
 * Trên màn rộng, đặt `data-motion="wide"` để CSS bật cảnh dính; gỡ thuộc tính khi revert để trang về bố cục tĩnh.
 */
export function useVividLanding(root: RefObject<HTMLElement | null>, enabled: boolean) {
  useGSAP(() => {
    const page = root.current;
    if (!page || !enabled) return;
    const media = gsap.matchMedia();
    media.add({ motion: allowMotion, wide }, (context) => {
      const { motion, wide: isWide } = context.conditions as { motion: boolean; wide: boolean };
      if (!motion) return;
      const q = gsap.utils.selector(page);
      page.dataset.motion = isWide ? "wide" : "on";

      // Cuộn mượt với chuột và trackpad; cảm ứng giữ cuộn gốc.
      let lenis: Lenis | null = null;
      let tick: ((time: number) => void) | null = null;
      if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
        lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true, anchors: true });
        lenis.on("scroll", ScrollTrigger.update);
        tick = (time) => lenis?.raf(time * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);
      }

      // Mở đầu: tiêu đề trồi theo dòng, hành tinh nở ra, vành quỹ đạo hiện dần.
      const title = q("[data-hero-title]")[0];
      if (title) {
        const split = SplitText.create(title, { type: "lines", mask: "lines", linesClass: "ln" });
        gsap.from(split.lines, { yPercent: 112, duration: 1.4, ease: "expo.out", stagger: 0.1, delay: 0.2 });
      }
      gsap.from(q("[data-hero-fade]"), { y: 18, autoAlpha: 0, duration: 1.1, ease: "expo.out", stagger: 0.1, delay: 0.5 });
      // Xuất hiện dùng thuộc tính khác (yPercent, phần tử con) với phần theo cuộn (y, scale) để hai bên không giành nhau.
      gsap.from(q("[data-hero-shot], .lp-hero-phone"), { yPercent: 12, autoAlpha: 0, duration: 1.5, ease: "expo.out", delay: 0.45 });
      gsap.from(q(".lp-hero .lp-planet"), { scale: 0.3, autoAlpha: 0, duration: 1.4, ease: "back.out(1.4)", stagger: 0.12, delay: 0.6 });
      gsap.from(q("[data-hero-ring] ellipse"), { autoAlpha: 0, duration: 1.8, ease: "power2.out", delay: 0.4 });

      if (isWide) {
        // Cuộn khỏi mở đầu: chữ lui lên, ảnh Tổng quan phóng to vào giữa màn, hành tinh bay dạt ra hai bên.
        const hero = q("[data-hero]")[0];
        const shot = q("[data-hero-shot]")[0] as HTMLElement | undefined;
        if (hero && shot) {
          const header = 80;
          const stage = shot.closest(".lp-hero-stage");
          // Vị trí theo bố cục (offsetTop bỏ qua transform) nên đo lại khi đổi cỡ màn không bị lệch bởi tiến độ cuộn.
          const top = () => {
            let y = 0;
            for (let node: HTMLElement | null = shot; node && node !== stage; node = node.offsetParent as HTMLElement | null) y += node.offsetTop;
            return y;
          };
          const scale = () => Math.min(1240, innerWidth * 0.88, (innerHeight - header - 32) * 1.6) / shot.offsetWidth;
          const shift = () => header + (innerHeight - header) / 2 - (top() + shot.offsetHeight / 2);
          const timeline = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: { trigger: hero, start: "top top", end: "bottom bottom", scrub: 0.9, invalidateOnRefresh: true },
          });
          timeline
            .to(q("[data-hero-copy]"), { y: -110, autoAlpha: 0, duration: 0.32 }, 0)
            .to(shot, { scale, y: shift, duration: 0.8, ease: "power1.inOut" }, 0)
            .to(q("[data-hero-ring]"), { scale: 1.5, autoAlpha: 0, duration: 0.7 }, 0)
            .to(q(".lp-p1"), { xPercent: -140, yPercent: -60, duration: 0.8 }, 0)
            .to(q(".lp-p2"), { xPercent: 150, yPercent: -90, duration: 0.8 }, 0)
            .to(q(".lp-p3"), { xPercent: 260, yPercent: 60, duration: 0.8 }, 0)
            .to(q(".lp-p4"), { xPercent: -260, yPercent: 80, duration: 0.8 }, 0)
            .to({}, { duration: 0.2 });
        }

        // Một tuần học: cuộn dọc đẩy dải bốn nền màu sang ngang, dừng một nhịp ở mỗi màn.
        const week = q("[data-week]")[0] as HTMLElement | undefined;
        const track = q("[data-week-track]")[0] as HTMLElement | undefined;
        if (week && track) {
          const panels = gsap.utils.toArray<HTMLElement>(track.children);
          const timeline = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              trigger: week, start: "top top", end: "bottom bottom", scrub: 0.9, invalidateOnRefresh: true,
              onUpdate: (self) => {
                const step = String(Math.min(panels.length - 1, Math.floor(self.progress * panels.length)));
                if (week.dataset.step !== step) week.dataset.step = step;
              },
            },
          });
          // Mỗi màn đứng yên một nhịp (0.7) trước khi trượt sang màn sau, để màn nào cũng dừng thẳng hàng.
          timeline.to({}, { duration: 0.4 });
          panels.forEach((panel, index) => {
            if (!index) return;
            const at = timeline.duration();
            timeline
              .to(track, { x: () => -index * innerWidth, duration: 1, ease: "power2.inOut" }, at)
              .fromTo(panel.querySelector("[data-panel-copy]"), { x: 160 }, { x: 0, duration: 1, ease: "power2.out" }, at)
              .fromTo(panel.querySelector("[data-panel-media]"), { x: 320 }, { x: 0, duration: 1, ease: "power2.out" }, at)
              .to({}, { duration: 0.7 });
          });
        }

        // Vũ trụ học tập: ảnh phóng dần vào chỗ, các hành tinh trôi theo quỹ đạo quanh ảnh.
        const scene = q("[data-galaxy]")[0];
        if (scene) {
          const timeline = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: scene, start: "top 70%", end: "bottom bottom", scrub: 0.9 } });
          timeline.fromTo(q("[data-galaxy-shot]"), { scale: 0.84, y: 60 }, { scale: 1, y: 0, duration: 0.55, ease: "power2.out" }, 0);
          for (const planet of q(".lp-orbit [data-planet]") as HTMLElement[]) {
            const from = Number(planet.dataset.angle);
            if (!Number.isFinite(from)) continue;
            timeline.fromTo(planet, { "--a": from - 40 + "deg" }, { "--a": from + 50 + "deg", duration: 1 }, 0);
          }
        }
      } else {
        gsap.from(q("[data-galaxy-shot]"), { y: 60, autoAlpha: 0, duration: 1.2, ease: "expo.out", scrollTrigger: { trigger: q("[data-galaxy]")[0], start: "top 80%", once: true } });
      }

      // Tiêu đề section trồi theo dòng, khối chữ và ảnh hiện dần khi cuộn tới.
      for (const element of q("[data-split]")) {
        SplitText.create(element, {
          type: "lines", mask: "lines", linesClass: "ln", autoSplit: true,
          onSplit: (self) => gsap.from(self.lines, { yPercent: 110, duration: 1.2, ease: "expo.out", stagger: 0.08, scrollTrigger: { trigger: element, start: "top 88%", once: true } }),
        });
      }
      const reveals = q("[data-reveal], .level-card");
      if (reveals.length) {
        ScrollTrigger.batch(reveals, { start: "top 90%", once: true, onEnter: (batch) => gsap.from(batch, { y: 28, autoAlpha: 0, duration: 1, ease: "expo.out", stagger: 0.08 }) });
      }
      if (!isWide) {
        ScrollTrigger.batch(q(".lp-panel-media"), { start: "top 88%", once: true, onEnter: (batch) => gsap.from(batch, { y: 48, autoAlpha: 0, duration: 1.2, ease: "expo.out" }) });
      }

      // Chữ StudyVerse cỡ lớn ở chân trang trượt lên khi cuộn tới.
      gsap.fromTo(q(".lp-footer-word"), { yPercent: 45 }, { yPercent: 0, ease: "none", scrollTrigger: { trigger: q(".lp-footer")[0], start: "top bottom", end: "bottom bottom", scrub: 0.8 } });

      return () => {
        delete page.dataset.motion;
        if (tick) gsap.ticker.remove(tick);
        lenis?.destroy();
      };
    });
    return () => media.revert();
  }, { scope: root, dependencies: [enabled], revertOnUpdate: true });
}
