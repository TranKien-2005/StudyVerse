import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { GroupAccessService } from "./group-access.service";

@Module({ imports: [DatabaseModule], providers: [GroupAccessService], exports: [GroupAccessService] })
export class GroupAccessModule {}
