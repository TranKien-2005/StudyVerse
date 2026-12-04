import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DatabaseModule } from "../database/database.module";
import { DocumentsModule } from "../documents/documents.module";
import { GroupAccessModule } from "../group-access/group-access.module";
import { QuizzesModule } from "../quizzes/quizzes.module";
import { CommunityController } from "./community.controller";
import { GroupChatController } from "./group-chat.controller";
import { GroupChatService } from "./group-chat.service";

/** Friends, groups and group chat. Chat lives here because group changes post system messages in the same transaction. */
@Module({
  imports: [DatabaseModule, AuthModule, GroupAccessModule, DocumentsModule, QuizzesModule],
  controllers: [CommunityController, GroupChatController],
  providers: [GroupChatService],
})
export class CommunityModule {}
