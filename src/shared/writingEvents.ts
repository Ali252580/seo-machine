export function eventsAfter(
  events: readonly { phase: string; at: string }[],
  cursor: number,
) {
  if (cursor > events.length) return "event: snapshot\ndata: {}\n\n";
  return (
    events
      .slice(cursor)
      .map(
        ({ phase, at }, i) =>
          "id: " +
          (i + cursor + 1) +
          "\nevent: phase.changed\ndata: " +
          JSON.stringify({ phase, at }) +
          "\n\n",
      )
      .join("") || ": heartbeat\n\n"
  );
}
export function eventCursor(frame: string, last: number) {
  if (frame.startsWith("event: snapshot")) return null;
  const id = Number(frame.match(/^id: (\d+)/m)?.[1]);
  if (!id || id <= last) return last;
  return id === last + 1 ? id : null;
}
