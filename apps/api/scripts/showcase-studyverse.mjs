// Creates a richly populated showcase account so every StudyVerse screen has realistic content.
// Usage (from repo root, with web + API running):
//   node apps/api/scripts/showcase-studyverse.mjs
// Optional env: STUDYVERSE_URL (default http://127.0.0.1:3000), STUDYVERSE_DEMO_PASSWORD, STUDYVERSE_INVITE_CODE.
// Browser-only data (task priorities, focus history, flashcards) is written to showcase-browser-data.js
// next to this script: paste it into the browser console once after signing in.
import { randomBytes, randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const origin = new URL(process.env.STUDYVERSE_URL ?? "http://127.0.0.1:3000").origin;
if (!["http://127.0.0.1", "http://localhost"].some((host) => origin === host || origin.startsWith(host + ":"))) {
  throw new Error("Showcase data may only be created on a local HTTP server.");
}

const suffix = randomBytes(2).toString("hex");
const password = process.env.STUDYVERSE_DEMO_PASSWORD ?? "StudyVerse@2026";
const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short" }).format(new Date());
const plus = (days) => new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);
const weekday = new Date(Date.parse(today)).getUTCDay(); // 0 = Sunday
const monday = plus(-((weekday + 6) % 7));
const onDay = (offset) => new Date(Date.parse(monday) + offset * 86_400_000).toISOString().slice(0, 10); // 0 = Monday

async function client(handle, name) {
  let cookie = "";
  const email = handle + "@studyverse.example";
  async function call(path, method = "GET", data) {
    const multipart = data instanceof FormData;
    const response = await fetch(origin + "/api/" + path, {
      method,
      headers: { cookie, ...(data === undefined || multipart ? {} : { "content-type": "application/json" }) },
      body: data === undefined || multipart ? data : JSON.stringify(data),
    });
    const next = response.headers.get("set-cookie");
    if (next) cookie = next.split(";")[0];
    const result = response.headers.get("content-type")?.includes("json") ? await response.json() : await response.text();
    if (!response.ok) throw new Error(method + " " + path + " " + response.status + " " + (result.message ?? result));
    return result;
  }
  const session = await call("auth/register", "POST", {
    name, email, handle, password, adult: true, inviteCode: process.env.STUDYVERSE_INVITE_CODE,
  });
  return { call, handle, email, user: session.user };
}

const anh = await client("minhanh_" + suffix, "Trần Minh Anh");
const khoa = await client("dangkhoa_" + suffix, "Lê Đăng Khoa");
const vy = await client("tuongvy_" + suffix, "Phạm Tường Vy");
const item = (profileId, data) => anh.call("learning/profiles/" + profileId + "/items", "POST", data);
const priorities = {};

// ---------- Profile 1: lớp 11 (main) ----------
const high = await anh.call("learning/profiles", "POST", { name: "Lớp 11A2", track: "HIGH", grade: 11 });
const term = await anh.call("learning/profiles/" + high.id + "/semesters", "POST",
  { name: "Học kỳ I · 2026–2027", startsOn: plus(-80), endsOn: plus(50) });
const subjectNames = ["Toán", "Ngữ văn", "Tiếng Anh", "Vật lý", "Hóa học", "Sinh học", "Lịch sử", "Tin học"];
const s = {};
for (const name of subjectNames) {
  s[name] = (await anh.call("learning/semesters/" + term.id + "/subjects", "POST", { name })).id;
}

