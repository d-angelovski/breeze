import { Module } from "@nestjs/common";
import { EventsController } from "./events.controller";
import { EventsService } from "./events.service";
import { RaceFactReader } from "./race-fact-reader";

@Module({
  controllers: [EventsController],
  providers: [EventsService, RaceFactReader],
  exports: [RaceFactReader],
})
export class EventsModule {}
