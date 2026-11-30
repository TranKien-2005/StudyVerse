"use client";

import { useCallback, useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { App, Button, Drawer, Form, Input, Modal, Select, Spin } from "antd";
import { api, messageOf } from "../../lib/api";
import type { Run } from "../../lib/api";
import type { DocumentSummary, Friend, Group, GroupSummary, JoinPreview, Quiz, Session } from "../../lib/model";
import { ChatIcon } from "./chat-icons";
import { ChatInfo } from "./chat-info";
import { Avatar, ChatList } from "./chat-list";
import { ChatThread } from "./chat-thread";
import "./community.css";

const groupsPollMs = 15000;
const phoneQuery = "(max-width: 768px)";
const subscribePhone = (change: () => void) => {
  const query = window.matchMedia(phoneQuery);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
};
const usePhone = () => useSyncExternalStore(subscribePhone, () => window.matchMedia(phoneQuery).matches, () => false);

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
  const phone = usePhone();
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
  const select = (id: string) => {
    setGroupId(id);
    setInfoDrawer(false);
    if (id !== justCreated) setJustCreated(undefined);
  };
  const toggleInfo = () => phone ? setInfoDrawer((open) => !open) : setInfoOpen((open) => !open);
  const info = current && <ChatInfo key={current.id} group={current} detail={currentDetail} userId={userId} friends={friends} run={run}
    play={play} reload={reloadDetail} highlightInvite={justCreated === current.id}
    setInviteCode={(code) => setDetail((value) => value && value.id === current.id ? { ...value, inviteCode: code } : value)}
    left={() => { setGroupId(undefined); setInfoDrawer(false); }} />;

  return <div className="chat-shell" data-open={selected ? "true" : undefined} data-info={infoOpen && !phone ? "true" : undefined}>
    <ChatList userId={userId} userName={session.user.name} groups={groups} friends={friends} selected={selected}
      select={select} create={() => setCreating(true)} run={run} />
    {current ? <ChatThread key={current.id} group={current} detail={currentDetail} userId={userId} profileId={profileId}
      quizzes={quizzes} documents={documents} mobile={phone} infoOpen={phone ? infoDrawer : infoOpen}
      back={() => setGroupId(undefined)} toggleInfo={toggleInfo} play={play} refresh={refresh}
      changed={reloadDetail} read={() => void refreshGroups().catch(() => undefined)} />
      : <section className="chat-thread chat-welcome" aria-label="Chưa chọn nhóm">
        <div className="chat-welcome-art" aria-hidden="true"><ChatIcon name="chat" size={36} /></div>
        <h2>Chọn một nhóm để trò chuyện</h2>
        <p>Nhắn tin, gửi tài liệu, giao việc và cùng làm đề trong một chỗ.</p>
        <Button type="primary" onClick={() => setCreating(true)}>Tạo nhóm mới</Button>
      </section>}
    {current && !phone && infoOpen && <aside className="chat-info-pane" aria-label="Thông tin nhóm">{info}</aside>}
    <Drawer title="Thông tin nhóm" placement="right" size={340} open={phone && infoDrawer && Boolean(current)}
      onClose={() => setInfoDrawer(false)} destroyOnHidden>{phone && info}</Drawer>

    <CreateGroup open={creating} friends={friends} close={() => setCreating(false)} created={async (id) => {
      setCreating(false);
      await refreshGroups().catch(() => undefined);
      setGroupId(id);
      setJustCreated(id);
      if (phone) setInfoDrawer(true); else setInfoOpen(true);
    }} />
    {joinCode && <JoinGroup code={joinCode} close={clearJoin} joined={async (id) => {
      clearJoin();
      await refreshGroups().catch(() => undefined);
      setGroupId(id);
    }} />}
  </div>;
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
