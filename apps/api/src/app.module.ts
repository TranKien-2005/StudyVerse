import { Module } from "@nestjs/common";
import { AiModule } from "./ai/ai.module";
import { AuthModule } from "./auth/auth.module";
import { CommunityModule } from "./community/community.module";
import { DocumentsModule } from "./documents/documents.module";
import { GroupAccessModule } from "./group-access/group-access.module";
import { HealthModule } from "./health/health.module";
import { LearningModule } from "./learning/learning.module";
import { QuizzesModule } from "./quizzes/quizzes.module";

@Module({
  imports: [HealthModule, AuthModule, AiModule, LearningModule, CommunityModule, DocumentsModule, QuizzesModule, GroupAccessModule],
})
export class AppModule {}
