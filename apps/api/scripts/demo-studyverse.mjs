import { randomBytes } from "node:crypto";

const origin = new URL(process.env.STUDYVERSE_URL ?? "http://127.0.0.1:3000").origin;
if (!["http://127.0.0.1", "http://localhost"].some((host) => origin === host || origin.startsWith(host + ":"))) {
  throw new Error("Demo data may only be created on a local HTTP server.");
}

const suffix = randomBytes(3).toString("hex");
const password = process.env.STUDYVERSE_DEMO_PASSWORD ?? randomBytes(12).toString("base64url");
const sampleDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short" }).format(new Date());
function plus(days) { return new Date(Date.parse(sampleDate) + days * 86400000).toISOString().slice(0, 10); }

async function client(prefix, name) {
  let cookie = "";
  const handle = prefix + "_" + suffix;
  const email = handle + "@studyverse.example";
  async function call(path, method = "GET", data) {
    const response = await fetch(origin + "/api/" + path, {
      method, headers: { cookie, ...(data === undefined ? {} : { "content-type": "application/json" }) },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    const next = response.headers.get("set-cookie");
    if (next) cookie = next.split(";")[0];
    const result = await response.json();
    if (!response.ok) throw new Error(path + " " + response.status + " " + result.message);
    return result;
  }
  const session = await call("auth/register", "POST", {
    name, email, handle, password, adult: true, inviteCode: process.env.STUDYVERSE_INVITE_CODE,
  });
  return { call, handle, email, user: session.user };
}

const owner = await client("minh", "Minh (tài khoản demo)");
const peer = await client("linh", "Linh (tài khoản demo)");
const definitions = [
  ["Lịch học của An", "PRIMARY", 4, "Tiếng Việt", [["TASK", "Đọc sách 15 phút", {}], ["GOAL", "Đọc ba truyện trong tuần", {}]]],
  ["Kế hoạch lớp 9", "MIDDLE", 9, "Khoa học tự nhiên", [["EXAM", "Kiểm tra Khoa học tự nhiên", { date: plus(5) }], ["MILESTONE", "Tìm hiểu hướng học tiếp", {}]]],
  ["Ôn thi lớp 12", "HIGH", 12, "Toán", [["EXAM", "Thi thử môn Toán", { date: plus(10) }], ["GOAL", "Hoàn thành ba đề luyện", {}]]],
  ["Lớp 12 GDTX", "CONTINUING", 12, "Ngữ văn", [["CLASS", "Ngữ văn", { start: "17:30", end: "19:00", repeatTo: plus(28) }], ["TASK", "Nộp dàn ý bài văn", { date: plus(2) }]]],
  ["Mô-đun Điện dân dụng", "VOCATIONAL", undefined, "Lắp đặt mạch điện", [["PRACTICE", "Ca thực hành lắp mạch", { start: "18:00", end: "20:00", value: 2 }],
    ["SKILL", "Kiểm tra sơ đồ mạch", {}], ["INTERNSHIP", "Ghi nhận thực tập tại xưởng", { value: 3 }]]],
  ["Kế hoạch đại học", "UNIVERSITY", undefined, "Cơ sở dữ liệu", [["MILESTONE", "Nộp thiết kế ERD", { date: plus(3) }]]],
];

let studyProfile;
let primary;
for (const [name, track, grade, subjectName, entries] of definitions) {
  const profile = await owner.call("learning/profiles", "POST", { name, track, grade });
  if (track === "CONTINUING") studyProfile = profile;
  if (track === "PRIMARY") primary = profile;
  const term = await owner.call("learning/profiles/" + profile.id + "/semesters", "POST",
    { name: "Học kỳ demo", startsOn: sampleDate, endsOn: plus(100) });
  const subject = await owner.call("learning/semesters/" + term.id + "/subjects", "POST",
    { name: subjectName, credits: track === "UNIVERSITY" ? 3 : undefined });
  for (const [kind, title, details] of entries) {
    await owner.call("learning/profiles/" + profile.id + "/items", "POST",
      { kind, title, date: sampleDate, subjectId: subject.id, ...details });
  }
}

await peer.call("learning/profiles", "POST", { name: "Kế hoạch ôn thi", track: "HIGH", grade: 12 });
await owner.call("community/friends", "POST", { handle: peer.handle });
const [friend] = await peer.call("community/friends");
await peer.call("community/friends", "PATCH", { pair: friend.pair, action: "accept" });
const group = await owner.call("community/groups", "POST", { name: "Nhóm ôn tập StudyVerse" });
await owner.call("community/groups/" + group.id + "/invite", "POST", { userId: peer.user.id });
await peer.call("community/groups/" + group.id + "/invite", "PATCH", { action: "accept" });
await owner.call("community/groups/" + group.id + "/entries", "POST",
  { kind: "TASK", title: "Tóm tắt nội dung buổi ôn", assigneeId: peer.user.id, date: plus(2) });
const questions = [{
  prompt: "Điểm chính của dàn ý là gì?", options: ["Sắp xếp các luận điểm", "Liệt kê chữ cái", "Thay thế dẫn chứng", "Bỏ qua kết luận"],
  answer: 0, explanation: "Dàn ý giúp sắp xếp thứ tự các luận điểm trước khi viết.", excerpt: "Dàn ý giúp sắp xếp các luận điểm trước khi viết.",
}];
const quiz = await owner.call("quizzes", "POST", { profileId: studyProfile.id, title: "Ôn tập cách lập dàn ý", questions });
await owner.call("quizzes/" + quiz.id + "/versions", "POST", { questions, approved: true });
await owner.call("quizzes/" + quiz.id + "/share", "POST", { groupId: group.id });

const primaryQuestions = [{
  prompt: "Cần làm gì sau khi đọc truyện?", options: ["Kể lại ý chính", "Gấp sách mà không suy nghĩ", "Chép tên tất cả các trang", "Bỏ qua câu chuyện"],
  answer: 0, explanation: "Kể lại ý chính giúp em nhớ nội dung truyện.", excerpt: "Sau khi đọc, em kể lại ý chính của truyện.",
}];
const childQuiz = await owner.call("quizzes", "POST", { profileId: primary.id, title: "Luyện đọc cùng An", questions: primaryQuestions });
await owner.call("quizzes/" + childQuiz.id + "/versions", "POST", { questions: primaryQuestions, approved: true });
console.log("Tài khoản mẫu tại " + origin);
console.log("Người dùng chính:", owner.email);
console.log("Bạn cùng nhóm:", peer.email);
console.log("Mật khẩu mẫu:", password);
