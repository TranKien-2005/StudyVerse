"use client";

import { useDeferredValue, useId, useState } from "react";
import type { Ref } from "react";
import { Button, Input } from "antd";
import { api } from "../../lib/api";
import type { Run } from "../../lib/api";
import { Icon } from "../../components/study-icon";
import type { Friend, GroupSummary } from "../../lib/model";
import { ChatIcon } from "./chat-icons";
import { initials, preview, shortTime, toneOf } from "./chat-utils";

export function Avatar({ name, seed, size = "md" }: { name: string; seed: string; size?: "sm" | "md" | "lg" }) {
  return <span className="chat-avatar" data-tone={toneOf(seed)} data-size={size} aria-hidden="true">{initials(name)}</span>;
}

/** Decorative orbit for empty states: a chat planet with member moons on a tilted orbit. */
export function OrbitArt({ small = false }: { small?: boolean }) {
  const id = "chat-orbit-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return <div className={"chat-orbit-art" + (small ? " is-small" : "")} aria-hidden="true">
    <svg viewBox="0 0 200 160" focusable="false">
      <defs>
        <linearGradient id={id + "-line"} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" className="stop-a" /><stop offset=".55" className="stop-b" /><stop offset="1" className="stop-c" />
        </linearGradient>
        <radialGradient id={id + "-core"} cx=".34" cy=".3" r=".85">
          <stop offset="0" className="core-a" /><stop offset=".55" className="core-b" /><stop offset="1" className="core-c" />
        </radialGradient>
      </defs>
      <g className="stars">
        <circle cx="22" cy="28" r="1.2" /><circle cx="178" cy="132" r="1" /><circle cx="150" cy="18" r="1.4" /><circle cx="62" cy="142" r="1" />
      </g>
      <ellipse className="ring ring-inner" cx="100" cy="80" rx="58" ry="20" transform="rotate(-14 100 80)" />
      <ellipse className="ring" cx="100" cy="80" rx="86" ry="30" transform="rotate(-14 100 80)" stroke={"url(#" + id + "-line)"} />
      <circle className="core" cx="100" cy="80" r="27" fill={"url(#" + id + "-core)"} />
      <circle className="moon-mint" cx="168.6" cy="47.4" r="7" />
      <circle className="moon-peach" cx="24.1" cy="109.6" r="6" />
      <circle className="moon-pink" cx="135.3" cy="100.3" r="4.5" />
      <circle className="moon-sky" cx="51.1" cy="80.4" r="3.5" />
    </svg>
    <ChatIcon name="chat" size={small ? 20 : 26} />
  </div>;
}

export function ChatList({ userId, groups, friends, selected, select, create, run, headingRef }: {
  userId: string; groups: GroupSummary[]; friends: Friend[]; selected?: string;
  select: (id: string, trigger: HTMLButtonElement) => void; create: () => void; run: Run;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const [tab, setTab] = useState<"groups" | "friends">("groups");
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query.trim().toLocaleLowerCase("vi-VN"));
  const joined = groups.filter((group) => group.ownerId === userId || group.members[0]?.accepted);
  const invites = groups.filter((group) => group.ownerId !== userId && !group.members[0]?.accepted);
  const shown = deferred ? joined.filter((group) => group.name.toLocaleLowerCase("vi-VN").includes(deferred)) : joined;
  const incoming = friends.filter((friend) => friend.incoming && !friend.accepted).length;

  return <section className="chat-list" aria-label="Danh sách nhóm chat">
    <header className="chat-list-head">
      <h1 ref={headingRef} tabIndex={-1}>Nhóm chat</h1>
      <button type="button" className="chat-new" onClick={create}><Icon name="plus" />Nhóm mới</button>
    </header>
    <div className="chat-tabs" role="tablist" aria-label="Nhóm và bạn bè" onKeyDown={(event) => {
      const { key } = event;
      if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
      const next = key === "Home" ? "groups" : key === "End" || tab === "groups" ? "friends" : "groups";
      event.preventDefault();
      setTab(next);
      event.currentTarget.querySelector<HTMLButtonElement>("#chat-tab-" + next)?.focus();
    }}>
      <button type="button" role="tab" id="chat-tab-groups" aria-selected={tab === "groups"} aria-controls="chat-panel-groups"
        tabIndex={tab === "groups" ? 0 : -1} onClick={() => setTab("groups")}>Nhóm{invites.length ? <span className="chat-count">{invites.length}</span> : null}</button>
      <button type="button" role="tab" id="chat-tab-friends" aria-selected={tab === "friends"} aria-controls="chat-panel-friends"
        tabIndex={tab === "friends" ? 0 : -1} onClick={() => setTab("friends")}>Bạn bè{incoming ? <span className="chat-count">{incoming}</span> : null}</button>
    </div>
    <div className="chat-list-body" role="tabpanel" id="chat-panel-groups" aria-labelledby="chat-tab-groups" hidden={tab !== "groups"}>
      <label className="chat-search">
        <ChatIcon name="search" size={18} />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
          name="group-search" placeholder="Tìm nhóm…" aria-label="Tìm nhóm" autoComplete="off" />
      </label>
      {invites.length > 0 && <div className="chat-invites">
        <h2>Lời mời vào nhóm</h2>
        {invites.map((group) => <div className="chat-invite" key={group.id}>
          <Avatar name={group.name} seed={group.id} size="sm" />
          <strong>{group.name}</strong>
          <div className="chat-invite-actions">
            <Button size="small" type="primary" onClick={() => void run(() =>
              api("community/groups/" + group.id + "/invite", "PATCH", { action: "accept" }), "Đã tham gia nhóm.")}>Tham gia</Button>
            <Button size="small" onClick={() => void run(() =>
              api("community/groups/" + group.id + "/invite", "PATCH", { action: "decline" }))}>Từ chối</Button>
          </div>
        </div>)}
      </div>}
      {!joined.length ? <div className="chat-empty-list">
        <OrbitArt small />
        <p>Chưa có nhóm nào. Tạo nhóm cho lớp hoặc nhóm ôn thi, rồi gửi link mời cho bạn bè.</p>
        <Button type="primary" onClick={create}>Tạo nhóm đầu tiên</Button>
      </div> : !shown.length ? <p className="chat-empty-list">Không có nhóm nào khớp “{query.trim()}”.</p>
        : <ul className="chat-rooms">
          {shown.map((group) => {
            const unread = group.id === selected ? 0 : group.unread || 0;
            const last = group.lastMessage ?? null;
            return <li key={group.id}>
              <button type="button" className="chat-room" aria-current={group.id === selected ? "true" : undefined}
                onClick={(event) => select(group.id, event.currentTarget)}>
                <Avatar name={group.name} seed={group.id} />
                <span className="chat-room-text">
                  <span className="chat-room-top">
                    <strong>{group.name}</strong>
                    {last && <time dateTime={last.createdAt}>{shortTime(last.createdAt)}</time>}
                  </span>
                  <span className="chat-room-bottom">
                    <span className={"chat-room-preview" + (unread ? " unread" : "")}>
                      {preview(last, last?.authorId === userId)}
                    </span>
                    {unread > 0 && <span className="chat-badge" aria-label={unread + " tin chưa đọc"}>{unread > 99 ? "99+" : unread}</span>}
                  </span>
                </span>
              </button>
            </li>;
          })}
        </ul>}
    </div>
    <div className="chat-list-body" role="tabpanel" id="chat-panel-friends" aria-labelledby="chat-tab-friends" hidden={tab !== "friends"}>
      {tab === "friends" && <Friends friends={friends} run={run} />}
    </div>
  </section>;
}

