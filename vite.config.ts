import { Readable } from 'node:stream';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const expectedStockfishNnueBytes = 138360528;
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Origin-Agent-Cluster': '?1',
};

function stockfishNnueProxy() {
  const handler = async (req: any, res: any, next: (error?: unknown) => void) => {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    const nnuePrefix = '/api/stockfish-nnue/';
    if (!pathname.startsWith(nnuePrefix)) return next();
    if (pathname !== nnuePrefix + 'nn-bddd9d57eb87.nnue') {
      res.statusCode = 404;
      res.setHeader('Cache-Control', 'no-store');
      res.end('NNUE model not found');
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.setHeader('Allow', 'GET, HEAD');
      res.end('Method not allowed');
      return;
    }

    try {
      // Fetch the exact Git LFS object from the official Stockfish networks repository.
      // Its LFS pointer pins SHA-256 bddd9d57... and 138,360,528 bytes.
      const upstream = await fetch('https://tests.stockfishchess.org/api/nn/nn-bddd9d57eb87.nnue', {
        headers: { Accept: 'application/octet-stream', 'Accept-Encoding': 'identity' },
        redirect: 'follow',
        signal: AbortSignal.timeout(120_000),
      });
      if (!upstream.ok || !upstream.body) {
        res.statusCode = 502;
        res.end('NNUE upstream unavailable');
        return;
      }
      const upstreamLength = Number(upstream.headers.get('content-length') ?? 0);
      if (upstreamLength && upstreamLength !== expectedStockfishNnueBytes) {
        await upstream.body.cancel();
        res.statusCode = 502;
        res.end('NNUE upstream size mismatch: expected ' + expectedStockfishNnueBytes + ', received ' + upstreamLength);
        return;
      }

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(expectedStockfishNnueBytes));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      for (const [key, value] of Object.entries(isolationHeaders)) res.setHeader(key, value);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      // Do not forward Content-Length: fetch may transparently decode an upstream encoding.
      // Let Node use chunked transfer so the browser receives the complete byte stream.
      if (req.method === 'HEAD') {
        await upstream.body.cancel();
        res.end();
        return;
      }

      Readable.fromWeb(upstream.body as any).on('error', () => {
        if (!res.headersSent) {
          res.statusCode = 502;
          res.end('NNUE stream failed');
        } else res.destroy();
      }).pipe(res);
    } catch {
      if (!res.headersSent) {
        res.statusCode = 502;
        res.end('NNUE upstream unavailable');
      } else res.destroy();
    }
  };

  return {
    name: 'veyra-stockfish-nnue-dev-proxy',
    configureServer(server: any) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server: any) {
      server.middlewares.use(handler);
    },
  };
}

export default defineConfig({
  plugins: [react(), stockfishNnueProxy()],
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) return 'react-vendor';
          if (id.includes('/@supabase/')) return 'supabase-vendor';
          if (id.includes('/chess.js/') || id.includes('/chessops/')) return 'chess-vendor';
          if (id.includes('/@hum2a/')) return 'engine-vendor';
          return 'vendor';
        },
      },
    },
  },
});
