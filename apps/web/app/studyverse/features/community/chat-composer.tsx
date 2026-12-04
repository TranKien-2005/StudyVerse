"use client";

import { useRef, useState } from "react";
import type { Ref } from "react";
import { Button, Dropdown, Form, Input, Modal, Select } from "antd";
import type { GetRef, MenuProps } from "antd";
import { Icon } from "../../components/study-icon";
import type { DocumentSummary, Person, Quiz } from "../../lib/model";
import { ChatIcon } from "./chat-icons";
import { fileSize } from "./chat-utils";

export type EntryInput = { kind: "TASK" | "EVENT"; title: string; details?: string; date?: string; assigneeId?: string };
export type ReplyDraft = { id: string; body: string; authorName: string };

export function Composer({ groupName, owner, people, quizzes, documents, inputRef, reply, clearReply, sendText, sendFiles,
  shareDocument, shareQuiz, createEntry }: {
  groupName: string; owner: boolean; people: Person[]; quizzes: Quiz[]; documents: DocumentSummary[];
  inputRef: Ref<GetRef<typeof Input.TextArea>>; reply: ReplyDraft | null; clearReply: () => void;
  sendText: (body: string) => void; sendFiles: (files: File[]) => void;
  shareDocument: (document: DocumentSummary) => void; shareQuiz: (quiz: Pick<Quiz, "id" | "title">) => void;
  createEntry: (entry: EntryInput) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [picker, setPicker] = useState<"quiz" | "document" | null>(null);
  const [entryKind, setEntryKind] = useState<EntryInput["kind"] | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [form] = Form.useForm<EntryInput>();
  const shareable = quizzes.filter((quiz) => quiz.editable && quiz.approved);

  const submit = () => {
    const body = text.trim();
    if (!body) return;
    sendText(body);
    setText("");
  };
  const items: MenuProps["items"] = [
    { key: "file", icon: <ChatIcon name="attach" size={18} />, label: "Gửi tệp từ máy" },
    ...(documents.length ? [{ key: "document", icon: <Icon name="folder" />, label: "Gửi tài liệu đã lưu" }] : []),
    { key: "quiz", icon: <Icon name="quiz" />, label: "Chia sẻ đề" },
    ...(owner ? [{ key: "task", icon: <ChatIcon name="task" size={18} />, label: "Giao việc" }] : []),
    { key: "event", icon: <ChatIcon name="event" size={18} />, label: "Lịch nhóm" },
  ];

  return <div className="chat-composer">
    {reply && <div className="chat-reply-draft">
      <ChatIcon name="reply" size={18} />
      <span><strong>Trả lời {reply.authorName}</strong><span>{reply.body || "Tin nhắn"}</span></span>
      <button type="button" className="chat-icon-button" aria-label="Bỏ trả lời" onClick={clearReply}><ChatIcon name="close" size={18} /></button>
    </div>}
    <div className="chat-composer-row">
      <Dropdown trigger={["click"]} placement="topLeft" menu={{ items, onClick: ({ key }) => {
        if (key === "file") fileInput.current?.click();
        else if (key === "quiz" || key === "document") setPicker(key);
        else if (key === "task" || key === "event") {
          form.resetFields();
          setEntryKind(key === "task" ? "TASK" : "EVENT");
        }
      } }}>
        <button type="button" className="chat-plus" aria-label="Gửi tệp, chia sẻ đề hoặc tạo việc"><Icon name="plus" /></button>
      </Dropdown>
      <input ref={fileInput} type="file" hidden multiple accept=".pdf,.docx,.txt"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) sendFiles(files);
        }} />
      <Input.TextArea ref={inputRef} className="chat-input" value={text} onChange={(event) => setText(event.target.value)}
        name="message" autoComplete="off" autoSize={{ minRows: 1, maxRows: 6 }} maxLength={4000} aria-label={"Nhắn tin tới " + groupName}
        placeholder="Nhắn tin cho nhóm…" onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            submit();
          }
        }} />
      <button type="button" className="chat-send" aria-label="Gửi tin nhắn" disabled={!text.trim()} onClick={submit}>
        <ChatIcon name="send" />
      </button>
    </div>

    <Modal title={picker === "quiz" ? "Chia sẻ đề vào nhóm" : "Gửi tài liệu đã lưu"} open={picker !== null}
      onCancel={() => setPicker(null)} footer={null} destroyOnHidden>
      {picker === "quiz" && (shareable.length ? <ul className="chat-pick-list">
        {shareable.map((quiz) => <li key={quiz.id}><button type="button" onClick={() => { shareQuiz(quiz); setPicker(null); }}>
          <Icon name="quiz" /><span>{quiz.title}</span></button></li>)}
      </ul> : <p className="chat-muted">Bạn chưa có đề đã duyệt. Vào Luyện tập để tạo đề, hoặc gửi tệp rồi bấm “Tạo đề bằng AI”.</p>)}
      {picker === "document" && <ul className="chat-pick-list">
        {documents.map((document) => <li key={document.id}><button type="button" onClick={() => { shareDocument(document); setPicker(null); }}>
          <ChatIcon name="file" /><span>{document.name}</span><small>{fileSize(document.size)}</small></button></li>)}
      </ul>}
    </Modal>

    <Modal title={entryKind === "TASK" ? "Giao việc cho nhóm" : "Thêm lịch nhóm"} open={entryKind !== null}
      onCancel={() => setEntryKind(null)} okText={entryKind === "TASK" ? "Giao việc" : "Thêm lịch"} cancelText="Hủy"
      confirmLoading={saving} onOk={() => form.submit()} destroyOnHidden>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={async (values) => {
        if (!entryKind) return;
        setSaving(true);
        const ok = await createEntry({ ...values, kind: entryKind });
        setSaving(false);
        if (ok) setEntryKind(null);
      }}>
        <Form.Item name="title" label={entryKind === "TASK" ? "Việc cần làm" : "Tên sự kiện"} rules={[{ required: true, whitespace: true, message: "Nhập tiêu đề." }]}>
          <Input maxLength={150} placeholder={entryKind === "TASK" ? "Ví dụ: Làm slide phần 2" : "Ví dụ: Ôn nhóm chương 3"} />
        </Form.Item>
        <Form.Item name="date" label={entryKind === "TASK" ? "Hạn (tùy chọn)" : "Ngày"}
          rules={entryKind === "EVENT" ? [{ required: true, message: "Chọn ngày." }] : []}>
          <Input type="date" />
        </Form.Item>
        {entryKind === "TASK" && <Form.Item name="assigneeId" label="Người thực hiện (tùy chọn)">
          <Select allowClear placeholder="Cả nhóm" options={people.map((person) => ({ value: person.id, label: person.displayName }))} />
        </Form.Item>}
        <Form.Item name="details" label="Ghi chú (tùy chọn)"><Input.TextArea autoSize={{ minRows: 2, maxRows: 5 }} maxLength={3000} /></Form.Item>
      </Form>
    </Modal>
  </div>;
}
