"use client";

import { useState } from "react";
import { Alert, Button, Card, Checkbox, Empty, Form, Input, InputNumber, Modal, Radio, Select, Space, Tag, Upload } from "antd";
import { Camera, ClipboardCheck, FileText, ListChecks, PenLine, Upload as UploadIcon } from "lucide-react";
import { api } from "../../lib/api";
import type { Run } from "../../lib/api";
import { statusTagStyles } from "../../lib/design";
import type { Attempt, DocumentSummary, GroupSummary, Profile, Question, Quiz, Result } from "../../lib/model";
import styles from "../../styles/workflow.module.css";

const blank = (): Question => ({ prompt: "", options: ["", "", "", ""], answer: 0, explanation: "", excerpt: "" });
export type History = { id: string; score: number; gradedAt: string; quiz: { id: string; title: string } };

function QuestionsEditor({ initial, submit, release }: {
  initial: Question[]; submit: (questions: Question[], approved: boolean) => void; release: boolean;
}) {
  const [questions, setQuestions] = useState(initial);
  const ready = questions.every((question) => question.prompt.trim() && question.explanation.trim() &&
    question.excerpt.trim().length >= 4 && question.options.every((option) => option.trim()));
  function update(index: number, data: Partial<Question>) {
    setQuestions((current) => current.map((question, position) => index === position ? { ...question, ...data } : question));
  }
  return <>
    {questions.map((question, index) => <Card key={index} size="small" title={"Câu " + (index + 1)}
      extra={questions.length > 1 && <Button size="small" danger onClick={() =>
        setQuestions((current) => current.filter((_question, i) => i !== index))}>Bỏ câu</Button>}>
      <div className="question-fields">
        <Input aria-label="Câu hỏi" placeholder="Câu hỏi" value={question.prompt} onChange={(event) => update(index, { prompt: event.target.value })} />
        {question.options.map((option, optionIndex) => <Input key={optionIndex} aria-label={"Lựa chọn " + (optionIndex + 1)}
          placeholder={"Lựa chọn " + (optionIndex + 1)} value={option}
          onChange={(event) => update(index, { options: question.options.map((value, i) => i === optionIndex ? event.target.value : value) })} />)}
        <Select aria-label="Đáp án đúng" value={question.answer} onChange={(answer) => update(index, { answer })}
          options={question.options.map((_option, value) => ({ value, label: "Đáp án đúng: lựa chọn " + (value + 1) }))} />
        <Input.TextArea aria-label="Giải thích" placeholder="Giải thích" value={question.explanation}
          onChange={(event) => update(index, { explanation: event.target.value })} />
        <Input.TextArea aria-label="Đoạn trích nguồn" placeholder="Đoạn trích nguồn" value={question.excerpt}
          onChange={(event) => update(index, { excerpt: event.target.value })} />
      </div>
    </Card>)}
    <Space wrap>
      <Button disabled={questions.length >= 15} onClick={() => setQuestions([...questions, blank()])}>Thêm câu</Button>
      <Button disabled={!ready} onClick={() => submit(questions, false)}>Lưu nháp</Button>
      {release && <Button type="primary" disabled={!ready} onClick={() => submit(questions, true)}>Duyệt đề</Button>}
    </Space>
  </>;
}

