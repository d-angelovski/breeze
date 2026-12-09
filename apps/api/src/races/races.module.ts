import { Module } from "@nestjs/common";
import { EventsModule } from "../events/events.module";
import { RacesController } from "./races.controller";
import { RacesService } from "./races.service";

@Module({
  imports: [EventsModule],
  controllers: [RacesController],
  providers: [RacesService],
})
export class RacesModule {}
