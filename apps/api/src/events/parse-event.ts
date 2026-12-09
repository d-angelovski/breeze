import { eventSchema, type WireEvent } from "@breeze/protocol";
import {
  BadRequestException,
  Injectable,
  type PipeTransform,
} from "@nestjs/common";

export function parseEvent(body: unknown): WireEvent {
  const result = eventSchema.safeParse(body);
  if (!result.success)
    throw new BadRequestException(
      result.error.issues.map(({ path, message }) => ({ path, message })),
    );
  return result.data;
}

@Injectable()
export class EventPipe implements PipeTransform<unknown, WireEvent> {
  transform(body: unknown): WireEvent {
    return parseEvent(body);
  }
}
