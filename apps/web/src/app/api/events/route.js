import { getEventBus } from '@/lib/events';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  const encoder = new TextEncoder();
  const bus = getEventBus();

  let keepAlive;
  let onChange;

  const stream = new ReadableStream({
    start(controller) {
      const send = (event) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          // Stream closed
        }
      };

      // Initial connection handshake
      send({ type: 'connected', ts: new Date().toISOString() });

      onChange = (evt) => send(evt);
      bus.on('change', onChange);

      keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping ${Date.now()}\n\n`));
        } catch {
          clearInterval(keepAlive);
        }
      }, 25000);

      request.signal.addEventListener('abort', () => {
        clearInterval(keepAlive);
        if (onChange) bus.off('change', onChange);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
    cancel() {
      clearInterval(keepAlive);
      if (onChange) bus.off('change', onChange);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
