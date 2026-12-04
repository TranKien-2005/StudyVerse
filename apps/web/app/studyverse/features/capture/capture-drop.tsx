"use client";

import { useEffect, useRef } from "react";
import { Button } from "antd";
import { Icon } from "../../components/study-icon";
import type { CaptureIntent } from "./capture-model";
import "./capture.css";

function editable(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function hasFiles(event: DragEvent) {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

/**
 * Listens on `window` for dropped files and pasted images while `enabled`.
 * Handlers live in refs so the listeners are attached once per enable.
 */
export function useWindowFiles({ enabled, onFile, onDragging, pasteInFields = false }: {
  enabled: boolean; onFile: (file: File) => void; onDragging?: (dragging: boolean) => void; pasteInFields?: boolean;
}) {
  const fileHandler = useRef(onFile);
  const dragHandler = useRef(onDragging);
  useEffect(() => {
    fileHandler.current = onFile;
    dragHandler.current = onDragging;
  });
  useEffect(() => {
    if (!enabled) return;
    let depth = 0;
    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth++;
      dragHandler.current?.(true);
    };
    const over = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    };
    const leave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) dragHandler.current?.(false);
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      dragHandler.current?.(false);
      const file = event.dataTransfer?.files[0];
      if (file) fileHandler.current(file);
    };
    const paste = (event: ClipboardEvent) => {
      if (!pasteInFields && editable(event.target)) return;
      const item = Array.from(event.clipboardData?.items ?? []).find((entry) => entry.kind === "file");
      const file = item?.getAsFile();
      if (!file) return;
      event.preventDefault();
      fileHandler.current(file);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
      dragHandler.current?.(false);
    };
  }, [enabled, pasteInFields]);
}

/** Full-window hint shown while a file is dragged over the workspace. Always drawn on the night sky (`theme-night`). */
export function DropOverlay({ profileName }: { profileName?: string }) {
  return <div className="capture-overlay theme-night" aria-hidden="true">
    <div className="capture-overlay__frame">
      <span className="capture-overlay__lens"><Icon name="camera" /></span>
      <strong>Thả để AI xử lý</strong>
      <span className="capture-overlay__hint">AI soạn bản nháp{profileName ? " cho " + profileName : ""}, bạn xem lại rồi mới lưu.</span>
    </div>
  </div>;
}

/** Contextual shortcut on a page ("Chụp thời khóa biểu", "Tạo đề từ tệp"...). */
export function CaptureShortcut({ label, intent, open, primary = true }: {
  label: string; intent: CaptureIntent; open: (intent: CaptureIntent) => void; primary?: boolean;
}) {
  return <Button type={primary ? "primary" : "default"} className="capture-shortcut" icon={<Icon name="camera" />}
    onClick={() => open(intent)}>{label}</Button>;
}
