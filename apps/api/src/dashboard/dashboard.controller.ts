import { Controller, Get, Header, Inject } from "@nestjs/common";
import { RaceFactReader } from "../events/race-fact-reader";
import { buildDashboard, type Dashboard } from "./dashboard";

@Controller("dashboard")
export class DashboardController {
  constructor(
    @Inject(RaceFactReader) private readonly reader: RaceFactReader,
  ) {}

  @Get("data")
  @Header("Cache-Control", "no-store")
  async data(): Promise<Dashboard> {
    return buildDashboard(await this.reader.allRaces());
  }
}
