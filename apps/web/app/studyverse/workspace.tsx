"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { Alert, App, Button, ConfigProvider, Drawer, Form, Input, Modal, Select, Skeleton, Space, Spin } from "antd";
import dynamic from "next/dynamic";
import viVN from "antd/locale/vi_VN";
import { ApiError, api, messageOf } from "./lib/api";
import type { Run } from "./lib/api";
import { Calendar, ProfileView } from "./features/planner/planner";
import { Overview } from "./features/overview/overview";
import { StudyItems } from "./features/planner/study-items";
import type { Collection } from "./features/planner/study-items";
import { useBrowserData } from "./lib/browser-data";
import { usePriorities } from "./components/priorities";
import type { TaskScope } from "./components/priorities";
import { themeFor } from "./lib/design";
import type { Appearance } from "./lib/design";
import { Analytics, Flashcards, FocusCapture, FocusRoom, minutesThisWeek, useFocusHistory } from "./features/tools/study-tools";
import { LevelPicker, Mark, Welcome } from "./features/landing/onboarding";
import { Icon } from "./components/study-icon";
import type { IconName } from "./components/study-icon";
import { CommandPalette, useShortcutLabel } from "./components/command-palette";
import type { Command } from "./components/command-palette";
import type { ProfileChoice } from "./features/landing/onboarding";
import type { History } from "./features/quiz/quiz";
import type { DocumentSummary, Friend, GroupSummary, Kind, Profile, Quiz, Session } from "./lib/model";
import { DropOverlay, useWindowFiles } from "./features/capture/capture-drop";
import type { CaptureDestination, CaptureIntent } from "./features/capture/capture-model";
import type { CaptureRequest } from "./features/capture/capture-dialog";

type Page = Collection | "today" | "calendar" | "universe" | "profile" | "groups" | "quizzes" | "focus" | "flashcards" | "analytics" | "settings";
type Entry = { key: Page; title: string; icon: IconName; child?: boolean };
const navigation: { title: string; entries: Entry[] }[] = [
  { title: "Học tập", entries: [
    { key: "today", title: "Tổng quan", icon: "home", child: true },
    { key: "tasks", title: "Nhiệm vụ", icon: "tasks" },
    { key: "calendar", title: "Lịch học", icon: "calendar", child: true },
    { key: "profile", title: "Môn học", icon: "book" },
  ] },
  { title: "Ôn luyện", entries: [
    { key: "focus", title: "Tập trung", icon: "timer" },
    { key: "flashcards", title: "Flashcards", icon: "cards" },
    { key: "quizzes", title: "Luyện tập", icon: "quiz", child: true },
    { key: "documents", title: "Tài liệu", icon: "folder" },
  ] },
  { title: "Không gian", entries: [
    { key: "analytics", title: "Tiến độ", icon: "chart" },
    { key: "universe", title: "Vũ trụ học tập", icon: "orbit", child: true },
    { key: "groups", title: "Nhóm chat", icon: "people" },
  ] },
];
const settingsEntry: Entry = { key: "settings", title: "Cài đặt", icon: "settings", child: true };
/** Pages reached through tabs inside a sidebar entry. */
const families: { parent: Page; title: string; tabs: { key: Page; title: string }[] }[] = [
  { parent: "documents", title: "Tài liệu", tabs: [{ key: "documents", title: "Tệp và liên kết" }, { key: "notes", title: "Ghi chú" }] },
  { parent: "analytics", title: "Tiến độ", tabs: [{ key: "analytics", title: "Thống kê" }, { key: "goals", title: "Mục tiêu" }, { key: "grades", title: "Điểm số" }] },
];
const familyOf = (page: Page) => families.find((family) => family.tabs.some((tab) => tab.key === page));
const pages = new Map<Page, Entry>([
  ...navigation.flatMap((group) => group.entries.map((entry) => [entry.key, entry] as const)),
  [settingsEntry.key, settingsEntry],
  ...families.flatMap((family) => family.tabs.filter((tab) => tab.key !== family.parent)
    .map((tab) => [tab.key, { ...entryFor(family.parent), key: tab.key, title: tab.title }] as const)),
]);
const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map((word) => word[0] ?? "").join("").toUpperCase() || "S";
function entryFor(key: Page) {
  return navigation.flatMap((group) => group.entries).find((entry) => entry.key === key)!;
}
type WorkspaceLocation = { page: Page; taskScope: TaskScope };
const home: WorkspaceLocation = { page: "today", taskScope: "all" };
const pageHref = (page: Page) => page === "today" ? "/" : "/?view=" + page;

