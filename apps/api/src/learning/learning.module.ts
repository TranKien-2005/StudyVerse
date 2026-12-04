import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DatabaseModule } from "../database/database.module";
import { LearningController } from "./learning.controller";
import { ProfilesService } from "./profiles.service";

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [LearningController],
  providers: [ProfilesService],
  exports: [ProfilesService],
})
export class LearningModule {}
