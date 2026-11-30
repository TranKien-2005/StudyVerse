import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";

const origin = new URL(process.env.STUDYVERSE_URL ?? "http://127.0.0.1:3000").origin;
assert.match(origin, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/);
const suffix = randomBytes(4).toString("hex");
const password = randomBytes(12).toString("base64url");
const source = "Photosynthesis uses light energy to turn water and carbon dioxide into chemical energy. Plants release oxygen during this process and store energy as sugar.";

function testClient() {
  let cookie = "";
  return async (path, method = "GET", data, status = 200, extraHeaders = {}) => {
    const multipart = data instanceof FormData;
    const response = await fetch(origin + "/api/" + path, {
      method,
      headers: { cookie, ...extraHeaders, ...(data === undefined || multipart ? {} : { "content-type": "application/json" }) },
      body: data === undefined || multipart ? data : JSON.stringify(data),
    });
    const next = response.headers.get("set-cookie");
    if (next) cookie = next.split(";")[0];
    const body = response.headers.get("content-type")?.includes("application/json") ? await response.json() : await response.text();
    assert.equal(response.status, status, method + " " + path + " " + JSON.stringify(body));
    return body;
  };
}

async function register(call, handle, adult) {
  const email = handle + "@studyverse.example";
  const session = await call("auth/register", "POST", { email, password, handle, name: handle, adult,
    inviteCode: process.env.STUDYVERSE_INVITE_CODE }, 201);
  return { email, session };
}

const owner = testClient();
const peer = testClient();
const outsider = testClient();
await owner("auth/me", "GET", undefined, 401);
const admin = await register(owner, "owner_" + suffix, true);
const invited = await register(peer, "peer_" + suffix, false);
await register(outsider, "other_" + suffix, true);
await owner("auth/logout", "POST", undefined, 403, { origin: "https://other.example" });

async function profile(call, name, track, grade) {
  return call("learning/profiles", "POST", { name, track, grade }, 201);
}
const child = await profile(owner, "Tiểu học", "PRIMARY", 4);
await profile(owner, "Lớp 9", "MIDDLE", 9);
await profile(owner, "Lớp 12", "HIGH", 12);
const continuing = await profile(owner, "Lớp 12 GDTX", "CONTINUING", 12);
const vocational = await profile(owner, "Mô-đun nghề", "VOCATIONAL");
const university = await profile(owner, "Học phần", "UNIVERSITY");
const peerProfile = await profile(peer, "Lớp 12", "HIGH", 12);
await peer("learning/profiles", "POST", { name: "Tiểu học", track: "PRIMARY", grade: 4 }, 403);
await owner("learning/profiles", "POST", { name: "Sai lớp", track: "MIDDLE", grade: 10 }, 400);

const start = "2026-11-28";
const subjectSemester = await owner("learning/profiles/" + university.id + "/semesters", "POST",
  { name: "Học kỳ 1", startsOn: start, endsOn: "2027-02-20" }, 201);
const subject = await owner("learning/semesters/" + subjectSemester.id + "/subjects", "POST", { name: "CSDL", credits: 3 }, 201);
await owner("learning/subjects/" + subject.id, "PATCH", { completed: true });
const task = await owner("learning/profiles/" + child.id + "/items", "POST", { kind: "TASK", title: "Đọc sách" }, 201);
const classSlot = await owner("learning/profiles/" + continuing.id + "/items", "POST",
  { kind: "CLASS", title: "Ngữ văn", date: start, start: "16:00", end: "17:00", repeatTo: "2026-12-26" }, 201);
await owner("learning/profiles/" + vocational.id + "/items", "POST",
  { kind: "PRACTICE", title: "Thực hành", date: start, start: "16:30", end: "17:30", value: 1 }, 201);
await owner("learning/items/" + classSlot.id + "/occurrences/2026-12-05", "PUT",
  { date: "2026-12-06", start: "09:00", end: "10:00" });
await owner("learning/items/" + classSlot.id + "/occurrences/2026-12-04", "PUT",
  { date: "2026-12-06", start: "09:00", end: "10:00" }, 400);
const profiles = await owner("learning/profiles");
assert.equal(profiles.length, 6);
assert.equal(profiles.find((p) => p.id === continuing.id).items[0].overrides[0].date, "2026-12-06");
assert.equal(profiles.find((p) => p.id === university.id).semesters[0].subjects[0].completed, true);

