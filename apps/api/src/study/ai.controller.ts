import { BadRequestException, Body, Controller, HttpException, NotFoundException, Param, Post, Req, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiTags } from "@nestjs/swagger";
import { DatabaseService } from "../database/database.service";
import { AuthService } from "./auth.service";
import type { RequestHeaders } from "./auth.service";
import { addDays, cleanFlashcards, cleanList, currentSemester, draftItems, extractCapture, imageType, intents,
  redactContacts, semesterRange, sourceText, today } from "./ai-capture";
import type { CaptureDraft, CaptureSource, Intent } from "./ai-capture";
import { DocumentsService, fileName, maxFileBytes } from "./documents.service";
import type { UploadedFile as FileInput } from "./documents.service";
import { itemData } from "./learning.controller";
import { aiProvider, generateQuestions } from "./quiz-generation";
import { choice, day, daysBetween, id, invalid, number, object } from "./validation";

const minQuizSource = 120;

@ApiTags("AI")
@Controller("ai")
export class AiController {
  constructor(private readonly auth: AuthService, private readonly database: DatabaseService,
    private readonly documents: DocumentsService) {}

  private get db() {
    return this.database.client;
  }

  @Post("capture")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: maxFileBytes, files: 1, fields: 6 } }))
  async capture(@Req() request: RequestHeaders, @UploadedFile() file: FileInput | undefined,
    @Body() input: unknown): Promise<CaptureDraft> {
    const user = await this.auth.full(request);
    const body = object(input ?? {});
    const profile = await this.db.studyProfile.findFirst({
      where: { id: id(body.profileId), userId: user.id, archived: false },
      include: { semesters: { orderBy: { startsOn: "desc" } } },
    });
    if (!profile) throw new NotFoundException("Không tìm thấy hồ sơ học tập.");
    const intent = body.intent == null || body.intent === "" ? "auto"
      : choice(body.intent, ["auto", ...intents] as const, "Loại nội dung");
    const givenStart = body.startsOn ? day(body.startsOn) : null;
    const givenEnd = body.endsOn ? day(body.endsOn) : null;
    const semester = semesterRange(currentSemester(profile.semesters, givenStart ?? today()));
    const startsOn = givenStart ?? semester?.startsOn ?? today();
    const endsOn = givenEnd ?? (semester && semester.endsOn >= startsOn ? semester.endsOn : addDays(startsOn, 105));
    if (endsOn < startsOn) invalid("Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.");
    if (daysBetween(startsOn, endsOn) > 370) invalid("Khoảng thời gian lịch tuần tối đa một năm.");
    const range = { startsOn, endsOn };

    if (!file?.size || file.size > maxFileBytes) throw new BadRequestException("Hãy chọn một tệp tối đa 10 MB.");
    const name = fileName(file);
    const image = imageType(name, file.buffer);
    if (image === false) throw new BadRequestException("Ảnh hỏng hoặc không đúng định dạng JPG, PNG, WEBP.");
    if (image === null && !/\.(pdf|docx|txt)$/i.test(name)) {
      throw new BadRequestException("Hỗ trợ ảnh JPG, PNG, WEBP và tệp PDF có lớp chữ, DOCX, TXT.");
    }
    if (aiProvider() !== "demo" && !user.adult && process.env.STUDYVERSE_YOUTH_AI_ENABLED !== "true") {
      invalid("Tài khoản người học chưa thành niên chưa dùng được AI trong bản thử. Bạn vẫn có thể nhập tay.");
    }
    let fileText = "";
    let source: CaptureSource;
    if (image) {
      source = { type: "image", name, mediaType: image, data: file.buffer };
    } else {
      fileText = sourceText(redactContacts(await this.documents.readText(name, file.buffer)));
      if (!fileText) throw new BadRequestException("Tệp không có chữ đọc được. Với bản scan, hãy chụp ảnh rồi gửi lại.");
      source = { type: "text", name, text: fileText };
    }

    const raw = await extractCapture(source, intent, range);
    const final: Intent = intent === "auto" ? raw.intent : intent;
    const warnings = cleanList(raw.warnings, 20, 300);
    const draft: CaptureDraft = {
      intent: final, summary: (typeof raw.summary === "string" ? raw.summary.trim() : "").slice(0, 400),
      document: null, items: [], subjects: cleanList(raw.subjects, 50, 150), quiz: null, flashcards: [], note: null, warnings,
    };

    if (final !== "material") {
      const result = draftItems(raw, range, (item) => itemData({ ...item }));
      draft.items = result.items;
      draft.warnings.push(...result.warnings);
      if (!draft.items.length) draft.warnings.push("AI chưa tìm thấy mục nào để thêm. Hãy thử ảnh rõ hơn hoặc nhập tay.");
      return draft;
    }

    const material = image ? sourceText(redactContacts(typeof raw.transcript === "string" ? raw.transcript.trim() : "")) : fileText;
    const baseTitle = name.replace(/\.[^.]+$/, "").trim() || "Tài liệu";
    draft.flashcards = cleanFlashcards(raw.flashcards);
    const noteTitle = typeof raw.noteTitle === "string" ? raw.noteTitle.trim().slice(0, 150) : "";
    const noteDetails = typeof raw.noteDetails === "string" ? raw.noteDetails.trim().slice(0, 6000) : "";
    if (noteDetails) draft.note = { title: noteTitle || "Tóm tắt " + baseTitle.slice(0, 140), details: noteDetails };
    if (material.length < minQuizSource) {
      draft.warnings.push("Tài liệu có quá ít chữ để tạo đề trắc nghiệm.");
    } else {
      try {
        draft.quiz = { title: ("Ôn tập " + baseTitle).slice(0, 120), questions: await generateQuestions(material, 10, user.adult) };
      } catch (error) {
        if (!(error instanceof HttpException)) throw error;
        draft.warnings.push("Chưa tạo được đề trắc nghiệm: " + error.message);
      }
    }
    if (!image) {
      const saved = await this.documents.save(user.id, file, name, fileText);
      draft.document = saved.document;
    }
    return draft;
  }

  @Post("documents/:documentId/quiz")
  async documentQuiz(@Req() request: RequestHeaders, @Param("documentId") documentId: string, @Body() input: unknown) {
    const user = await this.auth.full(request);
    const body = object(input);
    const profile = await this.db.studyProfile.findFirst({
      where: { id: id(body.profileId), userId: user.id, archived: false },
    });
    if (!profile) throw new NotFoundException("Không tìm thấy hồ sơ học tập.");
    const count = body.count == null ? 10 : number(body.count, "Số câu", 1, 15, true);
    const doc = await this.documents.get(user.id, id(documentId));
    const text = sourceText(await this.documents.readText(doc.name, doc.content));
    if (text.length < minQuizSource) invalid("Tài liệu có quá ít chữ để tạo đề trắc nghiệm.");
    const questions = await generateQuestions(text, count, user.adult);
    const title = ("Ôn tập " + (doc.name.replace(/\.[^.]+$/, "").trim() || "tài liệu")).slice(0, 120);
    const quiz = await this.db.quiz.create({
      data: { profileId: profile.id, title,
        versions: { create: { approved: true, questions: questions.map((question) => ({ ...question })) } } },
      select: { id: true, title: true },
    });
    return quiz;
  }
}
