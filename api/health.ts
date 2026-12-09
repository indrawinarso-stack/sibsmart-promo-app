import { getStorageCapabilities } from './_lib/cloudStore.js';

export async function GET(): Promise<Response> {
  return Response.json(
    {
      ok: true,
      capabilities: getStorageCapabilities(),
      timestamp: Date.now(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    }
  );
}
