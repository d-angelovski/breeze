import type { WireEvent } from "@breeze/protocol";
import { ConflictException, Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import type { DataSource } from "typeorm";
import { storeEvent } from "./event-store";

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(@InjectDataSource() private readonly database: DataSource) {}

  async accept(event: WireEvent): Promise<void> {
    const accepted = await this.database.transaction(
      "READ COMMITTED",
      (manager) => storeEvent(manager, event),
    );
    if (!accepted) {
      const identity =
        event.type === "race"
          ? { race_id: event.race_id }
          : "timer_id" in event
            ? { timer_id: event.timer_id, seq: event.seq }
            : { old_ring: event.old_ring, new_ring: event.new_ring };
      this.logger.warn({
        ...identity,
        type: event.type,
        message: "Existing event has different content",
      });
      throw new ConflictException("Existing event has different content");
    }
  }
}
