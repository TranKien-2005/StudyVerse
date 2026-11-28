import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  readonly client: PrismaClient;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is required. Copy apps/api/.env.example to apps/api/.env.");
    }

    const adapter = new PrismaPg({
      connectionString,
      connectionTimeoutMillis: 2000,
      statement_timeout: 2000,
    });
    this.client = new PrismaClient({ adapter });
  }

  async onModuleDestroy() {
    await this.client.$disconnect();
  }
}

