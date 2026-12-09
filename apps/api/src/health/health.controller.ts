import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import type { DataSource } from "typeorm";

@Controller("health")
export class HealthController {
  constructor(@InjectDataSource() private readonly database: DataSource) {}

  @Get("ready")
  async ready(): Promise<{ status: "ready" }> {
    try {
      await this.database.query("SELECT 1");
    } catch (cause) {
      throw new ServiceUnavailableException("Database unavailable", { cause });
    }
    return { status: "ready" };
  }
}
