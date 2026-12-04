import { Body, Controller, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AuthService } from "../auth/auth.service";
import type { RequestHeaders } from "../auth/auth.service";
import { DatabaseService } from "../database/database.service";
import { maxSourceText } from "../documents/documents.service";
import { GroupAccessService, groupAccess } from "../group-access/group-access.service";
import { ProfilesService } from "../learning/profiles.service";
import { id, invalid, number, object, str } from "../shared/validation";
import { generateQuestions, validateQuestions } from "./quiz-generation";
import { QuizzesService } from "./quizzes.service";

const versionOrder = [{ createdAt: "desc" }, { id: "desc" }] as const;

function canPlay(userId: string, childProfileId: string | null) {
  if (childProfileId) return { profileId: childProfileId, profile: { userId, archived: false } };
  return { OR: [{ profile: { userId, archived: false } },
    { shares: { some: { group: groupAccess(userId) } } }] };
}

@ApiTags("Đề luyện tập")
@Controller("quizzes")
export class QuizzesController {
  constructor(private readonly auth: AuthService, private readonly database: DatabaseService,
    private readonly groups: GroupAccessService, private readonly profiles: ProfilesService,
    private readonly quizzes: QuizzesService) {}

  private get db() {
    return this.database.client;
  }

  @Get()
  async list(@Req() request: RequestHeaders) {
    const session = await this.auth.require(request);
    const playable = canPlay(session.userId, session.profileId);
    const quizzes = await this.db.quiz.findMany({
      where: { ...playable, ...(session.profileId ? { versions: { some: { approved: true } } } : {}) },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, profileId: true, profile: { select: { userId: true } },
        versions: { where: { approved: true }, take: 1, select: { id: true } } },
    });
    return quizzes.filter((quiz) => quiz.versions.length || quiz.profile.userId === session.userId)
      .map(({ id, title, profileId, profile, versions }) => ({
        id, title, profileId: profile.userId === session.userId ? profileId : null,
        editable: !session.profileId && profile.userId === session.userId, approved: versions.length > 0,
      }));
  }

  @Post()
  async create(@Req() request: RequestHeaders, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const body = object(input);
    const profile = await this.profiles.find(user.id, id(body.profileId));
    const title = str(body.title, "Tên đề", 120);
    const questions = body.questions
      ? validateQuestions(body.questions)
      : await generateQuestions(str(body.text, "Văn bản nguồn", maxSourceText, 120),
        body.count === undefined ? 10 : number(body.count, "Số câu", 1, 15, true), user.adult);
    return this.quizzes.create(profile.id, title, questions);
  }

  @Get("history")
  async history(@Req() request: RequestHeaders) {
    const session = await this.auth.require(request);
    const rows = await this.db.attempt.findMany({
      where: { profileId: session.profileId ?? undefined, profile: { userId: session.userId }, gradedAt: { not: null } },
      orderBy: { gradedAt: "desc" }, take: 100,
      select: { id: true, score: true, gradedAt: true,
        version: { select: { quiz: { select: { id: true, title: true } } } } },
    });
    return rows.map(({ id, score, gradedAt, version }) => ({ id, score, gradedAt, quiz: version.quiz }));
  }

  @Get(":quizId/editor")
  async editor(@Req() request: RequestHeaders, @Param("quizId") quizId: string) {
    const user = await this.auth.full(request);
    const quiz = await this.ownedQuiz(user.id, quizId);
    const version = await this.db.quizVersion.findFirst({ where: { quizId: quiz.id }, orderBy: [...versionOrder] });
    return { ...quiz, version };
  }

  @Post(":quizId/versions")
  async save(@Req() request: RequestHeaders, @Param("quizId") quizId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const quiz = await this.ownedQuiz(user.id, quizId);
    const body = object(input);
    const questions = validateQuestions(body.questions);
    return this.db.quizVersion.create({ data: { quizId: quiz.id, approved: body.approved === true,
      questions: questions.map((question) => ({ ...question })) } });
  }

  @Post(":quizId/share")
  async share(@Req() request: RequestHeaders, @Param("quizId") quizId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const quiz = await this.ownedQuiz(user.id, quizId);
    if (quiz.profile.track === "PRIMARY") throw new ForbiddenException("Đề của hồ sơ tiểu học được giữ riêng tư.");
    const group = await this.groups.group(user.id, id(object(input).groupId));
    if (!await this.db.quizVersion.findFirst({ where: { quizId: quiz.id, approved: true } })) {
      invalid("Hãy duyệt đề trước khi chia sẻ.");
    }
    await this.quizzes.share(quiz.id, group.id);
    return { ok: true };
  }

  @Post(":quizId/start")
  async start(@Req() request: RequestHeaders, @Param("quizId") quizId: string, @Body() input: unknown) {
    const session = await this.auth.require(request);
    const requestedProfile = id(object(input).profileId);
    if (session.profileId && session.profileId !== requestedProfile) throw new ForbiddenException();
    const profile = await this.profiles.find(session.userId, requestedProfile);
    const quiz = await this.db.quiz.findFirst({
      where: { id: id(quizId), ...canPlay(session.userId, session.profileId) },
      include: { versions: { where: { approved: true }, orderBy: [...versionOrder], take: 1 } },
    });
    const version = quiz?.versions[0];
    if (!quiz || !version) throw new NotFoundException("Không tìm thấy đề đã duyệt.");
    const attempt = await this.db.attempt.create({ data: { versionId: version.id, profileId: profile.id } });
    const questions = validateQuestions(version.questions).map(({ prompt, options }) => ({ prompt, options }));
    return { id: attempt.id, title: quiz.title, questions };
  }

  @Get("attempts/:attemptId")
  async result(@Req() request: RequestHeaders, @Param("attemptId") attemptId: string) {
    const session = await this.auth.require(request);
    const attempt = await this.accessibleAttempt(session.userId, session.profileId, attemptId);
    if (attempt.score === null) throw new NotFoundException("Bài chưa được chấm.");
    return this.resultOf(attempt.score, validateQuestions(attempt.version.questions), attempt.answers);
  }

  @Patch("attempts/:attemptId")
  async submit(@Req() request: RequestHeaders, @Param("attemptId") attemptId: string, @Body() input: unknown) {
    const session = await this.auth.require(request);
    const attempt = await this.accessibleAttempt(session.userId, session.profileId, attemptId);
    const questions = validateQuestions(attempt.version.questions);
    if (attempt.score !== null) return this.resultOf(attempt.score, questions, attempt.answers);
    const raw = object(input).answers;
    if (!Array.isArray(raw) || raw.length !== questions.length) invalid("Hãy trả lời tất cả câu hỏi.");
    const answers = raw.map((answer) => number(answer, "Lựa chọn", 0, 3, true));
    const score = questions.filter((question, index) => question.answer === answers[index]).length;
    const updated = await this.db.attempt.updateMany({
      where: { id: attempt.id, gradedAt: null }, data: { answers, score, gradedAt: new Date() },
    });
    if (updated.count) return this.resultOf(score, questions, answers);
    const saved = await this.accessibleAttempt(session.userId, session.profileId, attemptId);
    return this.resultOf(saved.score ?? 0, questions, saved.answers);
  }

  private resultOf(score: number, questions: ReturnType<typeof validateQuestions>, answers: unknown) {
    return { score, total: questions.length, questions, answers };
  }

  private async ownedQuiz(userId: string, quizId: string) {
    const quiz = await this.db.quiz.findFirst({
      where: { id: id(quizId), profile: { userId, archived: false } },
      include: { profile: { select: { track: true } } },
    });
    if (!quiz) throw new NotFoundException("Không tìm thấy đề của bạn.");
    return quiz;
  }

  private async accessibleAttempt(userId: string, profileId: string | null, attemptId: string) {
    const attempt = await this.db.attempt.findFirst({
      where: { id: id(attemptId), profileId: profileId ?? undefined, profile: { userId },
        version: { quiz: canPlay(userId, profileId) } },
      include: { version: { select: { questions: true } } },
    });
    if (!attempt) throw new NotFoundException("Không tìm thấy lượt làm bài.");
    return attempt;
  }
}
