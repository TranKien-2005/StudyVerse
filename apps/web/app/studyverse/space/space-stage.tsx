"use client";

import dynamic from "next/dynamic";
import { Component, memo, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

const SpaceCanvas = dynamic(() => import("./space-canvas").then((module) => module.SpaceCanvas), { ssr: false });

export type SpacePlanet = { id: string; color: string; progress: number | null };
export type CameraAction = "left" | "right" | "closer" | "farther" | "reset";
export type CameraCommand = { action: CameraAction; sequence: number };
type SpaceProfile = { supported: boolean; reduced: boolean; compact: boolean; saveData: boolean };
let webgl: boolean | undefined;

export function useSpaceProfile() {
  const [profile, setProfile] = useState<SpaceProfile>();
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const small = matchMedia("(max-width: 650px)");
    const device = navigator as Navigator & { deviceMemory?: number; connection?: EventTarget & { saveData?: boolean } };
    const update = () => {
      if (webgl === undefined) {
        try {
          const gl = document.createElement("canvas").getContext("webgl2", { powerPreference: "low-power" });
          webgl = Boolean(gl);
          gl?.getExtension("WEBGL_lose_context")?.loseContext();
        } catch {
          webgl = false;
        }
      }
      setProfile({
        supported: webgl,
        reduced: reduced.matches,
        compact: small.matches || (device.deviceMemory ?? 8) <= 4 || navigator.hardwareConcurrency <= 4,
        saveData: device.connection?.saveData === true,
      });
    };
    update();
    reduced.addEventListener("change", update);
    small.addEventListener("change", update);
    device.connection?.addEventListener("change", update);
    return () => {
      reduced.removeEventListener("change", update);
      small.removeEventListener("change", update);
      device.connection?.removeEventListener("change", update);
    };
  }, []);
  return profile;
}

class CanvasBoundary extends Component<{ onFailure: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function SpaceStage({ variant, profile, planets, selected, select, command, progress, onFailure, onReady }: {
  variant: "focus" | "galaxy";
  profile?: SpaceProfile;
  planets?: SpacePlanet[];
  selected?: string;
  select?: (id: string) => void;
  command?: CameraCommand;
  progress?: number;
  onFailure?: () => void;
  onReady?: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [seen, setSeen] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const interactive = variant === "galaxy";

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    let inView = false;
    const update = () => {
      const showing = inView && !document.hidden;
      setVisible(showing);
      if (showing) setSeen(true);
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    }, { threshold: 0.01 });
    observer.observe(element);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  const enable = profile?.supported && (interactive || (!profile.reduced && !profile.saveData));
  function fail() {
    setFailed(true);
    onFailure?.();
  }

  return <div className={`space-stage space-stage-${variant}`} ref={stage} aria-hidden="true" data-scene={ready && enable && !failed ? "ready" : "still"}>
    <div className="space-still"><i /><i /><i /></div>
    {seen && enable && !failed && <CanvasBoundary onFailure={fail}>
      <SpaceCanvas variant={variant} planets={planets} selected={selected} select={select} command={command} progress={progress}
        compact={profile.compact} visible={visible} onFailure={fail}
        onReady={() => { setReady(true); onReady?.(); }} />
    </CanvasBoundary>}
  </div>;
}

export const AmbientSpace = memo(function AmbientSpace({ progress }: { progress?: number }) {
  const profile = useSpaceProfile();
  return <SpaceStage variant="focus" profile={profile} progress={progress} />;
});