function readLocation(): WorkspaceLocation {
  const params = new URLSearchParams(window.location.search);
  const page = params.get("join") ? "groups" : pages.get(params.get("view") as Page)?.key ?? "today";
  const status = params.get("status");
  return { page, taskScope: page === "tasks" && (status === "due" || status === "done") ? status : "all" };
}

function writeLocation({ page, taskScope }: WorkspaceLocation, replace: boolean) {
  const url = new URL(window.location.href);
  if (page === "today") url.searchParams.delete("view");
  else url.searchParams.set("view", page);
  if (page !== "groups") url.searchParams.delete("join");
  if (page === "tasks" && taskScope !== "all") url.searchParams.set("status", taskScope);
  else url.searchParams.delete("status");
  url.hash = "";
  if (url.href === window.location.href) return;
  if (replace) window.history.replaceState(null, "", url);
  else window.history.pushState(null, "", url);
}

const collections: Collection[] = ["tasks", "notes", "documents", "grades", "goals"];
function isCollection(page: Page): page is Collection {
  return collections.includes(page as Collection);
}
const loading = () => <Skeleton active paragraph={{ rows: 4 }} />;
const Community = dynamic(() => import("./features/community/community").then((module) => module.Community), { loading });
const QuizRoom = dynamic(() => import("./features/quiz/quiz").then((module) => module.QuizRoom), { loading });
const CaptureDialog = dynamic(() => import("./features/capture/capture-dialog").then((module) => module.CaptureDialog));
const preloadCapture = () => void import("./features/capture/capture-dialog");
const StudyGalaxy = dynamic(() => import("./features/galaxy/galaxy").then((module) => module.StudyGalaxy), { loading });

