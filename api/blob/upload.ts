import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { getConfiguredBlobToken } from '../_lib/cloudStore.js';

const MAX_MEDIA_BYTES = 500 * 1024 * 1024; // 500 MB per file

export async function POST(request: Request): Promise<Response> {
  const blobToken = getConfiguredBlobToken();
  if (!blobToken) {
    return Response.json(
      {
        error:
          'Cloud media upload is not configured yet (missing BLOB_READ_WRITE_TOKEN).',
      },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as HandleUploadBody;

    const jsonResponse = await handleUpload({
      token: blobToken,
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith('sibsmart-media/')) {
          throw new Error('Uploads must target the sibsmart-media/ folder.');
        }

        return {
          allowedContentTypes: ['video/*', 'image/*'],
          maximumSizeInBytes: MAX_MEDIA_BYTES,
          addRandomSuffix: true,
          cacheControlMaxAge: 60 * 60 * 24 * 30,
        };
      },
      onUploadCompleted: async () => {
        // State persistence is handled by POST /api/state immediately after client upload resolves
        // so both localhost and Vercel deployments behave identically without webhook tunneling.
      },
    });

    return Response.json(jsonResponse, { status: 200 });
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : 'Failed to authorize media upload.',
      },
      { status: 400 }
    );
  }
}