// Weekly timetable (Mon–Sat), repeating to the end of term.
const timetable = [
  [0, "07:00", "08:30", "Toán"], [0, "08:45", "10:15", "Ngữ văn"], [0, "14:00", "15:30", "Tiếng Anh"],
  [1, "07:00", "08:30", "Vật lý"], [1, "08:45", "10:15", "Hóa học"], [1, "17:30", "19:00", "Toán", "Học thêm Toán"],
  [2, "07:00", "08:30", "Sinh học"], [2, "08:45", "10:15", "Tin học"], [2, "14:00", "15:30", "Ngữ văn"],
  [3, "07:00", "08:30", "Toán"], [3, "08:45", "10:15", "Lịch sử"], [3, "18:00", "19:30", "Tiếng Anh", "Câu lạc bộ tiếng Anh"],
  [4, "07:00", "08:30", "Hóa học"], [4, "08:45", "10:15", "Vật lý"], [4, "14:00", "15:30", "Tiếng Anh"],
  [5, "08:00", "10:00", "Toán", "Luyện đề Toán cuối tuần"],
];
let movable;
for (const [day, start, end, subject, title] of timetable) {
  const created = await item(high.id, {
    kind: "CLASS", title: title ?? subject, subjectId: s[subject], date: onDay(day), start, end, repeatTo: plus(50),
    details: title ? undefined : "Phòng " + (201 + subjectNames.indexOf(subject)),
  });
  if (title === "Học thêm Toán") movable = created;
}
// One class moved for next week, to show occurrence overrides.
await anh.call("learning/items/" + movable.id + "/occurrences/" + onDay(8), "PUT",
  { date: onDay(9), start: "17:30", end: "19:00" });

const tasks = [
  ["Bài tập Toán: Cấp số cộng (trang 92)", "Toán", -2, false, "P1", "Làm bài 3, 5, 7 và trình bày lời giải đầy đủ."],
  ["Nộp dàn ý bài nghị luận xã hội", "Ngữ văn", 0, false, "P1", "Chủ đề: Tinh thần tự học của học sinh hôm nay."],
  ["Học 30 từ vựng Unit 5", "Tiếng Anh", 1, false, "P2"],
  ["Báo cáo thí nghiệm con lắc đơn", "Vật lý", 2, false, "P2", "Ghi số liệu 5 lần đo, tính chu kỳ trung bình và sai số."],
  ["Cân bằng 10 phương trình oxi hóa – khử", "Hóa học", 3, false, "P3"],
  ["Thuyết trình nhóm: Chiến tranh lạnh", "Lịch sử", 5, false, "P2", "Phụ trách phần bối cảnh và 3 slide đầu."],
  ["Viết chương trình Python tính điểm trung bình", "Tin học", 6, false, "P3"],
  ["Ôn chương Di truyền học", "Sinh học", 8, false, "P4"],
  ["Đọc trước bài Đạo hàm", "Toán", 9, false, "P4"],
  ["Sửa bài kiểm tra 15 phút", "Tiếng Anh", -4, true, "P3"],
  ["Hoàn thành phiếu học tập chương 2", "Hóa học", -3, true, "P2"],
  ["Đọc tác phẩm Chí Phèo", "Ngữ văn", -1, true, "P3"],
];
for (const [title, subject, offset, done, priority, details] of tasks) {
  const created = await item(high.id, { kind: "TASK", title, subjectId: s[subject], date: plus(offset), done, details });
  priorities[created.id] = priority;
}

for (const [title, subject, offset] of [
  ["Kiểm tra giữa kỳ Toán", "Toán", 4], ["Kiểm tra 1 tiết Vật lý", "Vật lý", 7],
  ["Thi nói Tiếng Anh", "Tiếng Anh", 11], ["Kiểm tra cuối kỳ Ngữ văn", "Ngữ văn", 24],
]) await item(high.id, { kind: "EXAM", title, subjectId: s[subject], date: plus(offset) });

for (const [title, subject, value, offset] of [
  ["Kiểm tra 15 phút", "Toán", 8.5, -30], ["Kiểm tra 1 tiết", "Toán", 9, -12], ["Kiểm tra 15 phút", "Ngữ văn", 7.5, -25],
  ["Bài viết số 2", "Ngữ văn", 8, -9], ["Kiểm tra 15 phút", "Tiếng Anh", 9.5, -20], ["Kiểm tra 1 tiết", "Vật lý", 7.75, -14],
  ["Kiểm tra 15 phút", "Hóa học", 8.25, -18], ["Thực hành", "Sinh học", 9, -7], ["Kiểm tra 15 phút", "Lịch sử", 8, -16],
  ["Bài thực hành", "Tin học", 10, -5],
]) await item(high.id, { kind: "GRADE", title, subjectId: s[subject], value, date: plus(offset) });

