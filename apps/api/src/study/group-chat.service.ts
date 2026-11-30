import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { DatabaseService } from "../database/database.service";
import type { Prisma } from "../generated/prisma/client";
import { invalid } from "./validation";

export const messageKinds = ["TEXT", "FILE", "QUIZ", "TASK", "EVENT", "SYSTEM"] as const;
export type MessageKind = (typeof messageKinds)[number];

const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codeLength = 10;

export const messageSelect = {
  id: true, kind: true, body: true, authorId: true, createdAt: true, deletedAt: true,
  replyTo: { select: { id: true, body: true, authorId: true, deletedAt: true } },
  document: { select: { id: true, name: true, size: true } },
  quiz: { select: { id: true, title: true } },
  entry: { select: { id: true, kind: true, title: true, date: true, assigneeId: true, done: true } },
} satisfies Prisma.GroupMessageSelect;

type MessageRow = Prisma.GroupMessageGetPayload<{ select: typeof messageSelect }>;
type Tx = Prisma.TransactionClient;

export function toMessage(row: MessageRow) {
  const deleted = row.deletedAt !== null;
  return {
    id: row.id,
    kind: row.kind,
    body: deleted ? "" : row.body,
    authorId: row.authorId,
    createdAt: row.createdAt,
    deleted,
    replyTo: deleted || !row.replyTo ? null : {
      id: row.replyTo.id, body: row.replyTo.deletedAt ? "" : row.replyTo.body, authorId: row.replyTo.authorId,
    },
    document: deleted ? null : row.document,
    quiz: deleted ? null : row.quiz,
    entry: deleted ? null : row.entry,
  };
}

export function inviteCodeValue(value: unknown) {
  const code = typeof value === "string" ? value.trim().toUpperCase() : "";
  if (!/^[A-Z0-9]{6,16}$/.test(code)) throw new NotFoundException("Link mời không hợp lệ hoặc đã được đổi.");
  return code;
}

function randomCode() {
  const bytes = randomBytes(codeLength);
  let code = "";
  for (const byte of bytes) code += codeAlphabet[byte % codeAlphabet.length];
  return code;
}

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

