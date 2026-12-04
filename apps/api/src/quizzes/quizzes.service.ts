import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import type { Prisma } from "../generated/prisma/client";
import { invalid } from "../shared/validation";
import type { Question } from "./quiz-generation";

/** Quiz writes and checks shared with other modules (AI drafts, group chat). */
@Injectable()
export class QuizzesService {
  constructor(private readonly database: DatabaseService) {}

  /** New quiz with one unapproved version; returns the quiz with its versions. */
  create(profileId: string, title: string, questions: Question[]) {
    return this.database.client.quiz.create({ data: { profileId, title,
      versions: { create: { questions: questions.map((question) => ({ ...question })) } } },
      include: { versions: true } });
  }

  /** New quiz with one approved version; returns only id and title. */
  createApproved(profileId: string, title: string, questions: Question[]) {
    return this.database.client.quiz.create({
      data: { profileId, title,
        versions: { create: { approved: true, questions: questions.map((question) => ({ ...question })) } } },
      select: { id: true, title: true },
    });
  }

  /** Checks that the account may share the quiz with a group: own active profile, not PRIMARY, has an approved version. */
  async requireShareable(userId: string, quizId: string) {
    const quiz = await this.database.client.quiz.findFirst({
      where: { id: quizId, profile: { userId, archived: false } },
      select: { id: true, profile: { select: { track: true } }, versions: { where: { approved: true }, take: 1, select: { id: true } } },
    });
    if (!quiz) throw new NotFoundException("Không tìm thấy đề.");
    if (quiz.profile.track === "PRIMARY") throw new ForbiddenException("Đề của hồ sơ tiểu học được giữ riêng tư.");
    if (!quiz.versions.length) invalid("Hãy duyệt đề trước khi chia sẻ.");
    return { id: quiz.id };
  }

  /** Shares a quiz with a group (idempotent). Pass `tx` to run inside an existing transaction. */
  async share(quizId: string, groupId: string, tx: Prisma.TransactionClient = this.database.client) {
    const key = { quizId, groupId };
    await tx.quizShare.upsert({ where: { quizId_groupId: key }, create: key, update: {} });
  }
}
