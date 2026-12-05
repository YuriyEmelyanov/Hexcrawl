export const travelStepMs = 310;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

export function travelResponse(frames, project, authority) {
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
      for (let attempt = 0; attempt < 3; attempt++) {
        const before = await authority();
        if (cancelled) return;
        if (!before) break;
        const view = await project(room, final, before);
        if (cancelled) return;
        const after = await authority();
        if (cancelled) return;
        if (!after) break;
        // A reveal or hide may commit while the frame is being prepared.
        // Retry with the current permissions before sending any frame.
        if (after.revision !== before.revision) continue;
        if (!view) break;
        controller.enqueue(encoder.encode(JSON.stringify({step, final, view}) + '\n'));
        return;
      }
      controller.close();
    },
    cancel() {
      cancelled = true;
    }
  });
  return new Response(body, {headers:{'content-type':'application/x-ndjson', 'cache-control':'no-store'}});
}
