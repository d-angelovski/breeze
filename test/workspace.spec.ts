import { createRequire } from "node:module";
import { resolve } from "node:path";

test.each(["api", "simulator"])(
  "%s loads the shared protocol by its workspace name",
  (app) => {
    const fromApp = createRequire(
      resolve(__dirname, "../apps", app, "dist/main.js"),
    );
    expect(fromApp("@breeze/protocol").eventsPath).toBe("/events");
  },
);
