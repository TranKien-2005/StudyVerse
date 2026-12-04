"use client";

import { useState } from "react";
import { Checkbox, Input, InputNumber } from "antd";
import { DateInput, TimeInput } from "../../components/fields";
import { Icon } from "../../components/study-icon";
import { difference, label } from "../../lib/calendar";
import { kindLabels } from "../../lib/model";
import type { Kind } from "../../lib/model";
import { rowProblem, shiftWeekly, weekdayIndex, weekdayNames } from "./capture-model";
import type { CaptureDraft, DraftIntent, DraftRow } from "./capture-model";

const timedKinds: Kind[] = ["CLASS", "PRACTICE", "EXAM"];

function ItemRow({ row, update, weekly }: { row: DraftRow; update: (patch: Partial<DraftRow>) => void; weekly: boolean }) {
  const problem = row.selected ? rowProblem(row) : null;
  const showTime = timedKinds.includes(row.kind) || Boolean(row.start || row.end);
  const name = row.title.trim() || kindLabels[row.kind];
  const problemId = "capture-problem-" + row.key;
  return <li className="capture-row" data-selected={row.selected} data-invalid={Boolean(problem)}>
    <Checkbox className="capture-row__check" checked={row.selected} aria-label={"Chọn " + name}
      onChange={(event) => update({ selected: event.target.checked })} />
    <div className="capture-row__main">
      <Input className="capture-row__title" variant="borderless" value={row.title} maxLength={150} placeholder="Nhập tiêu đề"
        aria-label={"Tiêu đề " + name} aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? problemId : undefined} onChange={(event) => update({ title: event.target.value })} />
      <p className="capture-row__meta">
        <span className="capture-tag">{kindLabels[row.kind]}</span>
        {row.subject && <span className="capture-tag" data-tone="mint">{row.subject}</span>}
        {weekly && row.repeatTo && <span>Hằng tuần tới {label(row.repeatTo)}</span>}
        {row.details && <span className="capture-row__details">{row.details}</span>}
      </p>
      {problem && <p className="capture-row__problem" id={problemId}><Icon name="alert" />{problem}</p>}
    </div>
    <div className="capture-row__fields" data-time={showTime}>
      <label>
        <span>{weekly ? "Buổi đầu" : "Ngày"}</span>
        <DateInput value={row.date ?? null} aria-label={(weekly ? "Buổi đầu tiên của " : "Ngày của ") + name}
          onChange={(value) => update({ date: value ?? undefined })} />
      </label>
      {showTime && <>
        <label><span>Bắt đầu</span>
          <TimeInput value={row.start ?? null} aria-label={"Giờ bắt đầu " + name} onChange={(value) => update({ start: value ?? undefined })} /></label>
        <label><span>Kết thúc</span>
          <TimeInput value={row.end ?? null} aria-label={"Giờ kết thúc " + name} onChange={(value) => update({ end: value ?? undefined })} /></label>
      </>}
      {row.kind === "GRADE" && <label><span>Điểm</span>
        <InputNumber min={0} max={10} step={0.25} value={row.value ?? null} aria-label={"Điểm " + name} style={{ width: "100%" }}
          onChange={(value) => update({ value: value ?? undefined })} /></label>}
    </div>
  </li>;
}

/** Review list for schedule, tasks and grades drafts. */
export function ItemsReview({ intent, rows, setRows, range, setRange }: {
  intent: Exclude<DraftIntent, "material">; rows: DraftRow[]; setRows: (update: (rows: DraftRow[]) => DraftRow[]) => void;
  range: { startsOn: string; endsOn: string }; setRange: (range: { startsOn: string; endsOn: string }) => void;
}) {
  const [rangeError, setRangeError] = useState("");
  const selected = rows.filter((row) => row.selected).length;
  const update = (key: string) => (patch: Partial<DraftRow>) =>
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...patch } : row));
  const weeklyRows = rows.filter((row) => row.repeatTo && row.date);
  const hasWeekly = intent === "schedule" && weeklyRows.length > 0;

  function changeRange(next: { startsOn: string; endsOn: string }) {
    setRange(next);
    if (!next.startsOn || !next.endsOn) return setRangeError("Chọn đủ ngày bắt đầu và kết thúc.");
    if (next.endsOn < next.startsOn) return setRangeError("Ngày kết thúc phải sau ngày bắt đầu.");
    if (difference(next.startsOn, next.endsOn) > 370) return setRangeError("Học kỳ tối đa một năm.");
    setRangeError("");
    setRows((current) => shiftWeekly(current, next.startsOn, next.endsOn));
  }

  const groups: { title: string; rows: DraftRow[]; weekly: boolean }[] = [];
  if (hasWeekly) {
    for (let day = 0; day < 7; day++) {
      const dayRows = weeklyRows.filter((row) => weekdayIndex(row.date!) === day)
        .sort((first, second) => (first.start ?? "").localeCompare(second.start ?? ""));
      if (dayRows.length) groups.push({ title: weekdayNames[day], rows: dayRows, weekly: true });
    }
    const once = rows.filter((row) => !(row.repeatTo && row.date));
    if (once.length) groups.push({ title: "Không lặp lại", rows: once, weekly: false });
  } else {
    groups.push({ title: "", rows, weekly: false });
  }

  return <div className="capture-items">
    {hasWeekly && <fieldset className="capture-range">
      <legend>Khoảng học kỳ</legend>
      <label><span>Bắt đầu</span><DateInput value={range.startsOn} allowClear={false} aria-label="Ngày bắt đầu học kỳ"
        onChange={(value) => changeRange({ ...range, startsOn: value ?? "" })} /></label>
      <label><span>Kết thúc</span><DateInput value={range.endsOn} allowClear={false} aria-label="Ngày kết thúc học kỳ"
        onChange={(value) => changeRange({ ...range, endsOn: value ?? "" })} /></label>
      <p className={rangeError ? "capture-range__error" : undefined} aria-live="polite">
        {rangeError || "Đổi ngày sẽ dời các buổi hằng tuần ngay trên bản nháp, không cần gửi lại cho AI."}</p>
    </fieldset>}
    <div className="capture-items__bar">
      <Checkbox checked={selected === rows.length && rows.length > 0} indeterminate={selected > 0 && selected < rows.length}
        onChange={(event) => setRows((current) => current.map((row) => ({ ...row, selected: event.target.checked })))}>
        Chọn tất cả ({rows.length})
      </Checkbox>
      <span>Đã chọn {selected}</span>
    </div>
    {groups.map((group) => <section key={group.title || "all"} className="capture-group" aria-label={group.title || "Các mục AI tìm thấy"}>
      {group.title && <h3>{group.title}<span>{group.rows.length}</span></h3>}
      <ul className="capture-list">{group.rows.map((row) => <ItemRow key={row.key} row={row} weekly={group.weekly} update={update(row.key)} />)}</ul>
    </section>)}
  </div>;
}

