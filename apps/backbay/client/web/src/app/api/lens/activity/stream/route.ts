import { buildActivityLensFixture } from '@/components/apps/GraphLensCathedral/activityLensFixtures';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const requestedWindow = searchParams.get('window') ?? 'now';

  const encoder = new TextEncoder();
  let intervalId: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const pushWindow = () => {
        const payload = buildActivityLensFixture(Date.now());
        const window =
          payload.windows[requestedWindow as keyof typeof payload.windows] ?? payload.windows.now;

        const data = JSON.stringify({ windowId: window.windowId, window });
        controller.enqueue(encoder.encode(`event: window\ndata: ${data}\n\n`));
      };

      pushWindow();
      intervalId = setInterval(pushWindow, 15000);

      request.signal.addEventListener('abort', () => {
        if (intervalId) clearInterval(intervalId);
        controller.close();
      });
    },
    cancel() {
      if (intervalId) clearInterval(intervalId);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