await owner("auth/child", "POST", { profileId: child.id }, 201);
assert.deepEqual((await owner("learning/profiles")).map((p) => p.id), [child.id]);
await owner("learning/items/" + task.id, "PATCH", { done: true });
await owner("learning/items/" + task.id, "PATCH", { title: "Không được sửa" }, 403);
await owner("community/groups", "GET", undefined, 403);
await owner("auth/parent", "POST", { password: "wrong-password" }, 401);
await owner("auth/parent", "POST", { password }, 201);
assert.equal((await owner("auth/me")).user.id, admin.session.user.id);

await owner("community/friends", "POST", { handle: invited.session.user.handle }, 201);
const [friend] = await peer("community/friends");
await peer("community/friends", "PATCH", { pair: friend.pair, action: "accept" });
const group = await owner("community/groups", "POST", { name: "Nhóm thử" }, 201);
const path = "community/groups/" + group.id;
await owner(path + "/invite", "POST", { userId: invited.session.user.id }, 201);
await peer(path, "GET", undefined, 404);
await outsider(path, "GET", undefined, 404);
await peer(path + "/invite", "PATCH", { action: "accept" });
const job = await owner(path + "/entries", "POST",
  { kind: "TASK", title: "Phân công", assigneeId: invited.session.user.id }, 201);
assert.equal(job.kind, "TASK");
await peer(path + "/entries/" + job.entry.id, "PATCH", { done: true });
assert.equal((await peer(path)).entries[0].done, true);

const chat = path + "/messages";
const { inviteCode } = await owner(path);
assert.match(inviteCode, /^[A-Z0-9]{10}$/);
await outsider(chat, "GET", undefined, 404);
assert.equal((await outsider("community/join/" + inviteCode)).joined, false);
assert.equal((await outsider("community/join/" + inviteCode, "POST", undefined, 201)).joined, true);
await outsider("community/join/" + inviteCode, "POST", undefined, 201);
const hello = await outsider(chat, "POST", { body: "Chào cả nhóm" }, 201);
const reply = await peer(chat, "POST", { body: "Chào bạn", replyToId: hello.id }, 201);
assert.equal(reply.replyTo.id, hello.id);
await peer(chat, "POST", {}, 400);
const ownerGroups = await owner("community/groups");
const summary = ownerGroups.find((item) => item.id === group.id);
assert.equal(summary.memberCount, 3);
assert.ok(summary.unread >= 2);
assert.equal(summary.lastMessage.body, "Chào bạn");
await owner(path + "/read", "POST", undefined, 201);
assert.equal((await owner("community/groups")).find((item) => item.id === group.id).unread, 0);
await peer(chat + "/" + hello.id, "DELETE", undefined, 403);
await outsider(chat + "/" + hello.id, "DELETE");
const page = await owner(chat + "?limit=100");
assert.equal(page.messages.filter((message) => message.kind === "SYSTEM").length, 3);
assert.ok(page.messages.find((message) => message.id === hello.id).deleted);
assert.equal((await owner(chat + "?after=" + encodeURIComponent(reply.createdAt))).messages.length, 0);
await outsider(path + "/leave", "POST", undefined, 201);
await outsider(chat, "GET", undefined, 404);
await owner(path + "/leave", "POST", undefined, 400);
await owner(path + "/members/" + admin.session.user.id, "DELETE", undefined, 400);
const rotated = await owner(path + "/invite-link", "POST", undefined, 201);
assert.notEqual(rotated.inviteCode, inviteCode);
await outsider("community/join/" + inviteCode, "GET", undefined, 404);
await peer(path + "/invite-link", "POST", undefined, 404);
await peer(path, "PATCH", { name: "Không được" }, 404);

async function upload(filename, contents, status = 201) {
  const form = new FormData();
  form.set("file", new Blob([contents]), filename);
  return owner("documents", "POST", form, status);
}
const textFile = await upload("Tài liệu.txt", source);
assert.equal(textFile.text, source);
assert.equal(textFile.document.name, "Tài liệu.txt");
await upload("tệp.pdf", "invalid", 400);
for (const filename of process.argv.slice(2)) {
  const file = await upload(filename.split(/[\\/]/).at(-1), await readFile(filename));
  assert.match(file.text, /Photosynthesis/);
}