export type MaterialChoice = { quiz: boolean; cards: boolean; note: boolean; quizTitle: string; noteTitle: string };

/** Review blocks for a material draft: quiz, flashcards and summary note. */
export function MaterialReview({ draft, choice, setChoice }: {
  draft: CaptureDraft; choice: MaterialChoice; setChoice: (update: (choice: MaterialChoice) => MaterialChoice) => void;
}) {
  const [allQuestions, setAllQuestions] = useState(false);
  const [allCards, setAllCards] = useState(false);
  const questions = draft.quiz?.questions ?? [];
  const shownQuestions = allQuestions ? questions : questions.slice(0, 3);
  const shownCards = allCards ? draft.flashcards : draft.flashcards.slice(0, 4);
  return <div className="capture-material">
    {draft.quiz && <section className="capture-block" data-selected={choice.quiz} aria-labelledby="capture-quiz-title">
      <div className="capture-block__head">
        <Checkbox checked={choice.quiz} onChange={(event) => setChoice((current) => ({ ...current, quiz: event.target.checked }))}
          aria-labelledby="capture-quiz-title" />
        <span className="capture-block__icon" data-tone="violet"><Icon name="quiz" /></span>
        <h3 id="capture-quiz-title">Đề trắc nghiệm<span>{questions.length} câu</span></h3>
      </div>
      <label className="capture-field"><span>Tên đề</span>
        <Input value={choice.quizTitle} maxLength={120} disabled={!choice.quiz}
          onChange={(event) => setChoice((current) => ({ ...current, quizTitle: event.target.value }))} /></label>
      <ol className="capture-questions">{shownQuestions.map((question, index) => <li key={index}>
        <strong>{question.prompt}</strong>
        <ul>{question.options.map((option, optionIndex) => <li key={optionIndex} data-correct={optionIndex === question.answer}>
          {optionIndex === question.answer && <Icon name="check" />}
          <span>{option}{optionIndex === question.answer && <span className="capture-sr"> (đáp án đúng)</span>}</span>
        </li>)}</ul>
        {question.explanation && <p>{question.explanation}</p>}
      </li>)}</ol>
      {questions.length > 3 && <button type="button" className="capture-more" aria-expanded={allQuestions}
        onClick={() => setAllQuestions(!allQuestions)}>{allQuestions ? "Thu gọn" : "Xem cả " + questions.length + " câu"}</button>}
    </section>}
    {draft.flashcards.length > 0 && <section className="capture-block" data-selected={choice.cards} aria-labelledby="capture-cards-title">
      <div className="capture-block__head">
        <Checkbox checked={choice.cards} onChange={(event) => setChoice((current) => ({ ...current, cards: event.target.checked }))}
          aria-labelledby="capture-cards-title" />
        <span className="capture-block__icon" data-tone="mint"><Icon name="cards" /></span>
        <h3 id="capture-cards-title">Flashcards<span>{draft.flashcards.length} thẻ</span></h3>
      </div>
      <dl className="capture-cards">{shownCards.map((card, index) => <div key={index}>
        <dt>{card.front}</dt><dd>{card.back}</dd>
      </div>)}</dl>
      {draft.flashcards.length > 4 && <button type="button" className="capture-more" aria-expanded={allCards}
        onClick={() => setAllCards(!allCards)}>{allCards ? "Thu gọn" : "Xem cả " + draft.flashcards.length + " thẻ"}</button>}
    </section>}
    {draft.note && <section className="capture-block" data-selected={choice.note} aria-labelledby="capture-note-title">
      <div className="capture-block__head">
        <Checkbox checked={choice.note} onChange={(event) => setChoice((current) => ({ ...current, note: event.target.checked }))}
          aria-labelledby="capture-note-title" />
        <span className="capture-block__icon" data-tone="peach"><Icon name="note" /></span>
        <h3 id="capture-note-title">Ghi chú tóm tắt</h3>
      </div>
      <label className="capture-field"><span>Tiêu đề ghi chú</span>
        <Input value={choice.noteTitle} maxLength={150} disabled={!choice.note}
          onChange={(event) => setChoice((current) => ({ ...current, noteTitle: event.target.value }))} /></label>
      <div className="capture-note" tabIndex={0} aria-label="Nội dung tóm tắt">{draft.note.details}</div>
    </section>}
  </div>;
}
