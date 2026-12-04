import { Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Put, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { DatabaseService } from "../database/database.service";
import { ItemKind } from "../generated/prisma/client";
import { AuthService } from "../auth/auth.service";
import type { RequestHeaders } from "../auth/auth.service";
import { currentSemester, daysBetween, today } from "../shared/dates";
import { day, id, invalid, number, object, optional, str, time } from "../shared/validation";
import { itemData } from "./item-data";
import { profileData } from "./profile-data";
import { ProfilesService } from "./profiles.service";

const childKinds: ItemKind[] = ["CLASS", "TASK", "EXAM", "GOAL", "MILESTONE"];

@ApiTags("Học tập")
@Controller("learning")
export class LearningController {
  constructor(private readonly auth: AuthService, private readonly database: DatabaseService,
    private readonly profiles: ProfilesService) {}

  private get db() {
    return this.database.client;
  }

  @Get("profiles")
  async list(@Req() request: RequestHeaders) {
    const session = await this.auth.require(request);
    return this.db.studyProfile.findMany({
      where: { userId: session.userId, ...(session.profileId ? { id: session.profileId, archived: false } : {}) },
      orderBy: [{ archived: "asc" }, { name: "asc" }],
      include: {
        semesters: { orderBy: { startsOn: "desc" }, include: { subjects: { orderBy: { name: "asc" } } } },
        items: {
          where: session.profileId ? { kind: { in: childKinds } } : undefined,
          include: { overrides: true }, orderBy: [{ date: "asc" }, { title: "asc" }],
        },
      },
    });
  }

  @Post("profiles")
  async createProfile(@Req() request: RequestHeaders, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const data = profileData(object(input), user.adult);
    return this.db.studyProfile.create({ data: { ...data, userId: user.id } });
  }

  @Patch("profiles/:profileId")
  async updateProfile(@Req() request: RequestHeaders, @Param("profileId") profileId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const profile = await this.profiles.find(user.id, profileId, true);
    const body = object(input);
    return this.db.studyProfile.update({
      where: { id: profile.id },
      data: {
        name: body.name === undefined ? undefined : str(body.name, "Tên hồ sơ", 100),
        archived: typeof body.archived === "boolean" ? body.archived : undefined,
      },
    });
  }

  @Post("profiles/:profileId/semesters")
  async createSemester(@Req() request: RequestHeaders, @Param("profileId") profileId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const profile = await this.profiles.find(user.id, profileId);
    const body = object(input);
    const start = day(body.startsOn);
    const end = day(body.endsOn);
    if (end < start) invalid("Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.");
    return this.db.semester.create({
      data: { userId: user.id, profileId: profile.id, name: str(body.name, "Tên học kỳ", 100),
        startsOn: new Date(start), endsOn: new Date(end) },
    });
  }

  @Post("semesters/:semesterId/subjects")
  async createSubject(@Req() request: RequestHeaders, @Param("semesterId") semesterId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const semester = await this.db.semester.findFirst({
      where: { id: id(semesterId), profile: { userId: user.id, archived: false } },
    });
    if (!semester) throw new NotFoundException("Không tìm thấy học kỳ.");
    const body = object(input);
    return this.db.subject.create({
      data: { name: str(body.name, "Tên môn", 150), semesterId: semester.id,
        credits: body.credits == null ? null : number(body.credits, "Tín chỉ", 0, 60, true) },
    });
  }

  @Patch("subjects/:subjectId")
  async updateSubject(@Req() request: RequestHeaders, @Param("subjectId") subjectId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const subject = await this.db.subject.findFirst({
      where: { id: id(subjectId), semester: { profile: { userId: user.id, archived: false } } },
    });
    if (!subject) throw new NotFoundException("Không tìm thấy môn học.");
    return this.db.subject.update({ where: { id: subject.id }, data: { completed: object(input).completed === true } });
  }

  @Post("profiles/:profileId/items")
  async addItem(@Req() request: RequestHeaders, @Param("profileId") profileId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const profile = await this.profiles.find(user.id, profileId);
    const body = object(input);
    const subjectId = await this.subjectId(profile.id, body.subjectId);
    return this.db.studyItem.create({ data: { ...itemData(body), subjectId, profileId: profile.id } });
  }

  @Post("profiles/:profileId/items/bulk")
  async addItems(@Req() request: RequestHeaders, @Param("profileId") profileId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const profile = await this.profiles.find(user.id, profileId);
    const raw = object(input).items;
    if (!Array.isArray(raw) || raw.length < 1 || raw.length > 200) invalid("Hãy gửi từ 1 đến 200 mục.");
    const rows = raw.map((value, index) => {
      try {
        const body = object(value);
        const subjectId = body.subjectId ? id(body.subjectId) : null;
        const subject = subjectId ? null : optional(body.subject, "Tên môn", 150) ?? null;
        return { data: itemData(body), subjectId, subject };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Dữ liệu không hợp lệ.";
        invalid("Mục " + (index + 1) + ": " + message);
      }
    });
    const ids = [...new Set(rows.flatMap((row) => row.subjectId ? [row.subjectId] : []))];
    if (ids.length && await this.db.subject.count({ where: { id: { in: ids }, semester: { profileId: profile.id } } }) !== ids.length) {
      invalid("Môn học không thuộc hồ sơ này.");
    }
    const semesters = await this.db.semester.findMany({ where: { profileId: profile.id }, orderBy: { startsOn: "desc" },
      include: { subjects: { select: { id: true, name: true } } } });
    const semester = currentSemester(semesters, today()) ?? semesters[0];
    return this.db.$transaction(async (tx) => {
      const byName = new Map(semester?.subjects.map((subject) => [subject.name.toLocaleLowerCase("vi"), subject.id]) ?? []);
      let subjectsCreated = 0;
      const data = [];
      for (const row of rows) {
        let subjectId = row.subjectId;
        if (!subjectId && row.subject && semester) {
          const key = row.subject.toLocaleLowerCase("vi");
          subjectId = byName.get(key) ?? null;
          if (!subjectId) {
            subjectId = (await tx.subject.create({ data: { name: row.subject, semesterId: semester.id } })).id;
            byName.set(key, subjectId);
            subjectsCreated += 1;
          }
        }
        data.push({ ...row.data, subjectId, profileId: profile.id });
      }
      const { count } = await tx.studyItem.createMany({ data });
      return { created: count, subjectsCreated };
    });
  }

  @Patch("items/:itemId")
  async updateItem(@Req() request: RequestHeaders, @Param("itemId") itemId: string, @Body() input: unknown) {
    const session = await this.auth.require(request);
    const item = await this.item(session.userId, itemId, session.profileId);
    const body = object(input);
    if (session.profileId && (Object.keys(body).length !== 1 || typeof body.done !== "boolean" ||
        !(["TASK", "GOAL", "MILESTONE"] as ItemKind[]).includes(item.kind))) throw new ForbiddenException();
    if (Object.keys(body).length === 1 && typeof body.done === "boolean") {
      return this.db.studyItem.update({ where: { id: item.id }, data: { done: body.done } });
    }
    const data = itemData({ ...item, ...body });
    const subjectId = body.subjectId === undefined ? item.subjectId : await this.subjectId(item.profileId, body.subjectId);
    return this.db.$transaction(async (tx) => {
      if (item.date !== data.date || item.repeatTo !== data.repeatTo) {
        await tx.occurrenceOverride.deleteMany({ where: { itemId: item.id } });
      }
      return tx.studyItem.update({ where: { id: item.id }, data: { ...data, subjectId } });
    });
  }

  @Delete("items/:itemId")
  async removeItem(@Req() request: RequestHeaders, @Param("itemId") itemId: string) {
    const user = await this.auth.full(request);
    const item = await this.item(user.id, itemId);
    await this.db.studyItem.delete({ where: { id: item.id } });
    return { ok: true };
  }

  @Put("items/:itemId/occurrences/:originalDate")
  async moveOccurrence(@Req() request: RequestHeaders, @Param("itemId") itemId: string,
    @Param("originalDate") originalDate: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const item = await this.item(user.id, itemId);
    const original = day(originalDate);
    if (!item.date || !item.start || !item.repeatTo || original < item.date || original > item.repeatTo ||
        daysBetween(item.date, original) % 7 !== 0) invalid("Buổi này không có trong lịch lặp.");
    const body = object(input);
    const data = { date: day(body.date), start: time(body.start), end: time(body.end) };
    if (data.start >= data.end) invalid("Giờ kết thúc phải sau giờ bắt đầu.");
    return this.db.occurrenceOverride.upsert({
      where: { itemId_originalDate: { itemId: item.id, originalDate: original } },
      create: { ...data, itemId: item.id, originalDate: original }, update: data,
    });
  }

  private async item(userId: string, itemId: string, profileId?: string | null) {
    const item = await this.db.studyItem.findFirst({
      where: { id: id(itemId), profileId: profileId ?? undefined, profile: { userId, archived: false } },
    });
    if (!item) throw new NotFoundException("Không tìm thấy mục học tập.");
    return item;
  }

  private async subjectId(profileId: string, value: unknown) {
    if (!value) return null;
    const subject = await this.db.subject.findFirst({ where: { id: id(value), semester: { profileId } } });
    if (!subject) invalid("Môn học không thuộc hồ sơ này.");
    return subject.id;
  }
}