function Workspace({ mode, chooseMode, hasSessionCookie }: {
  mode: Appearance; chooseMode: (value: Appearance) => boolean; hasSessionCookie: boolean;
}) {
  const { message } = App.useApp();
  const [session, setSession] = useState<Session | null | undefined>(hasSessionCookie ? undefined : null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const loadId = useRef(0);
  const [location, setLocation] = useState<WorkspaceLocation>(home);
  const [profileId, setProfileId] = useState<string>();
  const [focusSubject, setFocusSubject] = useState<string>();
  const [addKind, setAddKind] = useState<Kind>();
  const [create, setCreate] = useState(false);
  const [unlock, setUnlock] = useState(false);
  const [archive, setArchive] = useState(false);
  const [menu, setMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const shortcut = useShortcutLabel();
  const content = useRef<HTMLElement>(null);
  const menuTrigger = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
  const focusAfterMenu = useRef(false);
  const [targetQuiz, setTargetQuiz] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState<string>();
  const [capture, setCapture] = useState<CaptureRequest | null>(null);
  const [dragging, setDragging] = useState(false);
  const captureCount = useRef(0);
  const captureReturn = useRef<HTMLElement | null>(null);
  const child = Boolean(session?.childProfileId);
  const source = usePriorities(session?.user.id ?? "anonymous");
  const [focusHistory] = useFocusHistory(session?.user.id ?? "anonymous");

  useEffect(() => {
    const restore = () => {
      setFocusSubject(undefined);
      setAddKind(undefined);
      setTargetQuiz(null);
      setMenu(false);
      setJoinCode(new URLSearchParams(window.location.search).get("join")?.trim() || undefined);
      setLocation(readLocation());
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  const setPage = (page: Page, taskScope: TaskScope = "all", replace = false) => {
    const next = { page, taskScope };
    writeLocation(next, replace);
    setLocation(next);
  };

  const load = useCallback(async (current: Session) => {
    const attempt = ++loadId.current;
    const secondary = Promise.allSettled([
      api<Quiz[]>("quizzes"), api<History[]>("quizzes/history"),
      current.childProfileId ? [] : api<GroupSummary[]>("community/groups"),
      current.childProfileId ? [] : api<Friend[]>("community/friends"),
      current.childProfileId ? [] : api<DocumentSummary[]>("documents"),
    ] as const);
    const p = await api<Profile[]>("learning/profiles");
    if (attempt !== loadId.current) return;
    setProfiles(p);
    setLoaded(true);
    const results = await secondary;
    if (attempt !== loadId.current) return;
    const [q, h, g, f, d] = results;
    if (q.status === "fulfilled") setQuizzes(q.value);
    if (h.status === "fulfilled") setHistory(h.value);
    if (g.status === "fulfilled") setGroups(g.value);
    if (f.status === "fulfilled") setFriends(f.value);
    if (d.status === "fulfilled") setDocuments(d.value);
    if (results.some((result) => result.status === "rejected")) {
      setError("Một số dữ liệu nhóm hoặc luyện tập chưa tải được.");
    }
  }, []);

  const openCapture = useCallback((intent: CaptureIntent = "auto", file?: File) => {
    captureCount.current += 1;
    captureReturn.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    setMenu(false);
    setCapture({ key: captureCount.current, intent, file });
  }, []);
  // Drop or paste a file anywhere in the workspace (not in child mode, not on the chat page which has its own drop target).
  const canCapture = Boolean(session && !session.childProfileId && profiles.some((profile) => !profile.archived));
  useWindowFiles({ enabled: canCapture && !capture && location.page !== "groups",
    onFile: (file) => openCapture("auto", file), onDragging: setDragging });

  const refreshGroups = useCallback(async () => {
    setGroups(await api<GroupSummary[]>("community/groups"));
  }, []);
  const clearJoin = useCallback(() => {
    setJoinCode(undefined);
    const url = new URL(window.location.href);
    if (!url.searchParams.has("join")) return;
    url.searchParams.delete("join");
    window.history.replaceState(null, "", url);
  }, []);

  // Ctrl/⌘ + K opens quick search anywhere in the workspace.
  useEffect(() => {
    if (!session) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setMenu(false);
        setPalette(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session]);

  useEffect(() => {
    if (!hasSessionCookie) return;
    const request = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => request.abort(), 5000);
    void api<Session>("auth/me", "GET", undefined, request.signal)
      .then((current) => { if (active) setSession(current); })
      .catch(() => { if (active) setSession(null); })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      request.abort();
      window.clearTimeout(timeout);
    };
  }, [hasSessionCookie]);
  useEffect(() => {
    if (!session) return;
    setError("");
    setLoaded(false);
    try { setProfileId(session.childProfileId ?? localStorage.getItem("studyverse-profile:" + session.user.id) ?? undefined); }
    catch { setProfileId(session.childProfileId ?? undefined); }
    void load(session).catch((err) => {
      if (err instanceof ApiError && err.status === 401) setSession(null);
      else setError(messageOf(err));
    });
  }, [session, load]);

  const run: Run = async (action, success) => {
    if (lock.current || !session) return false;
    lock.current = true; setBusy(true);
    try {
      await action();
      if (success) void message.success(success);
      try { setError(""); await load(session); }
      catch (err) {
        if (err instanceof ApiError && err.status === 401) setSession(null);
        else setError(messageOf(err));
      }
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setSession(null);
      void message.error(messageOf(err), 5);
      return false;
    } finally {
      lock.current = false; setBusy(false);
    }
  };

  async function changeSession(path: string, data?: unknown) {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const current = await api<Session>("auth/" + path, "POST", data);
      loadId.current++;
      setLoaded(false);
      setProfiles([]); setQuizzes([]); setHistory([]); setGroups([]); setFriends([]); setDocuments([]);
      setUnlock(false); setProfileId(undefined); setFocusSubject(undefined); setAddKind(undefined); setTargetQuiz(null); setCapture(null);
      setPage(current.childProfileId ? "profile" : "today", "all", true);
      setSession(path === "logout" ? null : current);
    } catch (err) {
      void message.error(messageOf(err), 5);
    } finally {
      lock.current = false; setBusy(false);
    }
  }

  if (session === undefined) return <main className="loading-shell"><Spin size="large" aria-label="Đang tải StudyVerse" /></main>;
  if (!session) return <Welcome signedIn={(current) => {
    loadId.current++;
    setLoaded(false);
    setProfiles([]); setQuizzes([]); setHistory([]); setGroups([]); setFriends([]); setDocuments([]);
    setProfileId(undefined); setFocusSubject(undefined); setAddKind(undefined); setTargetQuiz(null);
    if (current.childProfileId) setPage("profile", "all", true);
    else {
      const target = readLocation();
      writeLocation(target, true);
      setLocation(target);
    }
    setSession(current);
  }} />;

  if (!loaded) return <main className="loading-shell">{error
    ? <Alert type="error" title={error} action={<Button onClick={() => void run(() => Promise.resolve())}>Thử lại</Button>} />
    : <div role="status" aria-label="Đang tải hồ sơ"><Skeleton active paragraph={{ rows: 4 }} /></div>}</main>;

  const active = profiles.filter((profile) => !profile.archived);
  const archived = profiles.filter((profile) => profile.archived);
  const selected = active.find((profile) => profile.id === (child ? session.childProfileId : profileId)) ?? active[0];
  const currentPage = child && (location.page === "today" || !pages.get(location.page)?.child) ? "profile" : location.page;
  const activePage = child && currentPage === "profile" ? "today" : currentPage;
  const activeEntry = pages.get(activePage);
  const activeFamily = familyOf(activePage);
  const navKey = activeFamily?.parent ?? activePage;
  const activeGroup = navKey === "settings" ? { title: "Tài khoản" } : navigation.find((group) => group.entries.some((entry) => entry.key === navKey));
  const myGroups = groups.filter((group) => group.ownerId === session.user.id || group.members[0]?.accepted);
  const selectProfile = (id: string) => {
    setProfileId(id);
    try { localStorage.setItem("studyverse-profile:" + session.user.id, id); } catch { /* In-memory selection still works. */ }
    setFocusSubject(undefined);
    setAddKind(undefined);
  };
  const openProfile = (id: string, subjectId?: string, kind?: Kind) => {
    selectProfile(id); setFocusSubject(subjectId); setAddKind(kind); setPage("profile");
    requestAnimationFrame(focusContent);
  };
  const addProfile = async (choice: ProfileChoice) => {
    let created: Profile | undefined;
    if (await run(async () => {
      created = await api<Profile>("learning/profiles", "POST", choice);
    }, "Đã tạo hồ sơ học tập.") && created) {
      selectProfile(created.id);
      setCreate(false);
      setPage("today");
    }
  };

  if (!active.length && !child && !archived.length) return <main className="welcome welcome-setup">
    <header className="welcome-header"><Mark /><Button onClick={() => void changeSession("logout")}>Đăng xuất</Button></header>
    <section className="welcome-panel">
      <h1>Chọn cấp độ học tập</h1>
      <p className="welcome-lead">Tạo hồ sơ đầu tiên để có lịch và bảng điều khiển phù hợp.</p>
      <LevelPicker allowPrimary={session.user.adult} working={busy} onFinish={(choice) => void addProfile(choice)} />
    </section>
  </main>;

  const focusContent = () => {
    window.scrollTo(0, 0);
    content.current?.focus({ preventScroll: true });
  };
  const navigate = (next: Page, taskScope?: TaskScope) => {
    setAddKind(undefined);
    if (next === "profile") setFocusSubject(undefined);
    setPage(next, taskScope);
    if (menu) {
      focusAfterMenu.current = true;
      setMenu(false);
    } else {
      requestAnimationFrame(focusContent);
    }
  };
  const galaxy = () => <StudyGalaxy profiles={profiles} profile={selected} source={source} userName={session.user.name}
    selectProfile={selectProfile} open={openProfile} add={() => setCreate(true)} child={child} />;
  const followPage = (event: MouseEvent<HTMLAnchorElement>, next: Page) => {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    navigate(next);
  };
  const navLink = (item: Entry) => <a href={pageHref(item.key)} key={item.key}
    aria-current={navKey === item.key ? "page" : undefined} onClick={(event) => followPage(event, item.key)}>
    <Icon name={item.icon} /><span>{item.title}</span>
  </a>;
  const navLinks = <>
    {navigation.map((group) => {
      const entries = group.entries.filter((entry) => !child || entry.child);
      return entries.length > 0 && <div className="nav-group" key={group.title}>
        <p className="nav-label">{group.title}</p>
        {entries.map(navLink)}
      </div>;
    })}
    <div className="nav-group nav-footer">
      {navLink(settingsEntry)}
      <div className="nav-account">
        <span className="nav-avatar" aria-hidden="true">{initials(session.user.name)}</span>
        <div>
          <p className="nav-user" title={session.user.name}>{session.user.name}</p>
          <span className="nav-handle">@{session.user.handle}</span>
        </div>
      </div>
    </div>
  </>;
  const captureOn = !child && Boolean(selected);
  const startCapture = captureOn ? openCapture : undefined;
  const captureTarget: Record<CaptureDestination, Page> = {
    calendar: "calendar", tasks: "tasks", grades: "grades", quizzes: "quizzes", flashcards: "flashcards", notes: "notes",
  };
  /** "Nhập tay" from the capture dialog opens the existing manual editor for that kind of content. */
  const manualEntry = (intent: CaptureIntent) => {
    if (!selected) return;
    if (intent === "schedule") openProfile(selected.id, undefined, "CLASS");
    else if (intent === "tasks") navigate("tasks");
    else if (intent === "grades") navigate("grades");
    else if (intent === "material") navigate("quizzes");
    else openProfile(selected.id);
  };
  const sidebarTools = <div className="sidebar-tools">
    {captureOn && <button type="button" className="sidebar-capture" onClick={() => openCapture()}
      onPointerEnter={preloadCapture} onFocus={preloadCapture}><Icon name="camera" /><span>Chụp & tạo</span></button>}
    <button type="button" className="command-trigger" aria-keyshortcuts="Control+K Meta+K" onClick={() => { setMenu(false); setPalette(true); }}>
      <Icon name="search" /><span>Tìm nhanh</span><kbd aria-hidden="true">{shortcut}</kbd>
    </button>
  </div>;
  const toggleMode = () => {
    if (!chooseMode(mode === "dark" ? "light" : "dark")) void message.error("Không lưu được tùy chọn giao diện.");
  };
  const commands: Command[] = [
    ...navigation.flatMap((group) => group.entries.filter((entry) => !child || entry.child).flatMap((entry) => {
      const family = families.find((item) => item.parent === entry.key);
      return (family && !child ? family.tabs : [entry]).map((tab) => ({
        id: "go-" + tab.key, group: "Đi tới", icon: entry.icon, run: () => navigate(tab.key),
        title: family && !child ? entry.title + (tab.key === entry.key ? "" : " · " + tab.title) : entry.title,
        keywords: group.title + (family ? " " + tab.title : ""), hint: navKey === entry.key && activePage === tab.key ? "Đang mở" : undefined,
      }));
    })),
    { id: "go-settings", group: "Đi tới", icon: "settings", title: "Cài đặt", keywords: "tai khoan giao dien", run: () => navigate("settings") },
    ...(captureOn ? [{ id: "capture", group: "Thao tác", icon: "camera" as const, title: "Chụp & tạo bằng AI",
      keywords: "anh tai len thoi khoa bieu bang diem tai lieu", run: () => openCapture() }] : []),
    { id: "theme", group: "Thao tác", icon: mode === "dark" ? "sun" : "moon", keywords: "che do toi sang dark light giao dien",
      title: mode === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối", run: toggleMode },
    ...(child ? [{ id: "parent", group: "Thao tác", icon: "settings" as const, title: "Mở chế độ phụ huynh", run: () => setUnlock(true) }]
      : [{ id: "add-profile", group: "Thao tác", icon: "plus" as const, title: "Thêm hồ sơ học tập", run: () => setCreate(true) }]),
    ...(!child ? active.filter((profile) => profile.id !== selected?.id).map((profile) => ({
      id: "profile-" + profile.id, group: "Hồ sơ", icon: "book" as const, title: "Chuyển sang " + profile.name,
      keywords: "doi ho so", run: () => selectProfile(profile.id),
    })) : []),
    { id: "logout", group: "Tài khoản", icon: "logout", title: "Đăng xuất", run: () => void changeSession("logout") },
  ];
  const tabs = activeFamily && <nav className="page-tabs" aria-label={activeFamily.title}>
    {activeFamily.tabs.map((tab) => <a href={pageHref(tab.key)} key={tab.key} aria-current={activePage === tab.key ? "page" : undefined}
      onClick={(event) => followPage(event, tab.key)}>{tab.title}</a>)}
  </nav>;

  return <div className={"workspace-shell" + (child ? " child-mode" : "")} data-capture={captureOn || undefined}>
    {!child && active.filter((profile) => currentPage !== "focus" || profile.id !== selected?.id).map((profile) =>
      <FocusCapture key={profile.id} userId={session.user.id} profileId={profile.id} />)}
    <a className="skip-link" href="#study-content">Đến nội dung chính</a>
    <aside className="sidebar">
      <Mark />
      {sidebarTools}
      <nav className="workspace-nav" aria-label="Điều hướng chính">{navLinks}</nav>
    </aside>
    <Drawer title="Điều hướng" open={menu} onClose={() => setMenu(false)} placement="left" size={300} destroyOnHidden
      styles={{
        wrapper: { padding: "var(--shell-gap)", background: "transparent", boxShadow: "none" },
        section: {
          borderRadius: "var(--radius-xl)", background: "var(--surface-glass)", border: "1px solid var(--border)",
          boxShadow: "var(--glass-edge), var(--shadow-lg)", backdropFilter: "var(--glass-blur)", WebkitBackdropFilter: "var(--glass-blur)",
        },
        header: { borderBottom: "1px solid var(--hairline)" },
        mask: { background: "rgb(5 3 18 / .45)", backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)" },
      }}
      afterOpenChange={(open) => {
        if (!open && focusAfterMenu.current) {
          focusAfterMenu.current = false;
          requestAnimationFrame(focusContent);
        }
      }}>
      {sidebarTools}
      <nav className="workspace-nav drawer-links" aria-label="Điều hướng di động">{navLinks}</nav>
    </Drawer>
    <div className="main-pane">
      <header className="topbar">
        <div className="topbar-context">
          <Button ref={menuTrigger} type="text" className="icon-button menu-trigger" aria-label="Mở menu điều hướng" aria-expanded={menu}
            icon={<Icon name="menu" />} onClick={() => setMenu(true)} />
          <span className="topbar-title">
            {activeGroup && <span className="topbar-section">{activeGroup.title}</span>}
            <span className="topbar-page">{activeEntry?.title}</span>
          </span>
        </div>
        <div className="topbar-actions">
          {busy && <Spin size="small" aria-label="Đang xử lý" />}
          <Button type="text" className="icon-button command-icon" aria-label="Tìm nhanh" icon={<Icon name="search" />}
            onClick={() => setPalette(true)} />
          {captureOn && <Button type="primary" className="capture-trigger" icon={<Icon name="camera" />} onClick={() => openCapture()}
            onPointerEnter={preloadCapture} onFocus={preloadCapture}>Chụp & tạo</Button>}
          {!child && !!active.length && <div className="topbar-profile">
            <span className="topbar-profile-label" aria-hidden="true">Hồ sơ</span>
            <Select className="profile-select" aria-label="Hồ sơ đang dùng" value={selected?.id} onChange={selectProfile}
              options={active.map((profile) => ({ value: profile.id, label: profile.name }))} />
          </div>}
          {child && <strong>{selected?.name}</strong>}
          {child && <Button onClick={() => setUnlock(true)}>Chế độ phụ huynh</Button>}
          <span className="topbar-divider" aria-hidden="true" />
          <Button type="text" className="icon-button theme-toggle" icon={<Icon name={mode === "dark" ? "sun" : "moon"} />}
            aria-label={mode === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
            title={mode === "dark" ? "Giao diện sáng" : "Giao diện tối"} onClick={toggleMode} />
          <Button type="text" className="icon-button logout-button" aria-label="Đăng xuất" title="Đăng xuất"
            icon={<Icon name="logout" />} onClick={() => void changeSession("logout")} />
        </div>
      </header>
      <main className={"content" + (!child && currentPage === "groups" ? " content-chat" : "")} id="study-content" ref={content} tabIndex={-1} aria-busy={busy}>
        {error && <Alert type="error" title={error} action={<Button onClick={() => void run(() => Promise.resolve())}>Tải lại</Button>} />}
        {currentPage === "today" && (selected ? <Overview key={selected.id} profile={selected} userName={child ? selected.name : session.user.name}
          open={openProfile} source={source} busy={busy}
          minutes={minutesThisWeek(focusHistory, selected.id)} showTasks={(scope) => navigate("tasks", scope)} showCalendar={() => navigate("calendar")}
          showGalaxy={() => navigate("universe")} showFocus={() => navigate("focus")} run={run} capture={startCapture} />
          : galaxy())}
        {currentPage === "calendar" && <Calendar profiles={active} run={run} child={child} source={source}
          capture={startCapture && (() => startCapture("schedule"))} />}
        {currentPage === "universe" && galaxy()}
        {currentPage === "profile" && (selected ? <ProfileView key={selected.id + (focusSubject ?? "") + (addKind ?? "")} profile={selected} run={run}
          child={child} busy={busy} initialSubject={focusSubject} initialKind={addKind} prioritySource={source}
          enterChild={() => void changeSession("child", { profileId: selected.id })} />
          : galaxy())}
        {!child && currentPage === "groups" && <Community session={session} friends={friends} groups={groups} run={run}
          play={(id) => { setTargetQuiz(id); setPage("quizzes"); }} quizzes={quizzes} documents={documents}
          profileId={(selected?.track !== "PRIMARY" ? selected : active.find((item) => item.track !== "PRIMARY"))?.id}
          refreshGroups={refreshGroups} refresh={() => load(session)} joinCode={joinCode} clearJoin={clearJoin} />}
        {currentPage === "quizzes" && <QuizRoom profiles={selected ? [selected, ...active.filter((profile) => profile.id !== selected.id)] : active}
          quizzes={quizzes} history={history} documents={documents} groups={myGroups} child={child} run={run}
          targetQuiz={targetQuiz} consumeTarget={() => setTargetQuiz(null)} capture={startCapture && (() => startCapture("material"))} />}
        {!child && selected && isCollection(currentPage) &&
          <StudyItems key={selected.id + currentPage} collection={currentPage} profile={selected} source={source} documents={documents} run={run}
            busy={busy} scope={location.taskScope} setScope={(scope) => setPage("tasks", scope)}
            heading={activeFamily?.title} tabs={tabs} capture={startCapture}
            quizReady={(id) => { setTargetQuiz(id); navigate("quizzes"); }} />}
        {!child && selected && currentPage === "focus" && <FocusRoom key={selected.id} profile={selected} userId={session.user.id} />}
        {!child && selected && currentPage === "flashcards" && <Flashcards key={selected.id} profile={selected} userId={session.user.id}
          capture={() => openCapture("material")} />}
        {!child && selected && currentPage === "analytics" && <Analytics profile={selected} userId={session.user.id} tabs={tabs} />}
        {!child && !selected && (isCollection(currentPage) || ["focus", "flashcards", "analytics"].includes(currentPage)) &&
          <section className="surface"><h1>Chưa có hồ sơ đang hoạt động</h1><p>Tạo hoặc khôi phục hồ sơ để tiếp tục.</p>
            <Space wrap><Button type="primary" onClick={() => setCreate(true)}>Thêm hồ sơ</Button>
              {!!archived.length && <Button onClick={() => setArchive(true)}>Hồ sơ lưu trữ</Button>}</Space></section>}
        {currentPage === "settings" && <>
          <div className="page-heading settings-heading"><div><h1>Cài đặt</h1><p>{session.user.name}</p></div></div>
          <section className="surface settings-panel">
            <div className="surface-header">
              <div className="settings-detail">
                <span className="settings-icon"><Icon name="settings" /></span>
                <div><h2>Giao diện</h2><p>Chủ đề được ghi nhớ trên trình duyệt này.</p></div>
              </div>
              <div className="theme-choice" role="group" aria-label="Chủ đề giao diện">
                {([["light", "sun", "Sáng"], ["dark", "moon", "Tối"]] as const).map(([value, icon, title]) =>
                  <button type="button" key={value} aria-pressed={mode === value} onClick={() => {
                    if (mode !== value && !chooseMode(value)) void message.error("Không lưu được tùy chọn giao diện.");
                  }}><Icon name={icon} />{title}</button>)}
              </div>
            </div>
          </section>
          {!child && <>
            <section className="surface settings-panel">
              <div className="settings-detail">
                <span className="settings-icon"><Icon name="folder" /></span>
                <div><h2>Dữ liệu chỉ có trên trình duyệt này</h2>
                  <p>Mức ưu tiên P1–P4, Flashcards và lịch sử Tập trung chưa đồng bộ lên tài khoản. Khi đổi máy hoặc xóa dữ liệu trình duyệt, các mục này sẽ không còn.</p></div>
              </div>
            </section>
            <section className="surface settings-panel">
              <div className="surface-header">
                <div className="settings-detail">
                  <span className="settings-icon"><Icon name="book" /></span>
                  <div><h2>Hồ sơ học tập</h2><p>{active.length} hồ sơ đang dùng{archived.length ? ", " + archived.length + " hồ sơ đã lưu trữ" : ""}.</p></div>
                </div>
                <Space wrap>
                  <Button type="primary" onClick={() => setCreate(true)}>Thêm hồ sơ</Button>
                  {!!archived.length && <Button onClick={() => setArchive(true)}>Hồ sơ lưu trữ</Button>}
                </Space>
              </div>
            </section>
          </>}
        </>}
      </main>
    </div>
    {captureOn && currentPage !== "groups" && <button type="button" className="capture-fab" hidden={!!capture} onClick={() => openCapture()}
      onPointerEnter={preloadCapture}><Icon name="camera" /><span>Chụp & tạo</span></button>}
    {dragging && captureOn && !capture && <DropOverlay profileName={selected?.name} />}
    {capture && selected && !child && <CaptureDialog key={capture.key} request={capture} profile={selected} userId={session.user.id} run={run}
      close={() => {
        setCapture(null);
        requestAnimationFrame(() => {
          const back = captureReturn.current;
          if (back?.isConnected && back.getClientRects().length) back.focus();
          else focusContent();
        });
      }} manual={manualEntry} go={(destination) => { setAddKind(undefined); setPage(captureTarget[destination]); }}
      play={(id) => { setTargetQuiz(id); setPage("quizzes"); }} />}
    <CommandPalette open={palette} close={() => setPalette(false)} focusFallback={() => menuTrigger.current?.focus()} commands={commands} />
    <Modal title="Thêm hồ sơ học tập" width={680} open={create && !child} onCancel={() => setCreate(false)} footer={null} destroyOnHidden>
      <LevelPicker allowPrimary={session.user.adult} showName working={busy} onFinish={(choice) => void addProfile(choice)} />
    </Modal>
    <Modal title="Mở chế độ phụ huynh" open={unlock} onCancel={() => setUnlock(false)} footer={null} destroyOnHidden>
      <Form layout="vertical" onFinish={(values) => void changeSession("parent", values)}>
        <Form.Item name="password" label="Mật khẩu phụ huynh" rules={[{ required: true }]}><Input.Password autoComplete="current-password" /></Form.Item>
        <Button type="primary" htmlType="submit" loading={busy}>Mở khóa</Button>
      </Form>
    </Modal>
    <Modal title="Hồ sơ lưu trữ" open={archive} onCancel={() => setArchive(false)} footer={null}>
      {archived.map((profile) => <div className="item-row" key={profile.id}><strong className="item-content">{profile.name}</strong>
        <Button onClick={() => void run(() => api("learning/profiles/" + profile.id, "PATCH", { archived: false }), "Đã khôi phục hồ sơ.")}>Khôi phục</Button>
      </div>)}
    </Modal>
  </div>;
}

export function StudyVerse({ hasSessionCookie }: { hasSessionCookie: boolean }) {
  // Night ("dark") is StudyVerse's default look; Dawn ("light") is opt-in from Cài đặt or the topbar.
  const [stored, save] = useBrowserData<Appearance>("appearance", "light");
  const mode = stored === "light" ? "light" : "dark";
  const theme = useMemo(() => themeFor(mode), [mode]);
  useEffect(() => { document.documentElement.dataset.theme = mode; }, [mode]);
  return <ConfigProvider locale={viVN} theme={theme}><App><Workspace mode={mode} chooseMode={save} hasSessionCookie={hasSessionCookie} /></App></ConfigProvider>;
}