const quiz = await owner("quizzes", "POST", { profileId: continuing.id, title: "Ôn tập quang hợp", text: source }, 201);
const questions = quiz.versions[0].questions;
await owner("quizzes", "POST", { profileId: continuing.id, title: "Nguồn quá ngắn", text: "Một dòng." }, 400);
assert.deepEqual((await owner("quizzes/" + quiz.id + "/editor")).version.questions, questions);
await owner("quizzes/" + quiz.id + "/share", "POST", { groupId: group.id }, 400);
await owner("quizzes/" + quiz.id + "/versions", "POST", { questions, approved: true }, 201);
await owner("quizzes/" + quiz.id + "/share", "POST", { groupId: group.id }, 201);
const download = "documents/" + textFile.document.id;
await peer(download, "GET", undefined, 404);
const fileMessage = await owner(chat, "POST", { documentId: textFile.document.id }, 201);
assert.equal(fileMessage.kind, "FILE");
assert.equal(fileMessage.document.id, textFile.document.id);
await peer(chat, "POST", { documentId: textFile.document.id }, 404);
await owner(download + "/share", "POST", { groupId: group.id }, 201);
assert.equal(await peer(download), source);
assert.equal((await peer(path)).quizzes[0].quiz.id, quiz.id);

function captureForm(fields, filename, contents) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  if (filename) form.set("file", new Blob([contents]), filename);
  return form;
}
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(16)]);
const schedule = await owner("ai/capture", "POST", captureForm({ profileId: university.id }, "tkb.png", png), 201);
assert.equal(schedule.intent, "schedule");
assert.equal(schedule.document, null);
assert.ok(schedule.items.every((item) => item.date >= start && item.repeatTo === "2027-02-20" && item.start < item.end));
const grades = await owner("ai/capture", "POST", captureForm({ profileId: university.id, intent: "grades" }, "diem.png", png), 201);
assert.ok(grades.items.every((item) => item.kind === "GRADE" && item.value >= 0 && item.value <= 10));
await owner("ai/capture", "POST", captureForm({ profileId: university.id }, "tkb.png", "not an image"), 400);
await owner("ai/capture", "POST", captureForm({ profileId: peerProfile.id }, "tkb.png", png), 404);
await owner("ai/capture", "POST", captureForm({ profileId: university.id }), 400);
const material = await owner("ai/capture", "POST", captureForm({ profileId: continuing.id }, "Quang hợp.txt", source), 201);
assert.equal(material.intent, "material");
assert.equal(material.document.name, "Quang hợp.txt");
assert.ok(material.quiz.questions.length && material.flashcards.length && material.note);
for (const filename of process.argv.slice(2)) {
  const form = captureForm({ profileId: continuing.id }, filename.split(/[\\/]/).at(-1), await readFile(filename));
  assert.equal((await owner("ai/capture", "POST", form, 201)).intent, "material");
}
const bulk = await owner("learning/profiles/" + university.id + "/items/bulk", "POST",
  { items: [...schedule.items, ...grades.items, { kind: "NOTE", ...material.note }] }, 201);
assert.equal(bulk.created, schedule.items.length + grades.items.length + 1);
assert.ok(bulk.subjectsCreated >= 1);
await owner("learning/profiles/" + university.id + "/items/bulk", "POST",
  { items: [{ kind: "TASK", title: "Hợp lệ" }, { kind: "CLASS", title: "Thiếu giờ" }] }, 400);
await peer("learning/profiles/" + university.id + "/items/bulk", "POST", { items: [{ kind: "TASK", title: "x" }] }, 404);
const generated = await owner("ai/documents/" + material.document.id + "/quiz", "POST", { profileId: continuing.id, count: 3 }, 201);
assert.equal((await owner("quizzes/" + generated.id + "/editor")).version.approved, true);
await peer("ai/documents/" + material.document.id + "/quiz", "POST", { profileId: peerProfile.id }, 404);
await peer("ai/documents/" + textFile.document.id + "/quiz", "POST", { profileId: peerProfile.id }, 201);

const quizPath = "quizzes/" + quiz.id;
const attempt = await peer(quizPath + "/start", "POST", { profileId: peerProfile.id }, 201);
assert.ok(attempt.questions.every((question) => !("answer" in question)));
await owner("quizzes/attempts/" + attempt.id, "GET", undefined, 404);
const changed = questions.map((question) => ({ ...question, answer: (question.answer + 1) % 4 }));
await owner(quizPath + "/versions", "POST", { questions: changed, approved: true }, 201);
const scored = await peer("quizzes/attempts/" + attempt.id, "PATCH", { answers: questions.map((question) => question.answer) });
assert.equal(scored.score, questions.length);
assert.equal((await peer("quizzes/history")).length, 1);
await owner(path + "/members/" + invited.session.user.id, "DELETE");
await peer(path, "GET", undefined, 404);
await peer(download, "GET", undefined, 404);
await peer(quizPath + "/start", "POST", { profileId: peerProfile.id }, 404);
await peer("quizzes/attempts/" + attempt.id, "GET", undefined, 404);
assert.equal((await peer("quizzes/history")).length, 1);
console.log("Verified six profiles, two concurrent programs, occurrence override, child mode, group invitations, uploads, approved quiz grading, and revoked access.");
