"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { App, Button, Drawer, Form, Input, Modal, Select, Spin } from "antd";
import { api, messageOf } from "../../lib/api";
import type { Run } from "../../lib/api";
import type { DocumentSummary, Friend, Group, GroupSummary, JoinPreview, Quiz, Session } from "../../lib/model";
import { Icon } from "../../components/study-icon";
import { ChatIcon } from "./chat-icons";
import { ChatInfo } from "./chat-info";
import { Avatar, ChatList, OrbitArt } from "./chat-list";
import { ChatThread } from "./chat-thread";
import "./community.css";

const groupsPollMs = 15000;

function useMediaMatch(query: string) {
  const subscribe = useCallback((change: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

export type CommunityProps = {
  session: Session; friends: Friend[]; groups: GroupSummary[]; run: Run; play: (quizId: string) => void;
  /** Quizzes and documents of the signed-in user, used by the composer. */
  quizzes: Quiz[]; documents: DocumentSummary[];
  /** Profile that owns quizzes made with "Tạo đề bằng AI". */
  profileId?: string;
  /** Reloads only the group list (used by polling and after reading a group). */
  refreshGroups: () => Promise<void>;
  /** Reloads workspace data (quizzes, documents, groups, friends). */
  refresh: () => Promise<void>;
  /** Invite code from `/?view=groups&join=<code>`; cleared with `clearJoin`. */
  joinCode?: string; clearJoin: () => void;
};

export function Community({ session, friends, groups, run, play, quizzes, documents, profileId,
  refreshGroups, refresh, joinCode, clearJoin }: CommunityProps) {
  const { message } = App.useApp();
  const userId = session.user.id;
  const phone = useMediaMatch("(max-width: 768px)");
  const inlineInfo = useMediaMatch("(min-width: 1280px)");
  const listHeading = useRef<HTMLHeadingElement>(null);
  const drawerHeading = useRef<HTMLSpanElement>(null);
  const roomTrigger = useRef<HTMLButtonElement>(null);
  const hadSelection = useRef(false);
  const [groupId, setGroupId] = useState<string>();
  const [detail, setDetail] = useState<Group>();
  const [detailTick, setDetailTick] = useState(0);
  const [infoOpen, setInfoOpen] = useState(true);
  const [infoDrawer, setInfoDrawer] = useState(false);
  const [creating, setCreating] = useState(false);
  const [justCreated, setJustCreated] = useState<string>();
  const accessible = groups.filter((group) => group.ownerId === userId || group.members[0]?.accepted);
  const current = accessible.find((group) => group.id === groupId);
  const selected = current?.id;
  const currentDetail = detail?.id === selected ? detail : undefined;

  useEffect(() => {
    if (phone && !selected && hadSelection.current) {
      const trigger = roomTrigger.current;
      (trigger?.isConnected ? trigger : listHeading.current)?.focus();
    }
    hadSelection.current = Boolean(selected);
  }, [phone, selected]);

  const pollGroups = useEffectEvent(() => {
    if (document.visibilityState === "visible") void refreshGroups().catch(() => undefined);
  });
  useEffect(() => {
    const timer = window.setInterval(pollGroups, groupsPollMs);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selected) return;
    let open = true;
    api<Group>("community/groups/" + selected).then((value) => { if (open) setDetail(value); })
      .catch((err) => { if (open) void message.error(messageOf(err)); });
    return () => { open = false; };
  }, [selected, detailTick, message]);

  const reloadDetail = useCallback(() => setDetailTick((tick) => tick + 1), []);
  const select = (id: string, trigger?: HTMLButtonElement) => {
    roomTrigger.current = trigger ?? null;
    setGroupId(id);
    setInfoDrawer(false);
    if (id !== justCreated) setJustCreated(undefined);
  };
  const back = () => { setGroupId(undefined); setInfoDrawer(false); };
  const toggleInfo = () => inlineInfo ? setInfoOpen((open) => !open) : setInfoDrawer((open) => !open);
  const info = current && <ChatInfo key={current.id} group={current} detail={currentDetail} userId={userId} friends={friends} run={run}
    play={play} reload={reloadDetail} highlightInvite={justCreated === current.id}
    setInviteCode={(code) => setDetail((value) => value && value.id === current.id ? { ...value, inviteCode: code } : value)}
    left={back} />;

  return <div className="chat-shell" data-open={selected ? "true" : undefined} data-info={current && infoOpen && inlineInfo ? "true" : undefined}>
    <ChatList userId={userId} groups={groups} friends={friends} selected={selected} headingRef={listHeading}
      select={select} create={() => setCreating(true)} run={run} />
    {current ? <ChatThread key={current.id} group={current} detail={currentDetail} userId={userId} profileId={profileId}
      quizzes={quizzes} documents={documents} mobile={phone} infoOpen={inlineInfo ? infoOpen : infoDrawer}
      back={back} toggleInfo={toggleInfo} play={play} refresh={refresh}
      changed={reloadDetail} read={() => void refreshGroups().catch(() => undefined)} />
      : <Welcome first={!accessible.length} create={() => setCreating(true)} />}
    {inlineInfo && infoOpen && current && <aside className="chat-info-pane" aria-label="Thông tin nhóm">{info}</aside>}
    <Drawer title={<span ref={drawerHeading} tabIndex={-1}>Thông tin nhóm</span>}
      placement="right" size="min(340px, 100vw)" open={!inlineInfo && infoDrawer && Boolean(current)}
      styles={{ body: { padding: 0, overscrollBehavior: "contain" } }} onClose={() => setInfoDrawer(false)}
      afterOpenChange={(open) => {
        const heading = drawerHeading.current;
        if (open && heading && !heading.closest('[role="dialog"]')?.contains(document.activeElement)) {
          heading.focus({ preventScroll: true });
        }
      }}
      destroyOnHidden>{!inlineInfo && info}</Drawer>

    <CreateGroup open={creating} friends={friends} close={() => setCreating(false)} created={async (id) => {
      setCreating(false);
      await refreshGroups().catch(() => undefined);
      select(id);
      setJustCreated(id);
      if (inlineInfo) setInfoOpen(true); else setInfoDrawer(true);
    }} />
    {joinCode && <JoinGroup code={joinCode} close={clearJoin} joined={async (id) => {
      clearJoin();
      await refreshGroups().catch(() => undefined);
      select(id);
    }} />}
  </div>;
}

/** Thread column when no group is open: orbit art, one line of value and the create action. */
function Welcome({ first, create }: { first: boolean; create: () => void }) {
  return <section className="chat-thread chat-welcome" aria-labelledby="chat-welcome-title">
    <OrbitArt />
    <h2 id="chat-welcome-title">{first ? "Học cùng nhau, gọn trong một nhóm" : "Chọn một nhóm để trò chuyện"}</h2>
    <p>{first ? "Tạo nhóm cho lớp hoặc nhóm ôn thi, rồi gửi link mời. Tin nhắn, tài liệu, việc được giao và lịch ôn nằm chung một chỗ."
      : "Nhắn tin, gửi tài liệu, giao việc và cùng làm đề với bạn bè."}</p>
    {first && <ul className="chat-welcome-points">
      <li><Icon name="spark" />Tạo đề từ tài liệu bằng AI</li>
      <li><ChatIcon name="task" size={16} />Giao việc có hạn</li>
      <li><ChatIcon name="event" size={16} />Hẹn lịch ôn nhóm</li>
    </ul>}
    <Button type="primary" icon={<Icon name="plus" />} onClick={create}>{first ? "Tạo nhóm đầu tiên" : "Tạo nhóm mới"}</Button>
    {first && <p className="chat-welcome-note">Có link mời? Mở link đó là vào nhóm ngay.</p>}
  </section>;
}

function CreateGroup({ open, friends, close, created }: {
  open: boolean; friends: Friend[]; close: () => void; created: (id: string) => Promise<void>;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ name: string; description?: string; memberIds?: string[] }>();
  const [saving, setSaving] = useState(false);
  const accepted = friends.filter((friend) => friend.accepted);
  return <Modal title="Tạo nhóm chat" open={open} onCancel={close} okText="Tạo nhóm" cancelText="Hủy" confirmLoading={saving}
    onOk={() => form.submit()} destroyOnHidden>
    <Form form={form} layout="vertical" requiredMark={false} onFinish={async (values) => {
      setSaving(true);
      try {
        const group = await api<{ id: string }>("community/groups", "POST", {
          name: values.name.trim(), description: values.description?.trim() || undefined,
          memberIds: values.memberIds?.length ? values.memberIds : undefined,
        });
        void message.success("Đã tạo nhóm. Gửi link mời để bạn bè vào cùng.");
        await created(group.id);
      } catch (err) {
        void message.error(messageOf(err), 5);
      } finally {
        setSaving(false);
      }
    }}>
      <Form.Item name="name" label="Tên nhóm" rules={[{ required: true, whitespace: true, message: "Đặt tên cho nhóm." }]}>
        <Input maxLength={100} placeholder="Ví dụ: Ôn thi Toán 12A1" autoFocus />
      </Form.Item>
      <Form.Item name="memberIds" label="Mời bạn bè (tùy chọn)"
        extra={accepted.length ? "Bạn cũng có thể gửi link mời sau khi tạo." : "Chưa có bạn bè. Sau khi tạo, gửi link mời cho bất kỳ ai."}>
        <Select mode="multiple" allowClear disabled={!accepted.length} placeholder="Chọn bạn bè" showSearch={{ optionFilterProp: "label" }}
          options={accepted.map((friend) => ({ value: friend.person.id, label: friend.person.displayName }))} />
      </Form.Item>
      <Form.Item name="description" label="Mô tả (tùy chọn)"><Input maxLength={500} placeholder="Nhóm dùng để làm gì" /></Form.Item>
    </Form>
  </Modal>;
}

function JoinGroup({ code, close, joined }: { code: string; close: () => void; joined: (id: string) => Promise<void> }) {
  const { message } = App.useApp();
  const [state, setState] = useState<{ code: string; group?: JoinPreview; error?: string }>({ code });
  const [joining, setJoining] = useState(false);
  useEffect(() => {
    let open = true;
    api<JoinPreview>("community/join/" + encodeURIComponent(code))
      .then((group) => { if (open) setState({ code, group }); })
      .catch((err) => { if (open) setState({ code, error: messageOf(err) }); });
    return () => { open = false; };
  }, [code]);
  const loaded = state.code === code ? state : { code };
  const group = loaded.group;

  return <Modal title="Lời mời vào nhóm" open onCancel={close} destroyOnHidden footer={group ? [
    <Button key="cancel" onClick={close}>Để sau</Button>,
    group.joined ? <Button key="open" type="primary" onClick={() => void joined(group.id)}>Mở nhóm</Button>
      : <Button key="join" type="primary" loading={joining} onClick={async () => {
        setJoining(true);
        try {
          await api("community/join/" + encodeURIComponent(code), "POST");
          void message.success("Đã tham gia " + group.name + ".");
          await joined(group.id);
        } catch (err) {
          void message.error(messageOf(err), 5);
        } finally {
          setJoining(false);
        }
      }}>Tham gia nhóm</Button>,
  ] : [<Button key="close" onClick={close}>Đóng</Button>]}>
    {loaded.error ? <p>{loaded.error} Link có thể đã được chủ nhóm đổi, hãy xin link mới.</p>
      : !group ? <div className="chat-info-state"><Spin aria-label="Đang kiểm tra link mời" /></div>
        : <div className="chat-join">
          <Avatar name={group.name} seed={group.id} size="lg" />
          <div><strong>{group.name}</strong><p className="chat-muted">{group.memberCount} thành viên
            {group.joined ? ". Bạn đã ở trong nhóm này." : ". Tham gia để xem tin nhắn, tệp và đề của nhóm."}</p></div>
        </div>}
  </Modal>;
}
