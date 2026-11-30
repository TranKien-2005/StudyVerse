"use client";

import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";

/** Every GSAP plugin StudyVerse uses is registered here, once. */
gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText, DrawSVGPlugin, MotionPathPlugin);

/** Shared motion tokens. Keep new animation inside these values so the product moves as one system. */
export const motion = {
  /** Small UI feedback: hover, press, toggles. */
  quick: 0.22,
  /** Cards, panels and section reveals. */
  base: 0.6,
  /** Hero choreography and illustrations. */
  slow: 1.1,
  stagger: 0.07,
  ease: "power3.out",
  easeInOut: "power2.inOut",
  spring: "back.out(1.6)",
} as const;

export const allowMotion = "(prefers-reduced-motion: no-preference)";
export const desktop = "(min-width: 861px)";

export { gsap, useGSAP, ScrollTrigger, SplitText, DrawSVGPlugin, MotionPathPlugin };