for (const [title, subject, offset, done] of [
  ["Đạt 8.5 trung bình môn Toán học kỳ I", "Toán", 50, false],
  ["Mỗi ngày học 30 phút tiếng Anh", "Tiếng Anh", 30, false],
  ["Hoàn thành 20 đề luyện trắc nghiệm", "Vật lý", 40, false],
  ["Đọc xong 3 tác phẩm văn học trong tháng", "Ngữ văn", -2, true],
]) await item(high.id, { kind: "GOAL", title, subjectId: s[subject], date: plus(offset), done });

await item(high.id, { kind: "MILESTONE", title: "Chốt nguyện vọng khối thi", date: plus(20) });

for (const [title, subject, details] of [
  ["Công thức cấp số cộng – cấp số nhân", "Toán",
    "Cấp số cộng: uₙ = u₁ + (n − 1)d, Sₙ = n(u₁ + uₙ)/2.\nCấp số nhân: uₙ = u₁·qⁿ⁻¹, Sₙ = u₁(1 − qⁿ)/(1 − q) với q ≠ 1."],
  ["Dàn ý nghị luận xã hội", "Ngữ văn",
    "1. Mở bài: nêu vấn đề.\n2. Thân bài: giải thích – bàn luận – dẫn chứng – phản đề.\n3. Kết bài: bài học nhận thức và hành động."],
  ["Thì hiện tại hoàn thành", "Tiếng Anh",
    "S + have/has + V3. Dùng cho hành động bắt đầu trong quá khứ, còn liên quan tới hiện tại. Dấu hiệu: already, yet, since, for."],
  ["Dao động điều hòa", "Vật lý", "x = A·cos(ωt + φ). Chu kỳ con lắc đơn T = 2π√(l/g)."],
]) await item(high.id, { kind: "NOTE", title, subjectId: s[subject], details });

for (const [title, subject, details] of [
  ["Kho bài giảng Toán 11", "Toán", "https://vi.khanacademy.org/math"],
  ["Từ điển Cambridge", "Tiếng Anh", "https://dictionary.cambridge.org/vi/"],
  ["Mô phỏng PhET – Con lắc", "Vật lý", "https://phet.colorado.edu/vi/simulations/pendulum-lab"],
]) await item(high.id, { kind: "LINK", title, subjectId: s[subject], details });

// ---------- Profile 2: đại học ----------
const uni = await anh.call("learning/profiles", "POST", { name: "Năm 2 · Công nghệ thông tin", track: "UNIVERSITY" });
const past = await anh.call("learning/profiles/" + uni.id + "/semesters", "POST",
  { name: "Học kỳ 1 · 2025–2026", startsOn: plus(-300), endsOn: plus(-180) });
for (const [name, credits] of [["Nhập môn lập trình", 3], ["Toán rời rạc", 3], ["Giải tích", 4]]) {
  const subject = await anh.call("learning/semesters/" + past.id + "/subjects", "POST", { name, credits });
  await anh.call("learning/subjects/" + subject.id, "PATCH", { completed: true });
}
const now = await anh.call("learning/profiles/" + uni.id + "/semesters", "POST",
  { name: "Học kỳ 1 · 2026–2027", startsOn: plus(-80), endsOn: plus(50) });
const u = {};
for (const [name, credits] of [["Cơ sở dữ liệu", 3], ["Cấu trúc dữ liệu và giải thuật", 4], ["Mạng máy tính", 3], ["Lập trình web", 3]]) {
  u[name] = (await anh.call("learning/semesters/" + now.id + "/subjects", "POST", { name, credits })).id;
}
// Evening/weekend slots so the merged calendar stays tidy; Friday afternoon overlaps on purpose to show conflict detection.
const uniSlots = [
  [0, "19:30", "21:00", "Cơ sở dữ liệu", "B2-304"], [2, "19:30", "21:00", "Cấu trúc dữ liệu và giải thuật", "A1-201"],
  [4, "15:00", "17:00", "Lập trình web", "Phòng máy 4"], [5, "13:30", "16:00", "Mạng máy tính", "C3-105"],
];
for (const [day, start, end, subject, room] of uniSlots) {
  await item(uni.id, { kind: "CLASS", title: subject, subjectId: u[subject], date: onDay(day), start, end, repeatTo: plus(50), details: room });
}
for (const [kind, title, subject, offset, done] of [
  ["MILESTONE", "Nộp thiết kế ERD đồ án", "Cơ sở dữ liệu", 3, false],
  ["TASK", "Cài đặt cây AVL", "Cấu trúc dữ liệu và giải thuật", 5, false],
  ["TASK", "Bài lab chia mạng con", "Mạng máy tính", -1, true],
  ["MILESTONE", "Demo website nhóm", "Lập trình web", 18, false],
  ["EXAM", "Thi giữa kỳ Cấu trúc dữ liệu", "Cấu trúc dữ liệu và giải thuật", 12, false],
]) {
  const created = await item(uni.id, { kind, title, subjectId: u[subject], date: plus(offset), done });
  if (kind === "TASK") priorities[created.id] = done ? "P3" : "P2";
}