function Friends({ friends, run }: { friends: Friend[]; run: Run }) {
  const [handle, setHandle] = useState("");
  const incoming = friends.filter((friend) => friend.incoming && !friend.accepted);
  const accepted = friends.filter((friend) => friend.accepted);
  const sent = friends.filter((friend) => !friend.incoming && !friend.accepted);
  const respond = (pair: string, action: "accept" | "decline") =>
    void run(() => api("community/friends", "PATCH", { pair, action }), action === "accept" ? "Đã kết bạn." : undefined);

  return <>
    <form className="chat-add-friend" onSubmit={async (event) => {
      event.preventDefault();
      const value = handle.trim().replace(/^@/, "");
      if (!value) return;
      if (await run(() => api("community/friends", "POST", { handle: value }), "Đã gửi lời mời nếu chưa có kết nối.")) setHandle("");
    }}>
      <Input value={handle} onChange={(event) => setHandle(event.target.value)} aria-label="Tên tài khoản của bạn bè"
        placeholder="Tên tài khoản, ví dụ minhanh" autoComplete="off" spellCheck={false} />
      <Button htmlType="submit" icon={<ChatIcon name="invite" size={18} />} disabled={!handle.trim()}>Kết bạn</Button>
    </form>
    {incoming.length > 0 && <div className="chat-friend-group">
      <h2>Lời mời kết bạn</h2>
      {incoming.map((friend) => <div className="chat-person" key={friend.pair}>
        <Avatar name={friend.person.displayName} seed={friend.person.id} size="sm" />
        <span className="chat-person-name"><strong>{friend.person.displayName}</strong><small>@{friend.person.handle}</small></span>
        <Button size="small" type="primary" onClick={() => respond(friend.pair, "accept")}>Chấp nhận</Button>
        <Button size="small" onClick={() => respond(friend.pair, "decline")}>Từ chối</Button>
      </div>)}
    </div>}
    <div className="chat-friend-group">
      <h2>Bạn bè{accepted.length ? " (" + accepted.length + ")" : ""}</h2>
      {!accepted.length && <p className="chat-muted">Kết bạn để mời nhau vào nhóm nhanh hơn. Ai có link mời cũng vào nhóm được.</p>}
      {accepted.map((friend) => <div className="chat-person" key={friend.pair}>
        <Avatar name={friend.person.displayName} seed={friend.person.id} size="sm" />
        <span className="chat-person-name"><strong>{friend.person.displayName}</strong><small>@{friend.person.handle}</small></span>
      </div>)}
    </div>
    {sent.length > 0 && <div className="chat-friend-group">
      <h2>Đã gửi lời mời</h2>
      {sent.map((friend) => <div className="chat-person" key={friend.pair}>
        <Avatar name={friend.person.displayName} seed={friend.person.id} size="sm" />
        <span className="chat-person-name"><strong>{friend.person.displayName}</strong><small>@{friend.person.handle}</small></span>
        <small className="chat-muted">Đang chờ</small>
      </div>)}
    </div>}
  </>;
}
