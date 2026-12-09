import { readStoreState, writeStoreState } from './_lib/cloudStore.js';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const sinceParam = url.searchParams.get('sinceVersion');
    const sinceVersion = sinceParam ? Number(sinceParam) : null;

    const { found, state, capabilities } = await readStoreState();

    if (
      found &&
      state &&
      sinceVersion !== null &&
      Number.isFinite(sinceVersion) &&
      sinceVersion === state.version
    ) {
      return Response.json(
        {
          status: 'unchanged',
          version: state.version,
          updatedAt: state.updatedAt,
          capabilities,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    return Response.json(
      {
        status: found && state ? 'ok' : 'empty',
        state,
        capabilities,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to load synchronized store state.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as {
      promos?: unknown;
      settings?: unknown;
      updatedBy?: string;
    };

    if (!body || !Array.isArray(body.promos) || !body.settings || typeof body.settings !== 'object') {
      return Response.json(
        { error: 'Invalid payload: promos array and settings object are required.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { state, capabilities } = await writeStoreState({
      promos: body.promos,
      settings: body.settings,
      updatedBy: typeof body.updatedBy === 'string' ? body.updatedBy : undefined,
    });

    return Response.json(
      {
        status: 'ok',
        state,
        capabilities,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to save synchronized store state.';
    const status = message.includes('not configured') ? 503 : 500;
    return Response.json({ error: message }, { status, headers: NO_STORE_HEADERS });
  }
}
