import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import { DatabaseService } from "../database/database.service";

@ApiTags("Hệ thống")
@Controller("health")
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @ApiOkResponse({ description: "API đang chạy." })
  live() {
    return { status: "ok" };
  }

  @Get("ready")
  @ApiOkResponse({ description: "API và cơ sở dữ liệu đã sẵn sàng." })
  @ApiServiceUnavailableResponse({ description: "Không thể truy vấn cơ sở dữ liệu." })
  async ready() {
    try {
      // Require the StudyVerse schema before reporting ready.
      await this.database.client.studyProfile.findFirst({ select: { id: true } });
    } catch {
      throw new ServiceUnavailableException("Cơ sở dữ liệu chưa sẵn sàng.");
    }

    return { status: "ok", database: "ok" };
  }
}

