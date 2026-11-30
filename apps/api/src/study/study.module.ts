import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { AiController } from "./ai.controller";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { CommunityController } from "./community.controller";
import { CommunityService } from "./community.service";
import { DocumentsController } from "./documents.controller";
import { DocumentsService } from "./documents.service";
import { GroupChatController } from "./group-chat.controller";
import { GroupChatService } from "./group-chat.service";
import { LearningController } from "./learning.controller";
import { QuizzesController } from "./quizzes.controller";

@Module({
  imports: [DatabaseModule],
  controllers: [AuthController, AiController, LearningController, CommunityController, GroupChatController, DocumentsController, QuizzesController],
  providers: [AuthService, CommunityService, GroupChatService, DocumentsService],
})
export class StudyModule {}
