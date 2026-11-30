"use client";

import { useState } from "react";
import { App, Button, Form, Input, Modal, Select, Spin } from "antd";
import { api, messageOf } from "../../lib/api";
import type { Run } from "../../lib/api";
import { Icon } from "../../components/study-icon";
import type { Friend, Group, GroupSummary } from "../../lib/model";
import { ChatIcon } from "./chat-icons";
import { Avatar } from "./chat-list";
import { fileSize, plainDate } from "./chat-utils";

export function inviteUrl(code: string) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return origin + "/?view=groups&join=" + encodeURIComponent(code);
}

export function ChatInfo({ group, detail, userId, friends, run, play, reload, setInviteCode, left, highlightInvite }: {
  group: GroupSummary; detail?: Group; userId: string; friends: Friend[]; run: Run;
  play: (quizId: string) => void; reload: () => void; setInviteCode: (code: string) => void;
  left: () => void; highlightInvite: boolean;
}) {
  const { message, modal } = App.useApp();
  const [editing, setEditing] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [form] = Form.useForm<{ name: string; description?: string }>();
  const owner = group.ownerId === userId;

  if (!detail) return <div className="chat-info-state"><Spin aria-label="Đang tải thông tin nhóm" /></div>;
  const names = new Map(detail.people.map((person) => [person.id, person]));
  const joined = detail.members.filter((member) => member.accepted);
  const pending = detail.members.filter((member) => !member.accepted);
  const invitable = friends.filter((friend) => friend.accepted && friend.person.id !== detail.ownerId
    && !detail.members.some((member) => member.userId === friend.person.id));
  const openTasks = detail.entries.filter((entry) => entry.kind === "TASK" && !entry.done);
  const link = detail.inviteCode ? inviteUrl(detail.inviteCode) : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      void message.success("Đã sao chép link mời.");
    } catch {
      void message.info("Trình duyệt chặn sao chép. Hãy chọn link và sao chép thủ công.");
    }
  };
  const rotate = () => modal.confirm({
    title: "Đổi link mời?", content: "Link cũ sẽ ngừng hoạt động. Người đã vào nhóm vẫn ở lại.",
    okText: "Đổi link", cancelText: "Hủy",
    onOk: async () => {
      setRotating(true);
      try {
        const result = await api<{ inviteCode: string }>("community/groups/" + group.id + "/invite-link", "POST");
        setInviteCode(result.inviteCode);
        void message.success("Đã tạo link mời mới.");
      } catch (err) {
        void message.error(messageOf(err), 5);
      } finally {
        setRotating(false);
      }
    },
  });
  const removeMember = (memberId: string, name: string) => modal.confirm({
    title: "Gỡ " + name + " khỏi nhóm?", content: "Việc đang giao cho bạn ấy sẽ chuyển về cả nhóm.",
    okText: "Gỡ khỏi nhóm", cancelText: "Hủy", okButtonProps: { danger: true },
    onOk: async () => { if (await run(() => api("community/groups/" + group.id + "/members/" + memberId, "DELETE"), "Đã gỡ " + name + ".")) reload(); },
  });
  const leave = () => modal.confirm({
    title: "Rời " + group.name + "?", content: "Bạn sẽ không nhận tin của nhóm nữa. Có link mời thì vào lại được.",
    okText: "Rời nhóm", cancelText: "Ở lại", okButtonProps: { danger: true },
    onOk: async () => { if (await run(() => api("community/groups/" + group.id + "/leave", "POST"), "Đã rời nhóm.")) left(); },
  });

  return <div className="chat-info">
    <header className="chat-info-head">
      <Avatar name={detail.name} seed={detail.id} size="lg" />
      <p className="chat-info-title">{detail.name}</p>
      {detail.description && <p>{detail.description}</p>}
      {owner && <Button size="small" icon={<ChatIcon name="edit" size={16} />} onClick={() => {
        form.setFieldsValue({ name: detail.name, description: detail.description });
        setEditing(true);
      }}>Sửa tên và mô tả</Button>}
    </header>

    <section className="chat-info-section" data-highlight={highlightInvite || undefined} aria-labelledby="chat-info-invite">
      <h3 id="chat-info-invite"><ChatIcon name="link" size={18} />Link mời</h3>
      {link ? <>
        <p className="chat-muted">Ai có link và có tài khoản StudyVerse đều vào nhóm được ngay.</p>
        <input className="chat-link" readOnly value={link} aria-label="Link mời vào nhóm" onFocus={(event) => event.currentTarget.select()} />
        <div className="chat-info-actions">
          <Button type="primary" icon={<ChatIcon name="copy" size={16} />} onClick={() => void copy()}>Sao chép link</Button>
          {owner && <Button icon={<ChatIcon name="refresh" size={16} />} loading={rotating} onClick={rotate}>Đổi link</Button>}
        </div>
      </> : <>
        <p className="chat-muted">Nhóm chưa có link mời.</p>
        {owner && <Button icon={<ChatIcon name="refresh" size={16} />} loading={rotating} onClick={rotate}>Tạo link mời</Button>}
      </>}
    </section>

    <section className="chat-info-section" aria-labelledby="chat-info-members">
      <h3 id="chat-info-members"><Icon name="people" />Thành viên ({joined.length + 1})</h3>
      <ul className="chat-members">
        {[{ userId: detail.ownerId, accepted: true }, ...joined, ...pending].map((member) => {
          const person = names.get(member.userId);
          const name = person?.displayName ?? "Thành viên";
          const role = member.userId === detail.ownerId ? "Chủ nhóm" : member.accepted ? "" : "Đang chờ";
          return <li key={member.userId} className="chat-person">
            <Avatar name={name} seed={member.userId} size="sm" />
            <span className="chat-person-name"><strong>{name}{member.userId === userId ? " (bạn)" : ""}</strong>
              {person && <small>@{person.handle}{role ? ", " + role.toLocaleLowerCase("vi-VN") : ""}</small>}</span>
            {owner && member.userId !== detail.ownerId && <button type="button" className="chat-icon-button"
              aria-label={"Gỡ " + name + " khỏi nhóm"} onClick={() => removeMember(member.userId, name)}><ChatIcon name="remove" size={18} /></button>}
          </li>;
        })}
      </ul>
      {owner && invitable.length > 0 && <Select className="chat-invite-select" aria-label="Mời bạn bè vào nhóm" placeholder="Mời bạn bè vào nhóm"
        value={null} showSearch={{ optionFilterProp: "label" }}
        options={invitable.map((friend) => ({ value: friend.person.id, label: friend.person.displayName }))}
        onSelect={(memberId) => {
          if (memberId) void run(() => api("community/groups/" + group.id + "/invite", "POST", { userId: memberId }),
            "Đã gửi lời mời vào nhóm.").then((ok) => { if (ok) reload(); });
        }} />}
    </section>

    <section className="chat-info-section" aria-labelledby="chat-info-tasks">
      <h3 id="chat-info-tasks"><ChatIcon name="task" size={18} />Việc đang mở ({openTasks.length})</h3>
      {!openTasks.length ? <p className="chat-muted">Không có việc nào đang chờ.</p> : <ul className="chat-info-list">
        {openTasks.map((entry) => <li key={entry.id}><strong>{entry.title}</strong>
          <small>{entry.assigneeId ? names.get(entry.assigneeId)?.displayName ?? "Thành viên" : "Cả nhóm"}
            {entry.date ? ", hạn " + plainDate(entry.date) : ""}</small></li>)}
      </ul>}
    </section>

    <section className="chat-info-section" aria-labelledby="chat-info-shared">
      <h3 id="chat-info-shared"><Icon name="folder" />Tệp và đề đã chia sẻ</h3>
      {!detail.documents.length && !detail.quizzes.length ? <p className="chat-muted">Gửi tệp hoặc đề trong cuộc trò chuyện, chúng sẽ được gom ở đây.</p>
        : <ul className="chat-info-list">
          {detail.quizzes.map(({ quiz }) => <li key={quiz.id} className="chat-shared">
            <span><Icon name="quiz" /><strong>{quiz.title}</strong></span>
            <Button size="small" onClick={() => play(quiz.id)}>Làm bài</Button></li>)}
          {detail.documents.map(({ document }) => <li key={document.id} className="chat-shared">
            <span><ChatIcon name="file" size={18} /><strong>{document.name}</strong><small>{fileSize(document.size)}</small></span>
            <a className="chat-card-button" href={"/api/documents/" + document.id} download aria-label={"Tải " + document.name}>
              <ChatIcon name="download" size={18} /></a></li>)}
        </ul>}
    </section>

    {!owner && <section className="chat-info-section">
      <Button danger block icon={<ChatIcon name="leave" size={18} />} onClick={leave}>Rời nhóm</Button>
    </section>}

    <Modal title="Sửa thông tin nhóm" open={editing} onCancel={() => setEditing(false)} okText="Lưu" cancelText="Hủy"
      onOk={() => form.submit()} destroyOnHidden>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={async (values) => {
        if (await run(() => api("community/groups/" + group.id, "PATCH", {
          name: values.name.trim(), description: values.description?.trim() ?? "",
        }), "Đã lưu thông tin nhóm.")) { setEditing(false); reload(); }
      }}>
        <Form.Item name="name" label="Tên nhóm" rules={[{ required: true, whitespace: true, message: "Nhập tên nhóm." }]}>
          <Input maxLength={100} />
        </Form.Item>
        <Form.Item name="description" label="Mô tả"><Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} maxLength={500} /></Form.Item>
      </Form>
    </Modal>
  </div>;
}
