import { Controller, Get, Header, Inject, Param } from "@nestjs/common";
import { RacesService } from "./races.service";
import { formatSpeed } from "./rank-race";

@Controller("races")
export class RacesController {
  constructor(@Inject(RacesService) private readonly races: RacesService) {}

  @Get(":race_id/results")
  @Header("Content-Type", "application/json")
  async results(@Param("race_id") raceId: string): Promise<string> {
    const standings = await this.races.results(raceId);
    // Emit the exact two-decimal JSON number even beyond binary64 precision.
    const rows = standings.map(({ ring, speedHundredths }) => {
      return `{"ring":${JSON.stringify(ring)},"speed_m_per_min":${formatSpeed(speedHundredths)}}`;
    });
    return `[${rows.join(",")}]`;
  }
}