export function QuizRoom({ profiles, quizzes, history, documents, groups, child, run, targetQuiz, consumeTarget, capture }: {
  profiles: Profile[]; quizzes: Quiz[]; history: History[]; documents: DocumentSummary[]; groups: GroupSummary[];
  child: boolean; run: Run; targetQuiz: string | null; consumeTarget: () => void; capture?: () => void;
}) {
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [count, setCount] = useState(10);
  const [incomplete, setIncomplete] = useState(false);
  const [editing, setEditing] = useState<{ id?: string; title: string; questions: Question[] } | null>(null);
  const [starting, setStarting] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [wrongOnly, setWrongOnly] = useState(false);
  const [share, setShare] = useState<{ path: string; title: string } | null>(null);
  const activeProfile = profiles[0];
  const playing = starting ?? targetQuiz;
  const closeStart = () => { setStarting(null); consumeTarget(); };

  async function upload(file: File) {
    const form = new FormData();
    form.append("file", file);
    await run(async () => {
      const uploaded = await api<{ document: DocumentSummary; text: string; truncated: boolean }>("documents", "POST", form);
      setSource(uploaded.text);
      setTitle(uploaded.document.name.replace(/\.[^.]+$/, ""));
      setIncomplete(uploaded.truncated || uploaded.text.length < 120);
    }, "Đã tải tệp lên kho riêng tư.");
  }

  return <>
    <div className={"section-head " + styles.heading}><div><h1>Luyện tập</h1>
      <p>{child ? "Mở đề đã được phụ huynh duyệt." : "Tạo đề từ tài liệu, duyệt câu hỏi rồi làm bài."}</p></div>
      {!child && capture && <Button type="primary" size="large" icon={<Camera size={17} aria-hidden="true" />} onClick={capture}>Tạo đề từ tệp</Button>}</div>
    {!child && <div className={"dashboard-grid two " + styles.quizWorkspace}>
      <Card title={<h2 className={styles.iconTitle}><FileText size={18} aria-hidden="true" />Tài liệu của bạn</h2>}>
        <div className="upload-row">
          <Upload accept=".pdf,.docx,.txt" showUploadList={false} beforeUpload={(file) => { void upload(file); return false; }}>
            <Button icon={<UploadIcon size={17} aria-hidden="true" />}>Tải tệp lên</Button>
          </Upload>
          <small>PDF có lớp chữ, DOCX hoặc TXT, tối đa 10 MB. Nội dung tệp sẽ được đưa vào ô bên cạnh.</small>
        </div>
        {documents.map((document) => <div className="item-row" key={document.id}>
          <a href={"/api/documents/" + document.id} className="item-content">{document.name}</a>
          {!!groups.length && <Button size="small" onClick={() => setShare({ path: "documents/" + document.id + "/share", title: document.name })}>Chia sẻ tệp</Button>}
        </div>)}
      </Card>
      <Card title={<h2 className={styles.iconTitle}><PenLine size={18} aria-hidden="true" />{capture ? "Tạo đề thủ công" : "Tạo đề nháp"}</h2>}>
        <div className="question-fields">
          <label className={styles.fieldLabel} htmlFor="quiz-draft-title">Tên đề</label>
          <Input id="quiz-draft-title" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} />
          <label className={styles.fieldLabel} htmlFor="quiz-source">Văn bản sẽ gửi cho AI</label>
          <Input.TextArea id="quiz-source" placeholder="Văn bản trích xuất hoặc văn bản bạn dán vào đây"
            rows={6} showCount maxLength={28000} value={source} onChange={(event) => setSource(event.target.value)} />
          <span className="muted">Hãy kiểm tra văn bản và xóa thông tin cá nhân trước khi gửi cho AI.</span>
          {incomplete && <Alert type="warning" title="Hãy kiểm tra lại văn bản. Tệp có thể quá dài, quá ít chữ hoặc là bản scan." />}
          <label>Số câu <InputNumber min={1} max={15} value={count} onChange={(value) => setCount(value ?? 10)} /></label>
          <Space wrap>
            <Button type="primary" disabled={!activeProfile || !title.trim() || source.trim().length < 120} onClick={() => void run(async () => {
              const quiz = await api<{ id: string; title: string; versions: { questions: Question[] }[] }>("quizzes", "POST",
                { profileId: activeProfile?.id, title, count, text: source });
              setEditing({ id: quiz.id, title: quiz.title, questions: quiz.versions[0].questions });
            }, "Đã lưu bản nháp để bạn xem lại.")}>Gửi văn bản để tạo đề</Button>
            <Button disabled={!activeProfile || !title.trim()} onClick={() => setEditing({ title, questions: [blank()] })}>Tự soạn đề</Button>
          </Space>
        </div>
      </Card>
    </div>}
    <Card title={<h2 className={styles.iconTitle}><ListChecks size={18} aria-hidden="true" />Đề luyện tập</h2>}>
      {!quizzes.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có đề luyện tập" />}
      {quizzes.map((quiz) => <div className="item-row" key={quiz.id}>
        <div className="item-content"><strong>{quiz.title}</strong> <Tag color={quiz.approved ? "success" : "default"}
          styles={quiz.approved ? statusTagStyles.success : undefined}>{quiz.approved ? "Đã duyệt" : "Bản nháp"}</Tag></div>
        <Space wrap>
          {quiz.editable && <Button size="small" onClick={() => void run(async () => {
            const editor = await api<{ id: string; title: string; version: { questions: Question[] } }>("quizzes/" + quiz.id + "/editor");
            setEditing({ id: editor.id, title: editor.title, questions: editor.version.questions });
          })}>Sửa và duyệt</Button>}
          {quiz.approved && <Button size="small" onClick={() => setStarting(quiz.id)}>Làm bài</Button>}
          {quiz.approved && quiz.editable && !!groups.length && profiles.find((profile) => profile.id === quiz.profileId)?.track !== "PRIMARY" &&
            <Button size="small" onClick={() => setShare({ path: "quizzes/" + quiz.id + "/share", title: quiz.title })}>Chia sẻ đề</Button>}
        </Space>
      </div>)}
    </Card>
    <Card title={<h2 className={styles.iconTitle}><ClipboardCheck size={18} aria-hidden="true" />Kết quả của tôi</h2>}>
      {!history.length && <p className="muted">Kết quả xuất hiện khi bạn nộp bài.</p>}
      {history.map((row) => <div className="item-row" key={row.id}><div className="item-content"><strong>{row.quiz.title}</strong>
        <small>{row.score} câu đúng · {new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(row.gradedAt))}</small></div>
        <Button size="small" onClick={() => void run(async () => setResult(await api<Result>("quizzes/attempts/" + row.id)))}>Xem lại</Button></div>)}
    </Card>
    <Modal title={editing?.title} open={!!editing} onCancel={() => setEditing(null)} footer={null} destroyOnHidden width={700}>
      {editing && <div className="question-fields"><QuestionsEditor initial={editing.questions} release={!!editing.id}
        submit={(questions, approved) => void run(async () => {
          if (editing.id) {
            await api("quizzes/" + editing.id + "/versions", "POST", { questions, approved });
            setEditing(null);
          } else {
            const quiz = await api<{ id: string }>("quizzes", "POST", { profileId: activeProfile?.id, title: editing.title, questions });
            setEditing({ ...editing, id: quiz.id, questions });
          }
        }, approved ? "Đề đã sẵn sàng để làm." : "Đã lưu bản nháp.")} /></div>}
    </Modal>
    <Modal title="Chọn hồ sơ làm bài" open={!!playing} onCancel={closeStart} footer={null} destroyOnHidden>
      {playing && <Form layout="vertical" initialValues={{ profileId: activeProfile?.id }} onFinish={async (values) => {
        if (await run(async () => {
          setAttempt(await api<Attempt>("quizzes/" + playing + "/start", "POST", values));
          setAnswers({});
        })) closeStart();
      }}>
        <Form.Item name="profileId" label="Hồ sơ" rules={[{ required: true }]}><Select options={profiles.map((profile) =>
          ({ value: profile.id, label: profile.name }))} /></Form.Item>
        {!profiles.length && <p>Hãy tạo hồ sơ học tập trước khi làm bài.</p>}
        <Button type="primary" htmlType="submit" disabled={!profiles.length}>Bắt đầu</Button>
      </Form>}
    </Modal>
    <Modal title={attempt?.title} open={!!attempt} onCancel={() => setAttempt(null)} footer={null} destroyOnHidden width={700}>
      {attempt && <div className="question-fields">
        {attempt.questions.map((question, index) => <fieldset key={index}><legend>{index + 1}. {question.prompt}</legend>
          <Radio.Group value={answers[index]} onChange={(event) => setAnswers({ ...answers, [index]: event.target.value })}
            options={question.options.map((option, value) => ({ value, label: option }))} className="answer-choices" /></fieldset>)}
        <Button type="primary" disabled={Object.keys(answers).length < attempt.questions.length} onClick={() => void run(async () => {
          setResult(await api<Result>("quizzes/attempts/" + attempt.id, "PATCH",
            { answers: attempt.questions.map((_question, index) => answers[index]) }));
          setAttempt(null);
        })}>Nộp bài</Button>
      </div>}
    </Modal>
    <Modal title="Kết quả bài luyện" open={!!result} onCancel={() => { setResult(null); setWrongOnly(false); }} footer={null} destroyOnHidden width={700}>
      {result && <div className="question-fields"><Alert type="success" title={result.score + "/" + result.total + " câu đúng"} />
        <Checkbox checked={wrongOnly} onChange={(event) => setWrongOnly(event.target.checked)}>Chỉ xem câu sai</Checkbox>
        {result.questions.map((question, index) => (!wrongOnly || question.answer !== result.answers[index]) && <Card key={index} size="small" title={question.prompt}
          extra={<Tag color={question.answer === result.answers[index] ? "success" : "error"}
            styles={question.answer === result.answers[index] ? statusTagStyles.success : statusTagStyles.error}>
            {question.answer === result.answers[index] ? "Đúng" : "Sai"}</Tag>}>
          <p>Bạn chọn: {question.options[result.answers[index]]}</p><p>Đáp án: {question.options[question.answer]}</p>
          <p>{question.explanation}</p><blockquote>{question.excerpt}</blockquote>
        </Card>)}</div>}
    </Modal>
    <Modal title={share ? "Chia sẻ " + share.title : "Chia sẻ"} open={!!share} onCancel={() => setShare(null)} footer={null} destroyOnHidden>
      {share && <Form layout="vertical" onFinish={async (values) => {
        if (await run(() => api(share.path, "POST", values), "Đã chia sẻ với nhóm.")) setShare(null);
      }}>
        <Form.Item name="groupId" label="Nhóm học" rules={[{ required: true }]}><Select options={groups.map((group) => ({ value: group.id, label: group.name }))} /></Form.Item>
        <Button type="primary" htmlType="submit">Chia sẻ</Button>
      </Form>}
    </Modal>
  </>;
}
