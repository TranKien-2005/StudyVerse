import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module";
import { StudyModule } from "./study/study.module";

@Module({ imports: [HealthModule, StudyModule] })
export class AppModule {}
