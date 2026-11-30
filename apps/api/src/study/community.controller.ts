import { Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { DatabaseService } from "../database/database.service";
import { AuthService } from "./auth.service";
import type { RequestHeaders } from "./auth.service";
import { CommunityService, groupAccess } from "./community.service";
import { GroupChatService, messageSelect, toMessage } from "./group-chat.service";
import { choice, day, id, invalid, object, optional, str } from "./validation";

const personSelect = { id: true, displayName: true, handle: true };

@ApiTags("Bạn bè và nhóm")
@Controller("community")
export class CommunityController {
  constructor(private readonly auth: AuthService, private readonly database: DatabaseService,
    private readonly community: CommunityService, private readonly chat: GroupChatService) {}

  private get db() {
    return this.database.client;
  }

  @Get("friends")
  async friends(@Req() request: RequestHeaders) {
    const user = await this.auth.full(request);
    const rows = await this.db.friendship.findMany({
      where: { OR: [{ senderId: user.id }, { recipientId: user.id }] },
    });
    const people = await this.db.user.findMany({
      where: { id: { in: rows.map((row) => row.senderId === user.id ? row.recipientId : row.senderId) } },
      select: personSelect,
    });
    const peopleById = new Map(people.map((person) => [person.id, person]));
    return rows.flatMap((row) => {
      const incoming = row.recipientId === user.id;
      const person = peopleById.get(incoming ? row.senderId : row.recipientId);
      return person ? [{ pair: row.pair, accepted: row.accepted, incoming, person }] : [];
    });
  }

  @Post("friends")
  async inviteFriend(@Req() request: RequestHeaders, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const handle = str(object(input).handle, "Tên tài khoản", 32).replace(/^@/, "").toLowerCase();
    const recipient = await this.db.user.findUnique({ where: { handle }, select: { id: true } });
    if (!recipient || recipient.id === user.id) throw new NotFoundException("Không tìm thấy tài khoản phù hợp.");
    const pair = [user.id, recipient.id].sort().join(":");
    await this.db.friendship.upsert({
      where: { pair }, create: { pair, senderId: user.id, recipientId: recipient.id }, update: {},
    });
    return { ok: true };
  }

  @Patch("friends")
  async respondFriend(@Req() request: RequestHeaders, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const body = object(input);
    const pair = str(body.pair, "Lời mời", 80);
    const action = choice(body.action, ["accept", "decline"] as const, "Phản hồi");
    const where = { pair, recipientId: user.id, accepted: false };
    const result = action === "accept"
      ? await this.db.friendship.updateMany({ where, data: { accepted: true } })
      : await this.db.friendship.deleteMany({ where });
    if (!result.count) throw new NotFoundException("Không tìm thấy lời mời.");
    return { ok: true };
  }

  @Get("groups")
  async groups(@Req() request: RequestHeaders) {
    const user = await this.auth.full(request);
    return this.chat.summaries(user.id);
  }

  @Post("groups")
  async createGroup(@Req() request: RequestHeaders, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const body = object(input);
    const name = str(body.name, "Tên nhóm", 100);
    const description = optional(body.description, "Mô tả", 500) ?? "";
    if (body.memberIds != null && !Array.isArray(body.memberIds)) invalid("Danh sách thành viên không hợp lệ.");
    const memberIds = [...new Set(((body.memberIds ?? []) as unknown[]).map((value) => id(value)))]
      .filter((memberId) => memberId !== user.id);
    if (memberIds.length > 50) invalid("Mỗi lần chỉ mời tối đa 50 người.");
    for (const memberId of memberIds) await this.community.friend(user.id, memberId);
    const actor = await this.chat.displayName(user.id);
    const group = await this.db.$transaction(async (tx) => {
      const created = await tx.studyGroup.create({ data: { ownerId: user.id, name, description } });
      // Hidden accepted row for the owner: only stores lastReadAt, filtered out of member lists and counts.
      await tx.groupMember.create({ data: { groupId: created.id, userId: user.id, accepted: true, lastReadAt: new Date() } });
      if (memberIds.length) {
        await tx.groupMember.createMany({ data: memberIds.map((userId) => ({ groupId: created.id, userId })) });
      }
      await this.chat.system(created.id, user.id, actor + " đã tạo nhóm.", tx);
      return created;
    });
    return { ...group, inviteCode: await this.chat.inviteCode(group.id) };
  }

  @Patch("groups/:groupId")
  async updateGroup(@Req() request: RequestHeaders, @Param("groupId") groupId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const group = await this.community.group(user.id, groupId, true);
    const body = object(input);
    const name = body.name === undefined ? undefined : str(body.name, "Tên nhóm", 100);
    const description = body.description === undefined ? undefined : optional(body.description, "Mô tả", 500) ?? "";
    const actor = await this.chat.displayName(user.id);
    return this.db.$transaction(async (tx) => {
      const updated = await tx.studyGroup.update({ where: { id: group.id }, data: { name, description } });
      if (name !== undefined && name !== group.name) {
        await this.chat.system(group.id, user.id, actor + " đã đổi tên nhóm thành “" + name + "”.", tx);
      }
      return updated;
    });
  }

  @Get("groups/:groupId")
  async group(@Req() request: RequestHeaders, @Param("groupId") groupId: string) {
    const user = await this.auth.full(request);
    const group = await this.db.studyGroup.findFirst({
      where: { id: id(groupId), ...groupAccess(user.id) },
      include: {
        members: { where: { OR: [{ accepted: true }, { group: { ownerId: user.id } }] } },
        entries: { orderBy: { createdAt: "desc" }, take: 100 },
        documents: { select: { document: { select: { id: true, name: true, size: true } } } },
        quizzes: { where: { quiz: { versions: { some: { approved: true } } } },
          select: { quiz: { select: { id: true, title: true } } } },
      },
    });
    if (!group) throw new NotFoundException("Không tìm thấy nhóm.");
    const members = group.members.filter((member) => member.userId !== group.ownerId);
    const people = await this.db.user.findMany({
      where: { id: { in: [group.ownerId, ...members.map((member) => member.userId)] } }, select: personSelect,
    });
    const inviteCode = group.inviteCode ?? await this.chat.inviteCode(group.id);
    return { ...group, inviteCode, members, people };
  }

  @Post("groups/:groupId/invite")
  async inviteGroup(@Req() request: RequestHeaders, @Param("groupId") groupId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const group = await this.community.group(user.id, groupId, true);
    const userId = id(object(input).userId);
    await this.community.friend(user.id, userId);
    return this.db.groupMember.upsert({ where: { groupId_userId: { groupId: group.id, userId } },
      create: { groupId: group.id, userId }, update: {} });
  }

  @Patch("groups/:groupId/invite")
  async respondGroup(@Req() request: RequestHeaders, @Param("groupId") groupId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const where = { groupId: id(groupId), userId: user.id, accepted: false };
    const action = choice(object(input).action, ["accept", "decline"] as const, "Phản hồi");
    if (action === "decline") {
      const result = await this.db.groupMember.deleteMany({ where });
      if (!result.count) throw new NotFoundException("Không tìm thấy lời mời nhóm.");
      return { ok: true };
    }
    const actor = await this.chat.displayName(user.id);
    await this.db.$transaction(async (tx) => {
      const result = await tx.groupMember.updateMany({ where, data: { accepted: true, joinedAt: new Date() } });
      if (!result.count) throw new NotFoundException("Không tìm thấy lời mời nhóm.");
      await this.chat.system(where.groupId, user.id, actor + " đã tham gia nhóm.", tx);
    });
    return { ok: true };
  }

  @Delete("groups/:groupId/members/:memberId")
  async removeMember(@Req() request: RequestHeaders, @Param("groupId") groupId: string, @Param("memberId") memberId: string) {
    const user = await this.auth.full(request);
    const group = await this.community.group(user.id, groupId, true);
    const member = id(memberId);
    if (member === group.ownerId) invalid("Không thể gỡ chủ nhóm.");
    const [actor, target] = await Promise.all([this.chat.displayName(user.id), this.chat.displayName(member)]);
    await this.db.$transaction(async (tx) => {
      const removed = await tx.groupMember.deleteMany({ where: { groupId: group.id, userId: member, accepted: true } });
      await tx.groupMember.deleteMany({ where: { groupId: group.id, userId: member } });
      await tx.groupEntry.updateMany({ where: { groupId: group.id, assigneeId: member, done: false }, data: { assigneeId: null } });
      if (removed.count) await this.chat.system(group.id, user.id, actor + " đã gỡ " + target + " khỏi nhóm.", tx);
    });
    // The removed member still knows the old link; rotate it so they cannot rejoin on their own.
    await this.chat.inviteCode(group.id, true);
    return { ok: true };
  }

  @Post("groups/:groupId/leave")
  async leave(@Req() request: RequestHeaders, @Param("groupId") groupId: string) {
    const user = await this.auth.full(request);
    const group = await this.community.group(user.id, groupId);
    if (group.ownerId === user.id) invalid("Chủ nhóm không thể rời nhóm.");
    const actor = await this.chat.displayName(user.id);
    await this.db.$transaction(async (tx) => {
      await tx.groupMember.deleteMany({ where: { groupId: group.id, userId: user.id } });
      await tx.groupEntry.updateMany({ where: { groupId: group.id, assigneeId: user.id, done: false }, data: { assigneeId: null } });
      await this.chat.system(group.id, user.id, actor + " đã rời nhóm.", tx);
    });
    return { ok: true };
  }

  @Post("groups/:groupId/entries")
  async createEntry(@Req() request: RequestHeaders, @Param("groupId") groupId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const group = await this.community.group(user.id, groupId);
    const body = object(input);
    const kind = choice(body.kind, ["POST", "EVENT", "TASK"] as const, "Loại nội dung");
    if (kind === "TASK" && group.ownerId !== user.id) throw new ForbiddenException("Chủ nhóm thực hiện phân công.");
    const assigneeId = kind === "TASK" && body.assigneeId ? id(body.assigneeId) : null;
    if (assigneeId && assigneeId !== group.ownerId && !await this.db.groupMember.findFirst({
      where: { groupId: group.id, userId: assigneeId, accepted: true },
    })) invalid("Người nhận chưa tham gia nhóm.");
    const title = str(body.title, "Tiêu đề", 150);
    const details = optional(body.details, "Nội dung", 3000) ?? "";
    const date = kind === "EVENT" || body.date ? day(body.date) : null;
    const row = await this.db.$transaction(async (tx) => {
      const entry = await tx.groupEntry.create({
        data: { groupId: group.id, authorId: user.id, assigneeId, kind, title, details, date },
      });
      return tx.groupMessage.create({
        data: { groupId: group.id, authorId: user.id, kind: kind === "POST" ? "TEXT" : kind, entryId: entry.id,
          body: (details ? title + "\n" + details : title).slice(0, 4000) },
        select: messageSelect,
      });
    });
    return toMessage(row);
  }

  @Patch("groups/:groupId/entries/:entryId")
  async updateEntry(@Req() request: RequestHeaders, @Param("groupId") groupId: string,
    @Param("entryId") entryId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const group = await this.community.group(user.id, groupId);
    const body = object(input);
    if (typeof body.done !== "boolean") invalid("Trạng thái công việc không hợp lệ.");
    const result = await this.db.groupEntry.updateMany({
      where: { id: id(entryId), groupId: group.id, kind: "TASK",
        assigneeId: group.ownerId === user.id ? undefined : user.id },
      data: { done: body.done },
    });
    if (!result.count) throw new NotFoundException("Không tìm thấy công việc được giao.");
    return { ok: true };
  }
}
