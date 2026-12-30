import { useEffect, useState } from "react";
import { writingEvents } from "@/serverFunctions/liveWriting";
import { pilotProject } from "@/shared/liveWriting";
import { eventCursor } from "@/shared/writingEvents";
export function useWritingEvents(
  id: string,
  cursor: number,
  active: boolean,
  refresh: () => Promise<unknown>,
) {
  const [streaming, setStreaming] = useState(false);
  useEffect(() => {
    if (!active) return;
    const abort = new AbortController();
    async function connect() {
      let last = cursor;
      for (let attempt = 0; attempt < 9 && !abort.signal.aborted; attempt++) {
        const res = await writingEvents({
          data: { projectId: pilotProject, requestId: id, cursor: last },
          signal: abort.signal,
        });
        if (
          !res.ok ||
          !res.body ||
          !res.headers.get("content-type")?.includes("text/event-stream")
        )
          break;
        const reader = res.body
          .pipeThrough(new TextDecoderStream())
          .getReader();
        if (!(await readFrames(reader))) return;
      }
      async function readFrames(reader: ReadableStreamDefaultReader<string>) {
        let partial = "";
        try {
          while (!abort.signal.aborted) {
            const { done, value } = await reader.read();
            if (done) break;
            setStreaming(true);
            const frames = (partial + value).split("\n\n");
            partial = frames.pop() ?? "";
            for (const event of frames) {
              const next = eventCursor(event, last);
              if (next === null) {
                await refresh();
                return false;
              }
              if (next > last) {
                last = next;
                await refresh();
              }
            }
          }
        } finally {
          await reader.cancel();
        }
        return true;
      }
    }
    void connect()
      .catch(() => undefined)
      .finally(() => {
        if (!abort.signal.aborted) setStreaming(false);
      });
    return () => {
      abort.abort();
      setStreaming(false);
    };
  }, [active, cursor, id, refresh]);
  return streaming;
}
