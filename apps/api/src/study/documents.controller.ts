import { Body, Controller, Get, NotFoundException, Param, Post, Req, StreamableFile, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiTags } from "@nestjs/swagger";
import { DatabaseService } from "../database/database.service";
import { AuthService } from "./auth.service";
import type { RequestHeaders } from "./auth.service";
import { CommunityService } from "./community.service";
import { DocumentsService, maxFileBytes } from "./documents.service";
import type { UploadedFile as FileInput } from "./documents.service";
import { id, object } from "./validation";

@ApiTags("Tài liệu")
@Controller("documents")
export class DocumentsController {
  constructor(private readonly auth: AuthService, private readonly database: DatabaseService,
    private readonly documents: DocumentsService, private readonly community: CommunityService) {}

  @Get()
  async list(@Req() request: RequestHeaders) {
    const user = await this.auth.full(request);
    return this.database.client.document.findMany({ where: { ownerId: user.id },
      select: { id: true, name: true, size: true }, orderBy: { createdAt: "desc" } });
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
    const group = await this.community.group(user.id, id(object(input).groupId));
    const document = await this.database.client.document.findFirst({
      where: { id: id(documentId), ownerId: user.id }, select: { id: true },
    });
    if (!document) throw new NotFoundException("Không tìm thấy tài liệu.");
    const key = { documentId: document.id, groupId: group.id };
    await this.database.client.documentShare.upsert({ where: { documentId_groupId: key }, create: key, update: {} });
    return { ok: true };
  }
}
