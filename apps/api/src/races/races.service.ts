import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { RaceFactReader } from "../events/race-fact-reader";
import { resolveTimerClocks } from "../timers/resolve-timer-clocks";
import { type RankedPigeon, rankRace } from "./rank-race";

@Injectable()
export class RacesService {
  constructor(
    @Inject(RaceFactReader) private readonly reader: RaceFactReader,
  ) {}

  async results(raceId: string): Promise<RankedPigeon[]> {
    const race = await this.reader.snapshot(raceId);
    if (!race) throw new NotFoundException("Race not found");
    return rankRace(race, resolveTimerClocks(race.facts));
  }
}
