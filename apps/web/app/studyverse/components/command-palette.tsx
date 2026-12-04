"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { KeyboardEvent } from "react";
import { Modal } from "antd";
import { Icon } from "./study-icon";
import type { IconName } from "./study-icon";

export type Command = {
  id: string; title: string; group: string; icon: IconName; run: () => void;
  /** Extra words that should match (searched without Vietnamese diacritics). */
  keywords?: string;
  /** Short note shown at the end of the row, e.g. the current state. */
  hint?: string;
};

const noop = () => () => {};
/** "⌘K" on Apple devices, "Ctrl K" elsewhere. Server render and first paint use "Ctrl K". */
export function useShortcutLabel() {
  const apple = useSyncExternalStore(noop, () => /Mac|iPhone|iPad/.test(navigator.platform), () => false);
  return apple ? "⌘K" : "Ctrl K";
}

const fold = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();

export function CommandPalette({ open, close, focusFallback, commands }: {
  open: boolean; close: () => void; focusFallback: () => void; commands: Command[];
}) {
  const returnTo = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const current = document.activeElement;
    returnTo.current = current instanceof HTMLElement && current !== document.body ? current : null;
  }, [open]);
  /** Commands that move focus themselves (navigation) win; otherwise focus goes back to where it was. */
  const restoreFocus = () => requestAnimationFrame(() => {
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest(".command-palette")) return;
    const trigger = returnTo.current;
    if (trigger?.isConnected && trigger.getClientRects().length) trigger.focus();
    else focusFallback();
  });
  const dismiss = () => { close(); restoreFocus(); };
  return <Modal open={open} onCancel={dismiss} footer={null} closable={false} width={560}
    destroyOnHidden focusable={{ focusTriggerAfterClose: false }} rootClassName="command-palette" style={{ top: "12dvh" }}
    styles={{
      container: {
        padding: 0, overflow: "hidden", borderRadius: "var(--radius-lg)", background: "var(--surface-glass)",
        border: "1px solid var(--border-strong)", boxShadow: "var(--glass-edge), var(--shadow-lg)",
        backdropFilter: "var(--glass-blur)", WebkitBackdropFilter: "var(--glass-blur)",
      },
      mask: { background: "rgb(5 3 18 / .42)", backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)" },
      header: { margin: 0, padding: 0 }, body: { padding: 0 },
    }}
    title={<span className="sr-only">Tìm nhanh trang và thao tác</span>}>
    <CommandSearch commands={commands} dismiss={dismiss} choose={(command) => { close(); command.run(); restoreFocus(); }} />
  </Modal>;
}

function CommandSearch({ commands, choose, dismiss }: { commands: Command[]; choose: (command: Command) => void; dismiss: () => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const shown = useMemo(() => {
    const terms = fold(query).split(/\s+/).filter(Boolean);
    return commands.filter((command) => {
      const text = fold([command.title, command.group, command.keywords ?? ""].join(" "));
      return terms.every((term) => text.includes(term));
    });
  }, [commands, query]);
  const current = shown.length ? Math.min(active, shown.length - 1) : -1;

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!shown.length || event.nativeEvent.isComposing) return;
    const step: Record<string, number> = { ArrowDown: current + 1, ArrowUp: current - 1, Home: 0, End: shown.length - 1 };
    if (event.key in step) {
      event.preventDefault();
      setActive((step[event.key] + shown.length) % shown.length);
    } else if (event.key === "Enter" && current >= 0) {
      event.preventDefault();
      choose(shown[current]);
    }
  };

  return <>
    <div className="command-search">
      <Icon name="search" />
      <input autoFocus type="text" role="combobox" aria-expanded={shown.length > 0} aria-autocomplete="list"
        aria-controls={shown.length ? id + "-list" : undefined}
        aria-activedescendant={current >= 0 ? id + "-" + shown[current].id : undefined} aria-label="Tìm trang hoặc thao tác"
        placeholder="Tìm trang, hồ sơ hoặc thao tác…" value={query} spellCheck={false}
        onChange={(event) => { setQuery(event.target.value); setActive(0); }} onKeyDown={onKeyDown} />
      <button type="button" className="command-close" aria-label="Đóng tìm nhanh" onClick={dismiss}><Icon name="close" /></button>
    </div>
    {shown.length ? <ul className="command-list" id={id + "-list"} role="listbox" aria-label="Kết quả" ref={list}>
      {shown.map((command, index) => <li key={command.id} role="presentation">
        {command.group !== shown[index - 1]?.group && <div className="command-group" role="presentation">{command.group}</div>}
        <div className="command-item" role="option" id={id + "-" + command.id} aria-selected={index === current}
          onMouseMove={() => { if (index !== current) setActive(index); }} onClick={() => choose(command)}>
          <Icon name={command.icon} /><span>{command.title}</span>{command.hint && <small>{command.hint}</small>}
        </div>
      </li>)}
    </ul> : <p className="command-empty" role="status">Không tìm thấy kết quả cho “{query}”.</p>}
    <div className="command-foot" aria-hidden="true">
      <span><kbd><Icon name="updown" /></kbd> Di chuyển</span>
      <span><kbd><Icon name="enter" /></kbd> Mở</span>
      <span><kbd>Esc</kbd> Đóng</span>
    </div>
  </>;
}
