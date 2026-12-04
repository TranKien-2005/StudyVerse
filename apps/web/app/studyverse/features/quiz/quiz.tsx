"use client";

import { useState } from "react";
import { Alert, Button, Card, Checkbox, Empty, Form, Input, InputNumber, Modal, Radio, Select, Space, Upload } from "antd";
import { Camera, ClipboardCheck, FileText, ListChecks, PenLine, Upload as UploadIcon } from "lucide-react";
import { api } from "../../lib/api";
import type { Run } from "../../lib/api";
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
  const answered = Object.keys(answers).length;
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
      <section className={"surface " + styles.quizPanel} aria-labelledby="quiz-documents">
        <h2 id="quiz-documents" className={styles.iconTitle}><FileText size={18} aria-hidden="true" />Tài liệu của bạn</h2>
        <div className="upload-row">
          <Upload accept=".pdf,.docx,.txt" showUploadList={false} beforeUpload={(file) => { void upload(file); return false; }}>
            <Button icon={<UploadIcon size={17} aria-hidden="true" />}>Tải tệp lên</Button>
          </Upload>
          <small>PDF có lớp chữ, DOCX hoặc TXT, tối đa 10 MB. Nội dung tệp sẽ xuất hiện trong phần tạo đề.</small>
        </div>
        {documents.map((document) => <div className="item-row" key={document.id}>
          <a href={"/api/documents/" + document.id} className="item-content">{document.name}</a>
          {!!groups.length && <Button size="small" onClick={() => setShare({ path: "documents/" + document.id + "/share", title: document.name })}>Chia sẻ tệp</Button>}
        </div>)}
      </section>
      <section className={"surface " + styles.quizPanel} aria-labelledby="quiz-draft">
        <h2 id="quiz-draft" className={styles.iconTitle}><PenLine size={18} aria-hidden="true" />{capture ? "Tạo đề thủ công" : "Tạo đề nháp"}</h2>
        <div className="question-fields">
          <label className={styles.fieldLabel} htmlFor="quiz-draft-title">Tên đề</label>
          <Input id="quiz-draft-title" name="quizTitle" autoComplete="off" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} />
          <label className={styles.fieldLabel} htmlFor="quiz-source">Văn bản sẽ gửi cho AI</label>
          <Input.TextArea id="quiz-source" name="quizSource" aria-describedby="quiz-source-hint"
            placeholder="Dán văn bản nguồn…" rows={6} showCount maxLength={28000} value={source} onChange={(event) => setSource(event.target.value)} />
          <span id="quiz-source-hint" className={styles.fieldHint}>Hãy kiểm tra văn bản và xóa thông tin cá nhân trước khi gửi cho AI.</span>
          {incomplete && <Alert type="warning" title="Hãy kiểm tra lại văn bản. Tệp có thể quá dài, quá ít chữ hoặc là bản scan." />}
          <div className={styles.countField}>
            <label htmlFor="quiz-count">Số câu</label>
            <InputNumber id="quiz-count" name="questionCount" min={1} max={15} value={count} onChange={(value) => setCount(value ?? 10)} />
          </div>
          <Space wrap>
            <Button type="primary" disabled={!activeProfile || !title.trim() || source.trim().length < 120} onClick={() => void run(async () => {
              const quiz = await api<{ id: string; title: string; versions: { questions: Question[] }[] }>("quizzes", "POST",
                { profileId: activeProfile?.id, title, count, text: source });
              setEditing({ id: quiz.id, title: quiz.title, questions: quiz.versions[0].questions });
            }, "Đã lưu bản nháp để bạn xem lại.")}>Gửi văn bản để tạo đề</Button>
            <Button disabled={!activeProfile || !title.trim()} onClick={() => setEditing({ title, questions: [blank()] })}>Tự soạn đề</Button>
          </Space>
        </div>
      </section>
    </div>}
    <section className={"surface " + styles.quizPanel} aria-labelledby="quiz-list">
      <h2 id="quiz-list" className={styles.iconTitle}><ListChecks size={18} aria-hidden="true" />Đề luyện tập</h2>
      {!quizzes.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có đề luyện tập" />}
      {quizzes.map((quiz) => <div className="item-row" key={quiz.id}>
        <div className={"item-content " + styles.quizSummary}>
          <strong>{quiz.title}</strong>
          <span className={styles.statusPill} data-approved={quiz.approved}>{quiz.approved ? "Đã duyệt" : "Bản nháp"}</span>
        </div>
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
    </section>
    <section className={"surface " + styles.quizPanel} aria-labelledby="quiz-history">
      <h2 id="quiz-history" className={styles.iconTitle}><ClipboardCheck size={18} aria-hidden="true" />Kết quả của tôi</h2>
      {!history.length && <p className="muted">Kết quả xuất hiện khi bạn nộp bài.</p>}
      {history.map((row) => <div className="item-row" key={row.id}><div className="item-content"><strong>{row.quiz.title}</strong>
        <small><strong className={styles.scoreBadge}>{row.score}</strong> câu đúng · {new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(row.gradedAt))}</small></div>
        <Button size="small" onClick={() => void run(async () => setResult(await api<Result>("quizzes/attempts/" + row.id)))}>Xem lại</Button></div>)}
    </section>
    <Modal className={styles.quizDialog} title={editing?.title} open={!!editing} onCancel={() => setEditing(null)} footer={null} destroyOnHidden width={700}>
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
    <Modal className={styles.quizDialog} title={attempt?.title} open={!!attempt} onCancel={() => setAttempt(null)} footer={null} destroyOnHidden width={700}>
      {attempt && <div className="question-fields">
        <div className={styles.attemptProgress}>
          <span>Đã trả lời {answered}/{attempt.questions.length} câu</span>
          <div className={styles.attemptBar} role="progressbar" aria-label="Số câu đã trả lời"
            aria-valuenow={answered} aria-valuemax={attempt.questions.length}>
            <i style={{ transform: `scaleX(${answered / attempt.questions.length})` }} />
          </div>
        </div>
        {attempt.questions.map((question, index) => <fieldset className={styles.question} key={index}>
          <legend><span>Câu {index + 1}.</span> {question.prompt}</legend>
          <Radio.Group value={answers[index]} onChange={(event) => setAnswers((current) => ({ ...current, [index]: event.target.value }))}
            options={question.options.map((option, value) => ({ value, label: option, className: styles.choice }))} className={styles.choices} /></fieldset>)}
        <Button type="primary" disabled={answered < attempt.questions.length} onClick={() => void run(async () => {
          setResult(await api<Result>("quizzes/attempts/" + attempt.id, "PATCH",
            { answers: attempt.questions.map((_question, index) => answers[index]) }));
          setAttempt(null);
        })}>Nộp bài</Button>
      </div>}
    </Modal>
    <Modal className={styles.quizDialog} title="Kết quả bài luyện" open={!!result} onCancel={() => { setResult(null); setWrongOnly(false); }} footer={null} destroyOnHidden width={700}>
      {result && <div className="question-fields">
        <div className={styles.result}>
          <strong>{result.score}<small>/{result.total}</small></strong>
          <span>Câu trả lời đúng</span>
          <div className={styles.resultBar} aria-hidden="true"><i style={{ width: (result.score * 100 / result.total) + "%" }} /></div>
        </div>
        <Checkbox checked={wrongOnly} onChange={(event) => setWrongOnly(event.target.checked)}>Chỉ xem câu sai</Checkbox>
        {wrongOnly && result.score === result.total && <p className="muted">Bạn đã trả lời đúng tất cả các câu.</p>}
        {result.questions.map((question, index) => {
          const correct = question.answer === result.answers[index];
          if (wrongOnly && correct) return null;
          return <article className={styles.review} key={index}>
            <header><h3>Câu {index + 1}. {question.prompt}</h3><span className={styles.verdict} data-correct={correct}>{correct ? "Đúng" : "Sai"}</span></header>
            <p><strong>Bạn chọn:</strong> {question.options[result.answers[index]]}</p>
            <p><strong>Đáp án:</strong> {question.options[question.answer]}</p>
            <p>{question.explanation}</p><blockquote>{question.excerpt}</blockquote>
          </article>;
        })}
      </div>}
    </Modal>
    <Modal className={styles.quizDialog} title={share ? "Chia sẻ " + share.title : "Chia sẻ"} open={!!share} onCancel={() => setShare(null)} footer={null} destroyOnHidden>
      {share && <Form layout="vertical" onFinish={async (values) => {
        if (await run(() => api(share.path, "POST", values), "Đã chia sẻ với nhóm.")) setShare(null);
      }}>
        <Form.Item name="groupId" label="Nhóm học" rules={[{ required: true }]}><Select options={groups.map((group) => ({ value: group.id, label: group.name }))} /></Form.Item>
        <Button type="primary" htmlType="submit">Chia sẻ</Button>
      </Form>}
    </Modal>
  </>;
}
