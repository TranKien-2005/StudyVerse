import { Body, Controller, Delete, Get, Param, Post, Query, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AuthService } from "../auth/auth.service";
import type { RequestHeaders } from "../auth/auth.service";
import { GroupAccessService } from "../group-access/group-access.service";
import { id, object } from "../shared/validation";
import { GroupChatService } from "./group-chat.service";

@ApiTags("Nhóm chat")
@Controller("community")
export class GroupChatController {
  constructor(private readonly auth: AuthService, private readonly groups: GroupAccessService,
    private readonly chat: GroupChatService) {}

  @Get("groups/:groupId/messages")
  async messages(@Req() request: RequestHeaders, @Param("groupId") groupId: string,
    @Query("before") before?: string, @Query("after") after?: string, @Query("limit") limit?: string) {
    const user = await this.auth.full(request);
    const group = await this.groups.group(user.id, groupId);
    return this.chat.messages(group.id, { before, after, limit });
  }

  @Post("groups/:groupId/messages")
  async send(@Req() request: RequestHeaders, @Param("groupId") groupId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const group = await this.groups.group(user.id, groupId);
    return this.chat.send(user.id, group.id, object(input));
  }

  @Delete("groups/:groupId/messages/:messageId")
  async remove(@Req() request: RequestHeaders, @Param("groupId") groupId: string, @Param("messageId") messageId: string) {
    const user = await this.auth.full(request);
    const group = await this.groups.group(user.id, groupId);
    return this.chat.remove(user.id, group.id, id(messageId));
  }

  @Post("groups/:groupId/read")
  async read(@Req() request: RequestHeaders, @Param("groupId") groupId: string) {
    const user = await this.auth.full(request);
    const group = await this.groups.group(user.id, groupId);
    return this.chat.markRead(user.id, group.id);
  }

  @Post("groups/:groupId/invite-link")
  async rotateInvite(@Req() request: RequestHeaders, @Param("groupId") groupId: string) {
    const user = await this.auth.full(request);
    const group = await this.groups.group(user.id, groupId, true);
    return { inviteCode: await this.chat.inviteCode(group.id, true) };
  }

  @Get("join/:code")
  async joinPreview(@Req() request: RequestHeaders, @Param("code") code: string) {
    const user = await this.auth.full(request);
    return this.chat.joinPreview(user.id, code);
  }

  @Post("join/:code")
  async join(@Req() request: RequestHeaders, @Param("code") code: string) {
    const user = await this.auth.full(request);
    return this.chat.join(user.id, code);
  }
}
