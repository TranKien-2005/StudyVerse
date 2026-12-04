import { Body, Controller, Get, Param, Post, Req, StreamableFile, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiTags } from "@nestjs/swagger";
import { AuthService } from "../auth/auth.service";
import type { RequestHeaders } from "../auth/auth.service";
import { GroupAccessService } from "../group-access/group-access.service";
import { id, object } from "../shared/validation";
import { DocumentsService, maxFileBytes } from "./documents.service";
import type { UploadedFile as FileInput } from "./documents.service";

@ApiTags("Tài liệu")
@Controller("documents")
export class DocumentsController {
  constructor(private readonly auth: AuthService, private readonly documents: DocumentsService,
    private readonly groups: GroupAccessService) {}

  @Get()
  async list(@Req() request: RequestHeaders) {
    const user = await this.auth.full(request);
    return this.documents.list(user.id);
  }

  @Post()
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: maxFileBytes, files: 1, fields: 0 } }))
  async upload(@Req() request: RequestHeaders, @UploadedFile() file: FileInput | undefined) {
    const user = await this.auth.full(request);
    return this.documents.upload(user.id, file);
  }

  @Get(":documentId")
  async download(@Req() request: RequestHeaders, @Param("documentId") documentId: string) {
    const user = await this.auth.full(request);
    const doc = await this.documents.get(user.id, id(documentId));
    return new StreamableFile(doc.content, {
      type: "application/octet-stream",
      disposition: "attachment; filename*=UTF-8''" + encodeURIComponent(doc.name).replace(/['()]/g,
        (value) => "%" + value.charCodeAt(0).toString(16)),
      length: doc.size,
    });
  }

  @Post(":documentId/share")
  async share(@Req() request: RequestHeaders, @Param("documentId") documentId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const group = await this.groups.group(user.id, id(object(input).groupId));
    const document = await this.documents.owned(user.id, id(documentId));
    await this.documents.share(document.id, group.id);
    return { ok: true };
  }
}
