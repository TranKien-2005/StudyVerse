import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { DatabaseService } from "../database/database.service";
import type { User } from "../generated/prisma/client";
import { profileData } from "../learning/profile-data";
import { invalid, object, str } from "../shared/validation";

const derive = promisify(scrypt);
const sessionAge = 60 * 60 * 24 * 14;

export interface RequestHeaders {
  headers: Record<string, string | string[] | undefined>;
}

export interface CookieResponse {
  setHeader(name: string, value: string): void;
}

function tokenFrom(request: RequestHeaders): string | undefined {
  const cookie = request.headers.cookie;
  return typeof cookie === "string" ? /(?:^|;\s*)studyverse=([a-f0-9]{64})(?:;|$)/.exec(cookie)?.[1] : undefined;
}

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function setCookie(response: CookieResponse, value: string, age: number) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader("Set-Cookie", "studyverse=" + value + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + age + secure);
}

function passwordValue(value: unknown) {
  if (typeof value !== "string" || value.length < 8 || value.length > 128) invalid("Mật khẩu cần từ 8 đến 128 ký tự.");
  return value;
}

async function makePassword(password: string, salt = randomBytes(16).toString("hex")) {
  const key = await derive(password, salt, 64) as Buffer;
  return salt + ":" + key.toString("hex");
}

async function passwordMatches(password: string, stored: string | null) {
  const salt = stored?.split(":")[0] ?? "a109c6dd65b63692bf43afc3e32fd1df";
  const candidate = await makePassword(password, salt);
  return Boolean(stored && candidate.length === stored.length &&
    timingSafeEqual(Buffer.from(candidate), Buffer.from(stored)));
}

/** Public fields of another account shown in friend lists and group member lists. */
export const personSelect = { id: true, displayName: true, handle: true };

export function publicUser(user: User) {
  return { id: user.id, name: user.displayName, handle: user.handle, adult: user.adult };
}

@Injectable()
export class AuthService {
  constructor(private readonly database: DatabaseService) {}

  async register(body: Record<string, unknown>, response: CookieResponse) {
    const invite = process.env.STUDYVERSE_INVITE_CODE;
    if (invite && (typeof body.inviteCode !== "string" ||
      !timingSafeEqual(Buffer.from(hash(invite)), Buffer.from(hash(body.inviteCode.trim()))))) {
      throw new ForbiddenException("Bạn cần mã mời để tạo tài khoản thử nghiệm.");
    }
    const email = str(body.email, "Email", 254).toLowerCase();
    const handle = str(body.handle, "Tên tài khoản", 32, 3).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[a-z0-9_]+$/.test(handle)) {
      invalid("Hãy nhập email và tên tài khoản hợp lệ. Tên tài khoản dùng chữ không dấu, số và dấu gạch dưới.");
    }
    const displayName = str(body.name, "Tên hiển thị", 100);
    const adult = body.adult === true;
    const profile = body.profile === undefined ? undefined : profileData(object(body.profile), adult);
    const passwordHash = await makePassword(passwordValue(body.password));
    try {
      const user = await this.database.client.user.create({
        data: { email, handle, displayName, passwordHash, adult,
          profiles: profile && { create: profile } },
      });
      return this.issue(user, response);
    } catch (error) {
      if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
        throw new ConflictException("Email hoặc tên tài khoản đã được sử dụng.");
      }
      throw error;
    }
  }

  async login(body: Record<string, unknown>, response: CookieResponse) {
    const email = str(body.email, "Email", 254).toLowerCase();
    const password = passwordValue(body.password);
    const user = await this.database.client.user.findUnique({ where: { email } });
    if (!await passwordMatches(password, user?.passwordHash ?? null) || !user) {
      throw new UnauthorizedException("Email hoặc mật khẩu chưa đúng.");
    }
    return this.issue(user, response);
  }

  async require(request: RequestHeaders) {
    const token = tokenFrom(request);
    const row = token && await this.database.client.session.findUnique({
      where: { token: hash(token) }, include: { user: true },
    });
    if (!row || row.expiresAt <= new Date()) throw new UnauthorizedException("Vui lòng đăng nhập.");
    return row;
  }

  async full(request: RequestHeaders) {
    const session = await this.require(request);
    if (session.profileId) throw new ForbiddenException("Hãy mở chế độ phụ huynh để thực hiện thao tác này.");
    return session.user;
  }

  async child(request: RequestHeaders, response: CookieResponse, profileId: string) {
    const session = await this.require(request);
    if (session.profileId || !session.user.adult) throw new ForbiddenException();
    const profile = await this.database.client.studyProfile.findFirst({
      where: { id: profileId, userId: session.userId, track: "PRIMARY", archived: false },
    });
    if (!profile) throw new ForbiddenException();
    return this.issue(session.user, response, profile.id, session.token);
  }

  async parent(request: RequestHeaders, response: CookieResponse, password: unknown) {
    const session = await this.require(request);
    if (!session.profileId || !await passwordMatches(passwordValue(password), session.user.passwordHash)) {
      throw new UnauthorizedException("Mật khẩu phụ huynh chưa đúng.");
    }
    return this.issue(session.user, response, undefined, session.token);
  }

  async logout(request: RequestHeaders, response: CookieResponse) {
    const token = tokenFrom(request);
    if (token) await this.database.client.session.deleteMany({ where: { token: hash(token) } });
    setCookie(response, "", 0);
    return { ok: true };
  }

  /** Public profile of the given accounts (see personSelect). */
  people(ids: string[]) {
    return this.database.client.user.findMany({ where: { id: { in: ids } }, select: personSelect });
  }

  /** Account id for a handle (already lowercased, without the leading @). */
  findByHandle(handle: string) {
    return this.database.client.user.findUnique({ where: { handle }, select: { id: true } });
  }

  async displayName(userId: string) {
    const user = await this.database.client.user.findUnique({ where: { id: userId }, select: { displayName: true } });
    return user?.displayName ?? "Một thành viên";
  }

  private async issue(user: User, response: CookieResponse, profileId?: string, oldToken?: string) {
    const token = randomBytes(32).toString("hex");
    const db = this.database.client;
    await db.$transaction(async (tx) => {
      if (oldToken) await tx.session.delete({ where: { token: oldToken } });
      await tx.session.create({
        data: { token: hash(token), userId: user.id, profileId, expiresAt: new Date(Date.now() + sessionAge * 1000) },
      });
    });
    setCookie(response, token, sessionAge);
    return { user: publicUser(user), childProfileId: profileId ?? null };
  }
}
