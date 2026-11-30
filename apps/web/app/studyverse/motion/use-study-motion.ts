"use client";

import type { RefObject } from "react";
import { gsap, useGSAP } from "./gsap";

export function useStudyIntro(
  scope: RefObject<HTMLElement | null>,
  { page }: { page: "landing" | "calendar" },
) {
  useGSAP(() => {
    const root = scope.current;
    if (!root) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", (context) => {
      const isLanding = page === "landing";
      const intro = gsap.utils.toArray<HTMLElement>("[data-study-enter]", root).slice(0, 5);
      if (intro.length) {
        gsap.timeline().from(intro, {
          y: isLanding ? 18 : 8,
          opacity: isLanding ? 0.72 : 0.86,
          duration: isLanding ? 0.54 : 0.3,
          stagger: isLanding ? 0.065 : 0.035,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });
      }

      const sections = isLanding ? root.querySelectorAll<HTMLElement>("[data-study-reveal]") : [];
      if (!sections.length || typeof IntersectionObserver === "undefined") return;

      const observer = new IntersectionObserver((entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          observer.unobserve(target);
          context.add(() => gsap.from(target, {
            y: 14,
            opacity: 0.82,
            duration: 0.42,
            ease: "power2.out",
            clearProps: "transform,opacity",
          }));
        }
      }, { threshold: 0.08 });

      for (const section of sections) observer.observe(section);
      return () => observer.disconnect();
    });

    return () => media.revert();
  }, { scope, dependencies: [page], revertOnUpdate: true });
}
