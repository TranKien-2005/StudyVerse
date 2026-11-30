"use client";

import { useDeferredValue, useState } from "react";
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

export function ChatList({ userId, groups, friends, selected, select, create, run }: {
  userId: string; userName: string; groups: GroupSummary[]; friends: Friend[]; selected?: string;
  select: (id: string) => void; create: () => void; run: Run;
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
      <h1>Nhóm chat</h1>
      <Button type="primary" icon={<Icon name="plus" />} onClick={create}>Nhóm mới</Button>
    </header>
    <div className="chat-tabs" role="tablist" aria-label="Nhóm và bạn bè">
      <button type="button" role="tab" id="chat-tab-groups" aria-selected={tab === "groups"} aria-controls="chat-panel-groups"
        onClick={() => setTab("groups")}>Nhóm{invites.length ? <span className="chat-count">{invites.length}</span> : null}</button>
      <button type="button" role="tab" id="chat-tab-friends" aria-selected={tab === "friends"} aria-controls="chat-panel-friends"
        onClick={() => setTab("friends")}>Bạn bè{incoming ? <span className="chat-count">{incoming}</span> : null}</button>
    </div>
    {tab === "groups" ? <div className="chat-list-body" role="tabpanel" id="chat-panel-groups" aria-labelledby="chat-tab-groups">
      <label className="chat-search">
        <ChatIcon name="search" size={18} />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
          placeholder="Tìm nhóm" aria-label="Tìm nhóm" autoComplete="off" />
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
        <p>Chưa có nhóm nào. Tạo nhóm cho lớp hoặc nhóm ôn thi, rồi gửi link mời cho bạn bè.</p>
        <Button onClick={create}>Tạo nhóm đầu tiên</Button>
      </div> : !shown.length ? <p className="chat-empty-list">Không có nhóm nào khớp “{query.trim()}”.</p>
        : <ul className="chat-rooms">
          {shown.map((group) => {
            const unread = group.id === selected ? 0 : group.unread || 0;
            const last = group.lastMessage ?? null;
            return <li key={group.id}>
              <button type="button" className="chat-room" aria-current={group.id === selected ? "true" : undefined}
                onClick={() => select(group.id)}>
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
    </div> : <Friends friends={friends} run={run} />}
  </section>;
}

function Friends({ friends, run }: { friends: Friend[]; run: Run }) {
  const [handle, setHandle] = useState("");
  const incoming = friends.filter((friend) => friend.incoming && !friend.accepted);
  const accepted = friends.filter((friend) => friend.accepted);
  const sent = friends.filter((friend) => !friend.incoming && !friend.accepted);
  const respond = (pair: string, action: "accept" | "decline") =>
    void run(() => api("community/friends", "PATCH", { pair, action }), action === "accept" ? "Đã kết bạn." : undefined);

  return <div className="chat-list-body" role="tabpanel" id="chat-panel-friends" aria-labelledby="chat-tab-friends">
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
  </div>;
}
