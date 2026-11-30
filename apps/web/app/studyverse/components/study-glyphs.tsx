import type { ReactNode } from "react";

/**
 * StudyVerse illustrated icons. Duotone 48×48 glyphs built for motion:
 * - `data-glyph-fill` — soft backdrop shape (scales in)
 * - `data-glyph-line` — single-segment strokes (drawn with DrawSVG)
 * - `data-glyph-dot`  — accent pieces (pop in last)
 * Colors come from `currentColor` and `--glyph-accent`, so a parent sets the tone.
 */
const glyphs = {
  calendar: <>
    <rect data-glyph-fill x="6" y="9" width="36" height="33" rx="9" />
    <rect data-glyph-line x="10" y="12" width="28" height="26" rx="6" />
    <path data-glyph-line d="M10 20.5h28" />
    <path data-glyph-line d="M17.5 8v7" />
    <path data-glyph-line d="M30.5 8v7" />
    <path data-glyph-line d="m18.5 29 3.6 3.4 7.4-7.4" />
    <circle data-glyph-dot cx="37" cy="12" r="3.2" />
  </>,
  tasks: <>
    <rect data-glyph-fill x="5" y="6" width="38" height="36" rx="10" />
    <path data-glyph-line d="m11 15.5 2.8 2.8 5-5.3" />
    <path data-glyph-line d="M24 16h13" />
    <path data-glyph-line d="m11 26.5 2.8 2.8 5-5.3" />
    <path data-glyph-line d="M24 27h13" />
    <path data-glyph-line d="M24 37h8" />
    <circle data-glyph-dot cx="14.5" cy="37" r="3" />
  </>,
  orbit: <>
    <circle data-glyph-fill cx="24" cy="24" r="19" />
    <circle data-glyph-line cx="24" cy="24" r="7.5" />
    <path data-glyph-line d="M8.6 31.3C5.7 27.6 9.8 20 18.2 14.8 26.6 9.7 35.6 8.6 38.9 12.3c3.2 3.6-.9 11.3-9.3 16.5-8.4 5.2-17.7 6.3-21 2.5Z" />
    <circle data-glyph-dot cx="38.6" cy="12.4" r="3" />
    <circle data-glyph-dot cx="9" cy="31.5" r="2" />
  </>,
  timer: <>
    <circle data-glyph-fill cx="24" cy="26" r="17" />
    <circle data-glyph-line cx="24" cy="26.5" r="13" />
    <path data-glyph-line d="M24 26.5v-7" />
    <path data-glyph-line d="m24 26.5 4.5 3" />
    <path data-glyph-line d="M20 7h8" />
    <path data-glyph-line d="m35.5 13.5 2.5-2.5" />
    <circle data-glyph-dot cx="24" cy="26.5" r="2.2" />
  </>,
  spark: <>
    <circle data-glyph-fill cx="24" cy="24" r="18" />
    <path data-glyph-line d="M22 9.5 25.3 19l9.5 3.3-9.5 3.3L22 35l-3.3-9.4-9.5-3.3 9.5-3.3L22 9.5Z" />
    <path data-glyph-line d="M35.5 8.5v6" />
    <path data-glyph-line d="M32.5 11.5h6" />
    <circle data-glyph-dot cx="37" cy="35" r="2.6" />
  </>,
  book: <>
    <rect data-glyph-fill x="5" y="9" width="38" height="31" rx="9" />
    <path data-glyph-line d="M24 15.5C20.5 12.6 15.6 12 9.5 12.5v22c6.1-.5 11 .1 14.5 3" />
    <path data-glyph-line d="M24 15.5c3.5-2.9 8.4-3.5 14.5-3v22c-6.1-.5-11 .1-14.5 3v-22Z" />
    <path data-glyph-line d="M14 19.5c2.3 0 4.2.4 5.8 1.1" />
    <path data-glyph-line d="M28.2 20.6c1.6-.7 3.5-1.1 5.8-1.1" />
    <circle data-glyph-dot cx="38.5" cy="9.5" r="2.8" />
  </>,
  target: <>
    <circle data-glyph-fill cx="23" cy="25" r="18" />
    <circle data-glyph-line cx="23" cy="25" r="13" />
    <circle data-glyph-line cx="23" cy="25" r="7" />
    <path data-glyph-line d="M23 25 38 10" />
    <path data-glyph-line d="M33 9.5h5.5V15" />
    <circle data-glyph-dot cx="23" cy="25" r="2.4" />
  </>,
  cards: <>
    <rect data-glyph-fill x="6" y="10" width="36" height="30" rx="9" />
    <rect data-glyph-line x="15" y="9" width="23" height="28" rx="5" transform="rotate(8 26.5 23)" />
    <rect data-glyph-line x="9" y="13" width="23" height="28" rx="5" />
    <path data-glyph-line d="M15 22h11" />
    <path data-glyph-line d="M15 28h7" />
    <circle data-glyph-dot cx="26" cy="34.5" r="2.4" />
  </>,
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof glyphs;

export function StudyGlyph({ name, size = 48, className }: { name: GlyphName; size?: number; className?: string }) {
  return (
    <svg className={"study-glyph" + (className ? " " + className : "")} data-glyph={name}
      width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {glyphs[name]}
    </svg>
  );
}