// ---------- Documents ----------
async function upload(filename, contents) {
  const form = new FormData();
  form.set("file", new Blob([contents], { type: "text/plain" }), filename);
  return anh.call("documents", "POST", form);
}
const photosynthesis = await upload("Tóm tắt quang hợp.txt",
  "Quang hợp là quá trình thực vật dùng năng lượng ánh sáng để biến nước và khí cacbonic thành chất hữu cơ. " +
  "Pha sáng diễn ra ở màng thylakoid, tạo ATP và NADPH, giải phóng oxi. Pha tối (chu trình Calvin) diễn ra ở chất nền lục lạp, cố định CO2 thành đường.");
await upload("Đề cương ôn tập Lịch sử.txt",
  "Chủ đề 1: Chiến tranh lạnh (1947–1991). Nguyên nhân, các sự kiện chính, tác động tới quan hệ quốc tế. " +
  "Chủ đề 2: Xu thế toàn cầu hóa. Biểu hiện, mặt tích cực và thách thức.");

// ---------- Quizzes ----------
const mathQuestions = [
  { prompt: "Cấp số cộng có u₁ = 2, d = 3. Số hạng u₅ bằng bao nhiêu?", options: ["14", "11", "17", "15"], answer: 0,
    explanation: "u₅ = u₁ + 4d = 2 + 12 = 14.", excerpt: "uₙ = u₁ + (n − 1)d" },
  { prompt: "Tổng 10 số hạng đầu của cấp số cộng 1, 3, 5, … là", options: ["100", "90", "110", "55"], answer: 0,
    explanation: "S₁₀ = 10(1 + 19)/2 = 100.", excerpt: "Sₙ = n(u₁ + uₙ)/2" },
  { prompt: "Cấp số nhân có u₁ = 3, q = 2. Số hạng u₄ là", options: ["24", "12", "18", "48"], answer: 0,
    explanation: "u₄ = 3·2³ = 24.", excerpt: "uₙ = u₁·qⁿ⁻¹" },
  { prompt: "Dãy nào là cấp số nhân?", options: ["2, 6, 18, 54", "1, 4, 9, 16", "3, 5, 7, 9", "1, 2, 4, 7"], answer: 0,
    explanation: "Mỗi số hạng gấp 3 lần số hạng trước.", excerpt: "uₙ₊₁ = uₙ·q" },
];
const bioQuestions = [
  { prompt: "Pha sáng của quang hợp diễn ra ở đâu?", options: ["Màng thylakoid", "Chất nền lục lạp", "Ti thể", "Nhân tế bào"], answer: 0,
    explanation: "Pha sáng diễn ra ở màng thylakoid.", excerpt: "Pha sáng diễn ra ở màng thylakoid" },
  { prompt: "Sản phẩm của pha sáng dùng cho pha tối là", options: ["ATP và NADPH", "CO2 và nước", "Glucozơ", "Oxi"], answer: 0,
    explanation: "ATP và NADPH cung cấp năng lượng cho chu trình Calvin.", excerpt: "tạo ATP và NADPH" },
  { prompt: "Khí nào được giải phóng trong quang hợp?", options: ["Oxi", "Nitơ", "Cacbonic", "Hiđro"], answer: 0,
    explanation: "Oxi được giải phóng từ quá trình phân li nước.", excerpt: "giải phóng oxi" },
];
const mathQuiz = await anh.call("quizzes", "POST", { profileId: high.id, title: "Ôn tập cấp số cộng và cấp số nhân", questions: mathQuestions });
await anh.call("quizzes/" + mathQuiz.id + "/versions", "POST", { questions: mathQuestions, approved: true });
const bioQuiz = await anh.call("quizzes", "POST", { profileId: high.id, title: "Quang hợp ở thực vật", questions: bioQuestions });
await anh.call("quizzes/" + bioQuiz.id + "/versions", "POST", { questions: bioQuestions, approved: true });