@Injectable()
export class GroupChatService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.client;
  }

  /** Accepted members (owner excluded) + the owner. Owner may also have a GroupMember row for lastReadAt. */
  async memberCount(groupId: string, ownerId: string) {
    return 1 + await this.db.groupMember.count({ where: { groupId, accepted: true, NOT: { userId: ownerId } } });
  }

  async displayName(userId: string) {
    const user = await this.db.user.findUnique({ where: { id: userId }, select: { displayName: true } });
    return user?.displayName ?? "Một thành viên";
  }

  async system(groupId: string, authorId: string, body: string, tx: Tx = this.db) {
    return tx.groupMessage.create({ data: { groupId, authorId, kind: "SYSTEM", body: body.slice(0, 4000) } });
  }

  /** Assign a fresh code (rotate = true) or make sure one exists. Retries on unique collisions. */
  async inviteCode(groupId: string, rotate = false): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = randomCode();
      try {
        const result = await this.db.studyGroup.updateMany({
          where: { id: groupId, ...(rotate ? {} : { inviteCode: null }) }, data: { inviteCode: code },
        });
        if (result.count) return code;
        const group = await this.db.studyGroup.findUnique({ where: { id: groupId }, select: { inviteCode: true } });
        if (group?.inviteCode) return group.inviteCode;
        throw new NotFoundException("Không tìm thấy nhóm.");
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
      }
    }
    throw new Error("Could not allocate a unique invite code.");
  }

  async summaries(userId: string) {
    const groups = await this.db.studyGroup.findMany({
      where: { OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
      select: { id: true, ownerId: true, name: true, description: true, createdAt: true,
        members: { where: { userId }, select: { accepted: true } } },
    });
    const accessible = groups.filter((group) => group.ownerId === userId || group.members[0]?.accepted);
    const accessibleIds = new Set(accessible.map((group) => group.id));
    const [counts, unreadRows, lastRows] = accessible.length ? await Promise.all([
      this.db.$queryRaw<{ groupId: string; members: number }[]>`
        SELECT gm."groupId", COUNT(*)::int AS "members"
        FROM "group_members" gm JOIN "study_groups" g ON g."id" = gm."groupId"
        WHERE gm."accepted" = true AND gm."userId" <> g."ownerId"
          AND gm."groupId" IN (SELECT "groupId" FROM "group_members" WHERE "userId" = ${userId}::uuid AND "accepted" = true
            UNION SELECT "id" FROM "study_groups" WHERE "ownerId" = ${userId}::uuid)
        GROUP BY gm."groupId"`,
      this.db.$queryRaw<{ groupId: string; unread: number }[]>`
        SELECT g."id" AS "groupId", COUNT(m."id")::int AS "unread"
        FROM "study_groups" g
        LEFT JOIN "group_members" gm ON gm."groupId" = g."id" AND gm."userId" = ${userId}::uuid
        JOIN "group_messages" m ON m."groupId" = g."id"
          AND m."authorId" <> ${userId}::uuid AND m."deletedAt" IS NULL
          AND m."createdAt" > COALESCE(gm."lastReadAt", gm."joinedAt", g."createdAt")
        WHERE g."ownerId" = ${userId}::uuid OR gm."accepted" = true
        GROUP BY g."id"`,
      this.db.$queryRaw<{ groupId: string; body: string; kind: string; authorId: string; authorName: string | null; createdAt: Date }[]>`
        SELECT DISTINCT ON (m."groupId") m."groupId", m."body", m."kind", m."authorId", u."display_name" AS "authorName", m."createdAt"
        FROM "group_messages" m
        JOIN "study_groups" g ON g."id" = m."groupId"
        LEFT JOIN "group_members" gm ON gm."groupId" = g."id" AND gm."userId" = ${userId}::uuid
        LEFT JOIN "users" u ON u."id" = m."authorId"
        WHERE m."deletedAt" IS NULL AND (g."ownerId" = ${userId}::uuid OR gm."accepted" = true)
        ORDER BY m."groupId", m."createdAt" DESC, m."id" DESC`,
    ]) : [[], [], []];
    const countById = new Map(counts.map((row) => [row.groupId, row.members]));
    const unreadById = new Map(unreadRows.map((row) => [row.groupId, row.unread]));
    const lastById = new Map(lastRows.map((row) => [row.groupId, row]));
    return groups.map((group) => {
      const open = accessibleIds.has(group.id);
      const last = open ? lastById.get(group.id) : undefined;
      return {
        id: group.id, ownerId: group.ownerId, name: group.name, description: group.description,
        members: group.ownerId === userId ? [] : group.members,
        memberCount: 1 + (countById.get(group.id) ?? 0),
        unread: open ? unreadById.get(group.id) ?? 0 : 0,
        lastMessage: last ? { body: last.body, kind: last.kind, authorId: last.authorId, authorName: last.authorName ?? "Một thành viên",
          createdAt: new Date(last.createdAt) } : null,
        sortAt: (last ? new Date(last.createdAt) : group.createdAt).getTime(),
      };
    }).sort((a, b) => b.sortAt - a.sortAt || a.name.localeCompare(b.name))
      .map(({ sortAt: _sortAt, ...summary }) => summary);
  }

  async messages(groupId: string, query: { before?: unknown; after?: unknown; limit?: unknown }) {
    const limit = query.limit === undefined || query.limit === "" ? 50 : Number(query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) invalid("Số tin nhắn không hợp lệ.");
    const before = this.instant(query.before);
    const after = this.instant(query.after);
    const createdAt = before || after ? { ...(before ? { lt: before } : {}), ...(after ? { gt: after } : {}) } : undefined;
    const where = { groupId, createdAt };
    if (after && !before) {
      const rows = await this.db.groupMessage.findMany({
        where, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: limit + 1, select: messageSelect,
      });
      return { messages: rows.slice(0, limit).map(toMessage), hasMore: rows.length > limit };
    }
    const rows = await this.db.groupMessage.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: limit + 1, select: messageSelect,
    });
    return { messages: rows.slice(0, limit).reverse().map(toMessage), hasMore: rows.length > limit };
  }

  private instant(value: unknown) {
    if (value === undefined || value === "") return undefined;
    const time = typeof value === "string" ? Date.parse(value) : NaN;
    if (!Number.isFinite(time)) invalid("Thời điểm không hợp lệ.");
    return new Date(time);
  }

  async send(userId: string, groupId: string, input: Record<string, unknown>) {
    const rawBody = input.body;
    if (rawBody != null && typeof rawBody !== "string") invalid("Nội dung tin nhắn không hợp lệ.");
    const body = (rawBody ?? "").trim();
    if (body.length > 4000) invalid("Tin nhắn tối đa 4000 ký tự.");
    const pick = (value: unknown) => value === undefined || value === null || value === "" ? null : value;
    const documentId = pick(input.documentId);
    const quizId = pick(input.quizId);
    const replyToId = pick(input.replyToId);
    const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
    for (const value of [documentId, quizId, replyToId]) {
      if (value !== null && (typeof value !== "string" || !uuid.test(value))) invalid("Mã bản ghi không hợp lệ.");
    }
    if (documentId && quizId) invalid("Mỗi tin nhắn chỉ đính kèm một tệp hoặc một đề.");
    if (!body && !documentId && !quizId) invalid("Tin nhắn cần có nội dung, tệp hoặc đề.");
    if (replyToId && !await this.db.groupMessage.findFirst({ where: { id: replyToId as string, groupId }, select: { id: true } })) {
      throw new NotFoundException("Không tìm thấy tin nhắn được trả lời.");
    }
    if (documentId && !await this.db.document.findFirst({ where: { id: documentId as string, ownerId: userId }, select: { id: true } })) {
      throw new NotFoundException("Không tìm thấy tài liệu.");
    }
    if (quizId) {
      const quiz = await this.db.quiz.findFirst({
        where: { id: quizId as string, profile: { userId, archived: false } },
        select: { id: true, profile: { select: { track: true } }, versions: { where: { approved: true }, take: 1, select: { id: true } } },
      });
      if (!quiz) throw new NotFoundException("Không tìm thấy đề.");
      if (quiz.profile.track === "PRIMARY") throw new ForbiddenException("Đề của hồ sơ tiểu học được giữ riêng tư.");
      if (!quiz.versions.length) invalid("Hãy duyệt đề trước khi chia sẻ.");
    }
    const kind: MessageKind = documentId ? "FILE" : quizId ? "QUIZ" : "TEXT";
    const row = await this.db.$transaction(async (tx) => {
      if (documentId) {
        const key = { documentId: documentId as string, groupId };
        await tx.documentShare.upsert({ where: { documentId_groupId: key }, create: key, update: {} });
      }
      if (quizId) {
        const key = { quizId: quizId as string, groupId };
        await tx.quizShare.upsert({ where: { quizId_groupId: key }, create: key, update: {} });
      }
      return tx.groupMessage.create({
        data: { groupId, authorId: userId, kind, body, documentId: documentId as string | null,
          quizId: quizId as string | null, replyToId: replyToId as string | null },
        select: messageSelect,
      });
    });
    return toMessage(row);
  }

  async remove(userId: string, groupId: string, messageId: string) {
    const message = await this.db.groupMessage.findFirst({ where: { id: messageId, groupId }, select: { authorId: true, kind: true, deletedAt: true } });
    if (!message) throw new NotFoundException("Không tìm thấy tin nhắn.");
    if (message.authorId !== userId || message.kind === "SYSTEM") throw new ForbiddenException("Chỉ người gửi mới xóa được tin nhắn này.");
    if (!message.deletedAt) await this.db.groupMessage.update({ where: { id: messageId }, data: { deletedAt: new Date() } });
    return { ok: true };
  }

  /** Owner has no invitation row; a hidden accepted row is created only to store lastReadAt. */
  async markRead(userId: string, groupId: string) {
    const lastReadAt = new Date();
    await this.db.groupMember.upsert({
      where: { groupId_userId: { groupId, userId } },
      create: { groupId, userId, accepted: true, lastReadAt }, update: { lastReadAt },
    });
    return { ok: true, lastReadAt };
  }

  async joinPreview(userId: string, code: string) {
    const group = await this.db.studyGroup.findUnique({
      where: { inviteCode: inviteCodeValue(code) },
      select: { id: true, name: true, ownerId: true, members: { where: { userId }, select: { accepted: true } } },
    });
    if (!group) throw new NotFoundException("Link mời không hợp lệ hoặc đã được đổi.");
    return { id: group.id, name: group.name, memberCount: await this.memberCount(group.id, group.ownerId),
      joined: group.ownerId === userId || Boolean(group.members[0]?.accepted) };
  }

  async join(userId: string, code: string) {
    const preview = await this.joinPreview(userId, code);
    if (preview.joined) return preview;
    const name = await this.displayName(userId);
    await this.db.$transaction(async (tx) => {
      const key = { groupId: preview.id, userId };
      const now = new Date();
      await tx.groupMember.upsert({ where: { groupId_userId: key },
        create: { ...key, accepted: true, joinedAt: now }, update: { accepted: true, joinedAt: now } });
      await this.system(preview.id, userId, name + " đã tham gia nhóm.", tx);
    });
    return { ...preview, memberCount: preview.memberCount + 1, joined: true };
  }
}
