import { Body, Controller, Get, Post, Req, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AuthService, publicUser } from "./auth.service";
import type { CookieResponse, RequestHeaders } from "./auth.service";
import { id, object } from "../shared/validation";

@ApiTags("Tài khoản")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Get("me")
  async me(@Req() request: RequestHeaders) {
    const session = await this.auth.require(request);
    return { user: publicUser(session.user), childProfileId: session.profileId };
  }

  @Post("register")
  register(@Body() body: unknown, @Res({ passthrough: true }) response: CookieResponse) {
    return this.auth.register(object(body), response);
  }

  @Post("login")
  login(@Body() body: unknown, @Res({ passthrough: true }) response: CookieResponse) {
    return this.auth.login(object(body), response);
  }

  @Post("logout")
  logout(@Req() request: RequestHeaders, @Res({ passthrough: true }) response: CookieResponse) {
    return this.auth.logout(request, response);
  }

  @Post("child")
  child(@Req() request: RequestHeaders, @Body() body: unknown, @Res({ passthrough: true }) response: CookieResponse) {
    return this.auth.child(request, response, id(object(body).profileId));
  }

  @Post("parent")
  parent(@Req() request: RequestHeaders, @Body() body: unknown, @Res({ passthrough: true }) response: CookieResponse) {
    return this.auth.parent(request, response, object(body).password);
  }
}
