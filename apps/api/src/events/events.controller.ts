import { eventsPath, type WireEvent } from "@breeze/protocol";
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from "@nestjs/common";
import { EventsService } from "./events.service";
import { EventPipe } from "./parse-event";

@Controller(eventsPath)
export class EventsController {
  constructor(@Inject(EventsService) private readonly events: EventsService) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async accept(@Body(EventPipe) event: WireEvent): Promise<void> {
    await this.events.accept(event);
  }
}
