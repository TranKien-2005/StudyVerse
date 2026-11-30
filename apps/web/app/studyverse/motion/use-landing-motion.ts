"use client";

import type { RefObject } from "react";
import { allowMotion, desktop, gsap, motion, ScrollTrigger, SplitText, useGSAP } from "./gsap";

const finePointer = "(hover: hover) and (pointer: fine)";

/**
 * Draw-in timeline for one `StudyGlyph`, paused so the caller decides when it plays.
 * fromTo with explicit end values: a replay that interrupts another always lands on the full glyph.
 */
export function glyphTimeline(svg: Element) {
  const tl = gsap.timeline({ paused: true, defaults: { ease: motion.ease } });
  tl.fromTo(svg.querySelectorAll("[data-glyph-fill]"), { scale: 0.4, autoAlpha: 0 },
    { scale: 1, autoAlpha: 1, transformOrigin: "50% 50%", duration: 0.5 })
    .fromTo(svg.querySelectorAll("[data-glyph-line]"), { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.7, stagger: 0.06 }, 0.08)
    .fromTo(svg.querySelectorAll("[data-glyph-dot]"), { scale: 0 },
      { scale: 1, transformOrigin: "50% 50%", duration: 0.4, ease: motion.spring, stagger: 0.05 }, "-=0.3");
  return tl;
}

/** Plays a glyph's draw-in after `delay`, unless one is already running for that glyph. */
const running = new WeakMap<Element, gsap.core.Timeline>();
function playGlyph(svg: Element, delay = 0, speed = 1) {
  if (running.get(svg)?.isActive()) return;
  running.get(svg)?.kill();
  const tl = glyphTimeline(svg).timeScale(speed);
  running.set(svg, tl);
  if (delay) gsap.delayedCall(delay, () => { tl.play(); });
  else tl.play();
}

/**
 * Scroll reveals end at "max" so an element the visitor jumped past (anchor links) still
 * counts as entered and is never left hidden.
 */
const reveal = { start: "top 88%", end: "max", once: true } as const;

/**
 * Choreography for the public landing page. Everything is driven by `data-*` hooks in the
 * markup, scoped to `scope`, and only runs when the visitor allows motion. Markup renders in its
 * final state, so the page is complete if this hook never runs.
 */