// ---------- Friends and group ----------
for (const friend of [khoa, vy]) {
  await friend.call("learning/profiles", "POST", { name: "Lớp 11A2", track: "HIGH", grade: 11 });
  await anh.call("community/friends", "POST", { handle: friend.handle });
  const [request] = await friend.call("community/friends");
  await friend.call("community/friends", "PATCH", { pair: request.pair, action: "accept" });
}
const group = await anh.call("community/groups", "POST", { name: "Nhóm ôn thi 11A2" });
for (const friend of [khoa, vy]) {
  await anh.call("community/groups/" + group.id + "/invite", "POST", { userId: friend.user.id });
  await friend.call("community/groups/" + group.id + "/invite", "PATCH", { action: "accept" });
}
await anh.call("community/groups/" + group.id + "/entries", "POST",
  { kind: "TASK", title: "Tổng hợp công thức chương Dao động", assigneeId: khoa.user.id, date: plus(2) });
await anh.call("community/groups/" + group.id + "/entries", "POST",
  { kind: "TASK", title: "Làm slide thuyết trình Lịch sử", assigneeId: vy.user.id, date: plus(4) });
await anh.call("quizzes/" + mathQuiz.id + "/share", "POST", { groupId: group.id });
await anh.call("documents/" + photosynthesis.document.id + "/share", "POST", { groupId: group.id });

// ---------- Browser-only data ----------
const focus = [];
for (let offset = -6; offset <= 0; offset++) {
  for (const minutes of offset % 2 ? [25, 25] : [25, 50]) focus.push({ id: randomUUID(), profileId: high.id, date: plus(offset), minutes });
}
const cards = [
  ["Công thức số hạng tổng quát của cấp số cộng?", "uₙ = u₁ + (n − 1)d"],
  ["“Resilient” nghĩa là gì?", "Kiên cường, nhanh hồi phục"],
  ["Chu kỳ con lắc đơn?", "T = 2π√(l/g)"],
  ["Pha tối của quang hợp còn gọi là?", "Chu trình Calvin"],
  ["Năm kết thúc Chiến tranh lạnh?", "1991"],
  ["Thì hiện tại hoàn thành: cấu trúc?", "S + have/has + V3"],
].map(([front, back], index) => ({ id: randomUUID(), front, back, due: plus(index % 3 ? index - 2 : 0), interval: index % 3 }));
const userId = anh.user.id;
const snippet = `// Dán vào Console (F12) sau khi đăng nhập ${anh.email}, rồi tải lại trang.
localStorage.setItem(${JSON.stringify("studyverse:priorities:" + userId)}, ${JSON.stringify(JSON.stringify(priorities))});
localStorage.setItem(${JSON.stringify("studyverse:focus-history:" + userId)}, ${JSON.stringify(JSON.stringify(focus))});
localStorage.setItem(${JSON.stringify("studyverse:flashcards:" + userId + ":" + high.id)}, ${JSON.stringify(JSON.stringify(cards))});
localStorage.setItem(${JSON.stringify("studyverse-profile:" + userId)}, ${JSON.stringify(high.id)});
location.reload();
`;
const snippetPath = fileURLToPath(new URL("./showcase-browser-data.js", import.meta.url));
await writeFile(snippetPath, snippet);

console.log("Dữ liệu mẫu đã tạo tại " + origin);
console.log("Đăng nhập:", anh.email);
console.log("Mật khẩu:", password);
console.log("Bạn bè:", khoa.email + ", " + vy.email, "(cùng mật khẩu)");
console.log("Dữ liệu trên trình duyệt (ưu tiên, phiên tập trung, flashcards):", snippetPath);
