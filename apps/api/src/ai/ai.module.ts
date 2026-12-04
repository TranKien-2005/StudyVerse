import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DocumentsModule } from "../documents/documents.module";
import { LearningModule } from "../learning/learning.module";
import { QuizzesModule } from "../quizzes/quizzes.module";
import { AiController } from "./ai.controller";

@Module({
  imports: [AuthModule, LearningModule, DocumentsModule, QuizzesModule],
  controllers: [AiController],
})
export class AiModule {}
