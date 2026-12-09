import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { defineConfig, loadEnv, type ViteDevServer } from 'vite';

const MIME_BY_EXT: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.mkv': 'video/x-matroska',
  '.ogv': 'video/ogg',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
};

function readRawBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function nodeReqToWebRequest(req: IncomingMessage): Promise<Request> {
  const host = req.headers.host || 'localhost:3000';
  const url = new URL(req.url || '/', `http://${host}`);
  const method = (req.method || 'GET').toUpperCase();
  const headers = new Headers();

  for (const [key, val] of Object.entries(req.headers)) {
    if (Array.isArray(val)) {
      val.forEach((v) => headers.append(key, v));
    } else if (typeof val === 'string') {
      headers.set(key, val);
    }
  }

  const hasBody = method !== 'GET' && method !== 'HEAD';
  const bodyBuffer = hasBody ? await readRawBody(req) : undefined;

  return new Request(url.toString(), {
    method,
    headers,
    body: bodyBuffer && bodyBuffer.length > 0 ? new Uint8Array(bodyBuffer) : undefined,
  });
}

async function sendWebResponse(res: ServerResponse, webRes: Response): Promise<void> {
  res.statusCode = webRes.status;
  webRes.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  const buf = Buffer.from(await webRes.arrayBuffer());
  res.end(buf);
}

async function handleApiModule(
  server: ViteDevServer,
  modulePath: string,
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    const mod = await server.ssrLoadModule(modulePath);
    const method = (req.method || 'GET').toUpperCase();
    const fn = mod[method] ?? mod.default;

    if (typeof fn !== 'function') {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: `Method ${method} not allowed` }));
      return;
    }

    const webReq = await nodeReqToWebRequest(req);
    const webRes = (await fn(webReq)) as Response;
    await sendWebResponse(res, webRes);
  } catch (error) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: error instanceof Error ? error.message : 'Internal dev API error',
      })
    );
  }
}

function sanitizeLocalFilename(rawName: string): string {
  const base = path.basename(rawName || 'media.bin');
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+/, '');
  return cleaned || 'media.bin';
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rootDir = import.meta.dirname ?? process.cwd();

  const forwardedKeys = [
    'BLOB_READ_WRITE_TOKEN',
    'UPSTASH_REDIS_REST_URL',
    'UPSTASH_REDIS_REST_TOKEN',
    'KV_REST_API_URL',
    'KV_REST_API_TOKEN',
  ];
  for (const key of forwardedKeys) {
    if (env[key] && !process.env[key]) {
      process.env[key] = env[key];
    }
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'sibsmart-dev-api',
        configureServer(server) {
          const localMediaDir = path.resolve(rootDir, '.sibsmart-local', 'media');

          server.middlewares.use(async (req, res, next) => {
            const rawUrl = req.url || '/';
            const pathname = rawUrl.split('?')[0];
            const method = (req.method || 'GET').toUpperCase();

            if (pathname === '/api/health') {
              await handleApiModule(server, '/api/health.ts', req, res);
              return;
            }

            if (pathname === '/api/state') {
              await handleApiModule(server, '/api/state.ts', req, res);
              return;
            }

            if (pathname === '/api/blob/upload') {
              await handleApiModule(server, '/api/blob/upload.ts', req, res);
              return;
            }

            if (pathname === '/api/local-media' && method === 'POST') {
              try {
                await fs.promises.mkdir(localMediaDir, { recursive: true });
                const headerName = String(req.headers['x-file-name'] || 'upload.bin');
                const decodedName = decodeURIComponent(headerName);
                const safeBase = sanitizeLocalFilename(decodedName);
                const uniqueName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeBase}`;
                const targetPath = path.join(localMediaDir, uniqueName);
                const contentType = String(
                  req.headers['content-type'] || 'application/octet-stream'
                );

                await pipeline(req, fs.createWriteStream(targetPath));
                const stat = await fs.promises.stat(targetPath);

                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json');
                res.end(
                  JSON.stringify({
                    url: `/api/local-media/${encodeURIComponent(uniqueName)}`,
                    fileName: decodedName,
                    fileSize: stat.size,
                    mimeType: contentType,
                  })
                );
              } catch (error) {
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(
                  JSON.stringify({
                    error:
                      error instanceof Error
                        ? error.message
                        : 'Failed to store local media file.',
                  })
                );
              }
              return;
            }

            if (pathname.startsWith('/api/local-media/') && (method === 'GET' || method === 'HEAD')) {
              const encodedFile = pathname.slice('/api/local-media/'.length);
              const fileName = path.basename(decodeURIComponent(encodedFile));
              if (!fileName || fileName.includes('..')) {
                res.statusCode = 400;
                res.end('Invalid media filename');
                return;
              }

              const targetPath = path.join(localMediaDir, fileName);
              if (!fs.existsSync(targetPath)) {
                res.statusCode = 404;
                res.end('Media file not found');
                return;
              }

              const stat = fs.statSync(targetPath);
              const total = stat.size;
              const ext = path.extname(fileName).toLowerCase();
              const mimeType = MIME_BY_EXT[ext] || 'application/octet-stream';
              const rangeHeader = req.headers.range;

              res.setHeader('Accept-Ranges', 'bytes');
              res.setHeader('Content-Type', mimeType);
              res.setHeader('Cache-Control', 'public, max-age=86400');

              if (rangeHeader) {
                const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
                const start = match?.[1] ? Number(match[1]) : 0;
                const end = match?.[2]
                  ? Math.min(Number(match[2]), total - 1)
                  : total - 1;

                if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
                  res.statusCode = 416;
                  res.setHeader('Content-Range', `bytes */${total}`);
                  res.end();
                  return;
                }

                res.statusCode = 206;
                res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
                res.setHeader('Content-Length', String(end - start + 1));

                if (method === 'HEAD') {
                  res.end();
                  return;
                }

                const stream = fs.createReadStream(targetPath, { start, end });
                req.on('close', () => stream.destroy());
                stream.pipe(res);
                return;
              }

              res.statusCode = 200;
              res.setHeader('Content-Length', String(total));
              if (method === 'HEAD') {
                res.end();
                return;
              }

              const stream = fs.createReadStream(targetPath);
              req.on('close', () => stream.destroy());
              stream.pipe(res);
              return;
            }

            next();
          });
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
