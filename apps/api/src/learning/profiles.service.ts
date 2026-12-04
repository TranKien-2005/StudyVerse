import { Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { id } from "../shared/validation";

/** Study profile lookups shared with other modules. Every lookup is scoped to the owning account. */
@Injectable()
export class ProfilesService {
  constructor(private readonly database: DatabaseService) {}

  /** The account's profile (archived profiles only when includeArchived), or 404. */
  async find(userId: string, profileId: string, includeArchived = false) {
    const profile = await this.database.client.studyProfile.findFirst({
      where: { id: id(profileId), userId, archived: includeArchived ? undefined : false },
    });
    if (!profile) throw new NotFoundException("Không tìm thấy hồ sơ học tập.");
    return profile;
  }

  /** The account's active profile with its semesters (newest first), or 404. */
  async findWithSemesters(userId: string, profileId: string) {
    const profile = await this.database.client.studyProfile.findFirst({
      where: { id: id(profileId), userId, archived: false },
      include: { semesters: { orderBy: { startsOn: "desc" } } },
    });
    if (!profile) throw new NotFoundException("Không tìm thấy hồ sơ học tập.");
    return profile;
  }
}
