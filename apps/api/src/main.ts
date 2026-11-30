import "dotenv/config";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";

interface Request {
  method: string;
  path: string;
  headers: Record<string, string | undefined>;
}

interface Response {
  status(code: number): Response;
  json(body: object): void;
  setHeader(name: string, value: string): void;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useBodyParser("json", { limit: "256kb" });
  app.setGlobalPrefix("api");
  app.enableShutdownHooks();
  const origin = process.env.STUDYVERSE_ORIGIN;
  const trustedOrigins = origin ? [new URL(origin).origin] : ["http://localhost:3000", "http://127.0.0.1:3000"];
  if (process.env.NODE_ENV === "production" && !origin) {
    throw new Error("Set STUDYVERSE_ORIGIN to the full public origin before starting in production.");
  }
  app.use((request: Request, response: Response, next: () => void) => {
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    const requestOrigin = request.headers.origin;
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method) &&
        ((requestOrigin && !trustedOrigins.includes(requestOrigin)) || request.headers["sec-fetch-site"] === "cross-site")) {
      response.status(403).json({ message: "Yêu cầu cần đến từ StudyVerse." });
      return;
    }
    next();
  });

  if (process.env.NODE_ENV !== "production") {
    const config = new DocumentBuilder().setTitle("StudyVerse").setVersion("0.2.0").build();
    SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, config));
  }

  await app.listen(Number(process.env.PORT ?? 4000), process.env.API_HOST ?? "127.0.0.1");
}

void bootstrap();
