export const travelStepMs = 310;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

export function travelResponse(frames, project, allowed) {
  const encoder = new TextEncoder();
  let cancelled = false;
  const body = new ReadableStream({
    async pull(controller) {
      const frame = frames.next();
      if (frame.done) {
        controller.close();
        return;
      }
      const {room, step, final} = frame.value;
      if (step) await pause(travelStepMs);
      if (cancelled) return;
      if (!await allowed()) {
        if (!cancelled) controller.close();
        return;
      }
      const view = await project(room, final);
      if (cancelled) return;
      if (!view || !await allowed()) {
        if (!cancelled) controller.close();
        return;
      }
      if (!cancelled) controller.enqueue(encoder.encode(JSON.stringify({step, final, view}) + '\n'));
    },
    cancel() {
      cancelled = true;
    }
  });
  return new Response(body, {headers:{'content-type':'application/x-ndjson', 'cache-control':'no-store'}});
}
