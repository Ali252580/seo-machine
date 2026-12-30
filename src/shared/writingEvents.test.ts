import { test, expect } from "vitest";
import { eventsAfter, eventCursor } from "./writingEvents";
test("T16 reconnect from 17, deduplicate frames, redact payload and recover gaps", () => {
  const changes = Array.from({ length: 18 }, () => ({
    phase: "writing",
    at: "now",
    private: "secret",
  }));
  const frame = eventsAfter(changes, 17);
  expect(frame).toContain("id: 18");
  expect(frame).not.toContain("secret");
  expect(eventCursor(frame, 17)).toBe(18);
  expect(eventCursor(frame, 18)).toBe(18);
  expect(eventCursor(frame, 16)).toBe(null);
  expect(eventCursor(eventsAfter(changes, 19), 19)).toBe(null);
  expect(eventCursor(eventsAfter(changes, 18), 18)).toBe(18);
});
