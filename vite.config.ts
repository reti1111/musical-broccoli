import { Readable } from 'node:stream';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Origin-Agent-Cluster': '?1',
};

function stockfishNnueProxy() {
  const handler = async (req: any, res: any, next: (error?: unknown) => void) => {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (pathname !== '/api/stockfish-nnue/nn-bddd9d57eb87.nnue') return next();
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.setHeader('Allow', 'GET, HEAD');
      res.end('Method not allowed');
      return;
    }

    try {
      const upstream = await fetch('https://tests.stockfishchess.org/api/nn/nn-bddd9d57eb87.nnue', {
        headers: { Accept: 'application/octet-stream' },
        signal: AbortSignal.timeout(120_000),
      });
      if (!upstream.ok || !upstream.body) {
        res.statusCode = 502;
        res.end('NNUE upstream unavailable');
        return;
      }

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      for (const [key, value] of Object.entries(isolationHeaders)) res.setHeader(key, value);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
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
