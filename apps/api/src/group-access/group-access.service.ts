import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { id } from "../shared/validation";

/** Prisma filter for study groups the account owns or has joined. */
export const groupAccess = (userId: string) => ({
  OR: [{ ownerId: userId }, { members: { some: { userId, accepted: true } } }],
});

@Injectable()
export class GroupAccessService {
  constructor(private readonly database: DatabaseService) {}

  async group(userId: string, groupId: string, ownerOnly = false) {
    const group = await this.database.client.studyGroup.findFirst({
      where: { id: id(groupId), ...(ownerOnly ? { ownerId: userId } : groupAccess(userId)) },
    });
    if (!group) throw new NotFoundException("Không tìm thấy nhóm.");
    return group;
  }

  async friend(first: string, second: string) {
    const pair = [first, second].sort().join(":");
    const connection = await this.database.client.friendship.findUnique({ where: { pair } });
    if (!connection?.accepted) throw new ForbiddenException("Hai tài khoản cần kết bạn trước.");
  }
}