export function useLandingMotion(scope: RefObject<HTMLElement | null>, active: boolean) {
  useGSAP((_, contextSafe) => {
    const root = scope.current;
    if (!root || !active || !contextSafe) return;
    const q = gsap.utils.selector(root);
    const mm = gsap.matchMedia();

    mm.add({ motionOk: allowMotion, isDesktop: desktop, hasPointer: finePointer }, (context) => {
      const { motionOk, isDesktop, hasPointer } = context.conditions as Record<string, boolean>;
      if (!motionOk) return;
      const cleanups: (() => void)[] = [];

      // Scroll progress bar.
      gsap.fromTo(q("[data-progress]"), { scaleX: 0 }, {
        scaleX: 1, ease: "none", transformOrigin: "0 50%",
        scrollTrigger: { trigger: root, start: "top top", end: "bottom bottom", scrub: 0.3 },
      });

      // Hero intro.
      const title = q("[data-hero-title]")[0];
      if (title) {
        SplitText.create(title, {
          type: "words,lines", mask: "lines", autoSplit: true, ignore: ".public-underline",
          // Returned so SplitText can sync it when autoSplit re-splits on resize or font load.
          onSplit: (self) => gsap.from(self.words, { yPercent: 115, duration: 0.9, stagger: 0.06, delay: 0.1, ease: motion.ease }),
        });
      }
      gsap.timeline({ defaults: { ease: motion.ease } })
        .from(q("[data-hero-fade]"), { y: 22, autoAlpha: 0, duration: motion.base, stagger: motion.stagger }, 0.25)
        .from(q("[data-hero-underline]"), { drawSVG: 0, duration: 0.9, ease: motion.easeInOut }, 0.75)
        .from(q("[data-hero-stage]"), { scale: 0.94, autoAlpha: 0, duration: motion.slow }, 0.1)
        .from(q("[data-orbit-path]"), { drawSVG: 0, duration: 1.6, stagger: 0.18, ease: motion.easeInOut }, 0.35)
        .from(q("[data-hero-card]"), { y: 46, autoAlpha: 0, rotate: -2.5, duration: 0.85, stagger: 0.14 }, 0.45)
        .from(q("[data-session]"), { scale: 0.6, autoAlpha: 0, duration: 0.45, stagger: 0.08, ease: motion.spring }, 0.9)
        .from(q("[data-hero-check]"), { drawSVG: 0, duration: 0.5 }, 1.25)
        .fromTo(q("[data-focus-ring]"), { drawSVG: "0%" }, { drawSVG: "72%", duration: 1.4, ease: motion.easeInOut }, 1.0)
        .from(q("[data-star]"), { scale: 0, transformOrigin: "50% 50%", duration: 0.4, stagger: { each: 0.04, from: "random" } }, 0.6);

      // Ambient loops: planets travel their orbits, stars twinkle, cards drift.
      const orbits = q("[data-orbit-path]") as unknown as SVGPathElement[];
      q("[data-orbit-planet]").forEach((planet, index) => {
        const path = orbits[Number(planet.getAttribute("data-orbit-planet"))];
        if (!path) return;
        const start = index * 0.31;
        gsap.to(planet, {
          motionPath: { path, align: path, alignOrigin: [0.5, 0.5], start, end: start + 1 },
          duration: 18 + index * 7, repeat: -1, ease: "none",
        });
      });
      q("[data-star]").forEach((star) => gsap.to(star, {
        opacity: gsap.utils.random(0.15, 0.5), duration: gsap.utils.random(1.2, 2.8), repeat: -1, yoyo: true,
        ease: "sine.inOut", delay: gsap.utils.random(0, 2),
      }));
      gsap.to(q("[data-hero-spark]"), { rotate: 90, scale: 1.15, duration: 3.2, repeat: -1, yoyo: true, ease: "sine.inOut" });
      q("[data-float]").forEach((card, index) => gsap.to(card, {
        y: -Number(card.getAttribute("data-float")), duration: 2.6 + index * 0.45, repeat: -1, yoyo: true,
        ease: "sine.inOut", delay: 1.7,
      }));

      // Hero depth: layers separate while scrolling away (yPercent) and follow the pointer (x/y).
      const stage = q("[data-hero-stage]")[0] as HTMLElement | undefined;
      const layers = q("[data-depth]");
      if (stage) {
        layers.forEach((layer) => gsap.to(layer, {
          yPercent: -18 * Number(layer.getAttribute("data-depth")), ease: "none",
          scrollTrigger: { trigger: stage, start: "top 30%", end: "bottom top", scrub: true },
        }));
      }
      if (stage && hasPointer) {
        const movers = layers.map((layer) => ({
          depth: Number(layer.getAttribute("data-depth")),
          x: gsap.quickTo(layer, "x", { duration: 0.8, ease: "power3" }),
          y: gsap.quickTo(layer, "y", { duration: 0.8, ease: "power3" }),
        }));
        const onMove = contextSafe((event: PointerEvent) => {
          const box = stage.getBoundingClientRect();
          const dx = (event.clientX - box.left) / box.width - 0.5;
          const dy = (event.clientY - box.top) / box.height - 0.5;
          movers.forEach(({ depth, x, y }) => { x(dx * 28 * depth); y(dy * 22 * depth); });
        });
        const onLeave = contextSafe(() => movers.forEach(({ x, y }) => { x(0); y(0); }));
        stage.addEventListener("pointermove", onMove);
        stage.addEventListener("pointerleave", onLeave);
        cleanups.push(() => {
          stage.removeEventListener("pointermove", onMove);
          stage.removeEventListener("pointerleave", onLeave);
        });
      }

      // Magnetic calls to action.
      if (hasPointer) {
        (q("[data-magnetic]") as HTMLElement[]).forEach((button) => {
          const x = gsap.quickTo(button, "x", { duration: 0.5, ease: "power3" });
          const y = gsap.quickTo(button, "y", { duration: 0.5, ease: "power3" });
          const onMove = contextSafe((event: PointerEvent) => {
            const box = button.getBoundingClientRect();
            x((event.clientX - box.left - box.width / 2) * 0.28);
            y((event.clientY - box.top - box.height / 2) * 0.38);
          });
          const onLeave = contextSafe(() => {
            gsap.to(button, { x: 0, y: 0, duration: 0.7, ease: "elastic.out(1, 0.45)", overwrite: true });
          });
          button.addEventListener("pointermove", onMove);
          button.addEventListener("pointerleave", onLeave);
          cleanups.push(() => {
            button.removeEventListener("pointermove", onMove);
            button.removeEventListener("pointerleave", onLeave);
          });
        });
      }

      // Subject marquee: constant drift, speeds up with scroll velocity, then eases back.
      const track = q("[data-marquee-track]")[0];
      if (track) {
        const loop = gsap.to(track, { xPercent: -50, duration: 38, ease: "none", repeat: -1 });
        let settle: gsap.core.Tween | undefined;
        ScrollTrigger.create({
          trigger: q("[data-marquee]")[0], start: "top bottom", end: "bottom top",
          onUpdate: (self) => {
            const boost = gsap.utils.clamp(1, 5, 1 + Math.abs(self.getVelocity()) / 400);
            gsap.to(loop, { timeScale: boost, duration: 0.25, overwrite: true });
            settle?.kill();
            settle = gsap.delayedCall(0.2, () => { gsap.to(loop, { timeScale: 1, duration: 1.2, overwrite: true }); });
          },
        });
      }

      // Section headings: lines rise out of a mask.
      q("[data-split]").forEach((heading) => {
        SplitText.create(heading, {
          type: "words,lines", mask: "lines", autoSplit: true,
          onSplit: (self) => gsap.from(self.lines, {
            yPercent: 105, duration: 0.85, stagger: 0.1, ease: motion.ease,
            scrollTrigger: { trigger: heading, ...reveal },
          }),
        });
      });

      // Generic reveal blocks, hidden up front (only while motion runs) so nothing flashes before entering.
      const blocks = q("[data-reveal], #study-levels .level-card, #study-levels .welcome-lead, #study-levels .welcome-note");
      gsap.set(blocks, { y: 34, autoAlpha: 0 });
      ScrollTrigger.batch(blocks, {
        ...reveal,
        onEnter: (batch) => gsap.to(batch, { y: 0, autoAlpha: 1, duration: motion.base, stagger: motion.stagger, ease: motion.ease, overwrite: true }),
      });

      // Product screenshot opens like a window.
      q("[data-reveal-clip]").forEach((frame) => {
        gsap.timeline({ scrollTrigger: { trigger: frame, ...reveal, start: "top 82%" } })
          .from(frame, { clipPath: "inset(14% 10% 14% 10% round 2rem)", duration: 1.1, ease: "expo.out" })
          .from(frame.querySelector("img"), { scale: 1.14, duration: 1.4, ease: "expo.out" }, 0);
      });

      // Feature cards: rise in, draw their glyph, replay it on hover.
      const cards = q("[data-glyph-card]");
      gsap.set(cards, { y: 48, autoAlpha: 0, rotateX: -12, transformPerspective: 800 });
      ScrollTrigger.batch(cards, {
        ...reveal, start: "top 85%",
        onEnter: (batch) => batch.forEach((card, index) => {
          gsap.to(card, { y: 0, autoAlpha: 1, rotateX: 0, duration: 0.8, delay: index * 0.09, ease: motion.ease });
          const svg = card.querySelector(".study-glyph");
          if (svg) playGlyph(svg, 0.2 + index * 0.09);
        }),
      });
      cards.forEach((card) => {
        const svg = card.querySelector(".study-glyph");
        if (!svg) return;
        const onEnter = contextSafe(() => playGlyph(svg, 0, 1.6));
        card.addEventListener("pointerenter", onEnter);
        cleanups.push(() => card.removeEventListener("pointerenter", onEnter));
      });

      // Three-step flow: pinned and scrubbed on desktop, simple reveal on small screens.
      const flow = q("[data-flow]")[0];
      const flowSteps = q("[data-flow-step]");
      if (flow && isDesktop) {
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: flow, start: "top top", end: "+=140%", pin: true, scrub: 0.6, anticipatePin: 1 },
        });
        tl.from(q("[data-flow-line]"), { drawSVG: 0, duration: 3 }, 0);
        flowSteps.forEach((step, index) => {
          const at = index * 0.95;
          tl.from(step, { autoAlpha: 0.18, y: 40, duration: 0.6, ease: motion.ease }, at)
            .from(step.querySelectorAll("[data-glyph-line]"), { drawSVG: 0, duration: 0.6, stagger: 0.05 }, at + 0.15)
            .from(step.querySelectorAll("[data-glyph-fill], [data-glyph-dot]"), {
              scale: 0, transformOrigin: "50% 50%", duration: 0.4, ease: motion.spring,
            }, at + 0.2);
        });
      } else if (flow) {
        gsap.set(flowSteps, { y: 36, autoAlpha: 0 });
        ScrollTrigger.batch(flowSteps, {
          ...reveal,
          onEnter: (batch) => batch.forEach((step, index) => {
            gsap.to(step, { y: 0, autoAlpha: 1, duration: motion.base, delay: index * 0.1, ease: motion.ease });
            const svg = step.querySelector(".study-glyph");
            if (svg) playGlyph(svg, 0.15 + index * 0.1);
          }),
        });
      }

      // Oversized footer wordmark.
      const word = q("[data-footer-word]")[0];
      if (word) {
        const split = SplitText.create(word, { type: "chars", aria: "none" });
        gsap.from(split.chars, {
          yPercent: 100, autoAlpha: 0, rotate: 8, duration: 0.9, stagger: 0.035, ease: motion.ease,
          scrollTrigger: { trigger: word, ...reveal, start: "top 95%" },
        });
      }

      return () => cleanups.forEach((cleanup) => cleanup());
    });

    return () => mm.revert();
  }, { scope, dependencies: [active], revertOnUpdate: true });
}
