import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { GetObjectCommand, PutObjectCommand, S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { DatabaseService } from "../database/database.service";
import type { Prisma } from "../generated/prisma/client";
import { groupAccess } from "../group-access/group-access.service";

export const maxFileBytes = 10 * 1024 * 1024;
export const maxSourceText = 28_000;

export interface UploadedFile {
  originalname: string;
  buffer: Buffer;
  size: number;
}

const supported = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
} as const;

/** Decodes a multipart filename (browsers may send UTF-8 bytes as latin1) and strips any path. */
export function fileName(file: UploadedFile) {
  let originalName = file.originalname;
  if ([...originalName].every((character) => character.charCodeAt(0) <= 255)) {
    try { originalName = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.from(originalName, "latin1")); }
    catch { /* Keep the original encoding if it is already a filename. */ }
  }
  return originalName.split(/[\\/]/).pop()?.slice(0, 180) ?? "";
}

@Injectable()
export class DocumentsService {
  private readonly bucket = process.env.STUDYVERSE_S3_BUCKET;
  private readonly s3 = this.bucket ? new S3Client({
    region: process.env.AWS_REGION ?? "us-east-1",
    endpoint: process.env.STUDYVERSE_S3_ENDPOINT,
    forcePathStyle: Boolean(process.env.STUDYVERSE_S3_ENDPOINT),
  }) : null;

  constructor(private readonly database: DatabaseService) {}

  async upload(ownerId: string, file: UploadedFile | undefined) {
    if (!file?.size || file.size > maxFileBytes) throw new BadRequestException("Hãy chọn một tệp tối đa 10 MB.");
    const name = fileName(file);
    const ext = name.split(".").at(-1)?.toLowerCase();
    if (ext !== "pdf" && ext !== "docx" && ext !== "txt") {
      throw new BadRequestException("Hỗ trợ PDF có lớp chữ, DOCX và TXT UTF-8.");
    }
    const source = await this.extract(ext, file.buffer);
    return this.store(ownerId, file, name, ext, source);
  }

  /** Reads the text of a PDF, DOCX or TXT file without saving it. */
  async readText(name: string, buffer: Buffer) {
    const ext = name.split(".").at(-1)?.toLowerCase();
    if (ext !== "pdf" && ext !== "docx" && ext !== "txt") {
      throw new BadRequestException("Hỗ trợ PDF có lớp chữ, DOCX và TXT UTF-8.");
    }
    return this.extract(ext, buffer);
  }

  /** Saves an already-read PDF, DOCX or TXT file as the owner's document. */
  async save(ownerId: string, file: UploadedFile, name: string, source: string) {
    const ext = name.split(".").at(-1)?.toLowerCase();
    if (ext !== "pdf" && ext !== "docx" && ext !== "txt") {
      throw new BadRequestException("Hỗ trợ PDF có lớp chữ, DOCX và TXT UTF-8.");
    }
    return this.store(ownerId, file, name, ext, source);
  }

  private async store(ownerId: string, file: UploadedFile, name: string, ext: keyof typeof supported, source: string) {
    const mediaType = supported[ext];
    const id = randomUUID();
    if (this.s3) {
      await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: id, Body: file.buffer, ContentType: mediaType }));
    }
    try {
      const document = await this.database.client.document.create({
        data: { id, ownerId, name, mediaType, size: file.size,
          bytes: this.s3 ? undefined : new Uint8Array(file.buffer) },
        select: { id: true, name: true, size: true },
      });
      return { document, text: source.slice(0, maxSourceText), truncated: source.length > maxSourceText };
    } catch (error) {
      if (this.s3) {
        await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: id })).catch(() => undefined);
      }
      throw error;
    }
  }

  async get(userId: string, id: string) {
    const doc = await this.database.client.document.findFirst({
      where: { id, OR: [{ ownerId: userId }, { shares: { some: { group: groupAccess(userId) } } }] },
    });
    if (!doc) throw new NotFoundException("Không tìm thấy tài liệu.");
    if (doc.bytes) return { ...doc, content: Buffer.from(doc.bytes) };
    const response = this.s3 && await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: id }));
    if (!response || !response.Body) throw new NotFoundException("Không đọc được tệp tài liệu.");
    return { ...doc, content: Buffer.from(await response.Body.transformToByteArray()) };
  }

  /** The owner's documents, newest first. */
  list(ownerId: string) {
    return this.database.client.document.findMany({ where: { ownerId },
      select: { id: true, name: true, size: true }, orderBy: { createdAt: "desc" } });
  }

  /** A document owned by the account, or 404. */
  async owned(ownerId: string, documentId: string) {
    const document = await this.database.client.document.findFirst({
      where: { id: documentId, ownerId }, select: { id: true },
    });
    if (!document) throw new NotFoundException("Không tìm thấy tài liệu.");
    return document;
  }

  /** Shares a document with a group (idempotent). Pass `tx` to run inside an existing transaction. */
  async share(documentId: string, groupId: string, tx: Prisma.TransactionClient = this.database.client) {
    const key = { documentId, groupId };
    await tx.documentShare.upsert({ where: { documentId_groupId: key }, create: key, update: {} });
  }

  private async extract(ext: keyof typeof supported, buffer: Buffer) {
    try {
      if (ext === "txt") return new TextDecoder("utf-8", { fatal: true }).decode(buffer).trim();
      if (ext === "docx") return (await mammoth.extractRawText({ buffer })).value.trim();
      const pdf = new PDFParse({ data: new Uint8Array(buffer) });
      try {
        return (await pdf.getText({ first: 80 })).text
          .replace(/--\s*\d+\s+of\s+\d+\s*--/g, "").trim();
      } finally {
        await pdf.destroy();
      }
    } catch {
      throw new BadRequestException("Tệp hỏng, được bảo vệ bằng mật khẩu hoặc không đúng định dạng.");
    }
  }
}
