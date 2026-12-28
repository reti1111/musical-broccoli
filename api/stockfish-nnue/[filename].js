import { Readable } from 'node:stream';

export default async function handler(req, res) {
  const filename = Array.isArray(req.query?.filename) ? req.query.filename[0] : req.query?.filename;
  // Only proxy the exact NNUE file pinned to the Stockfish Dev build.
  if (filename !== 'nn-bddd9d57eb87.nnue') {
    return res.status(404).send('Not found');
  }

  try {
    const upstream = await fetch('https://tests.stockfishchess.org/api/nn/' + filename, {
      headers: { Accept: 'application/octet-stream' },
    });
    if (!upstream.ok || !upstream.body) {
      return res.status(502).send('NNUE upstream unavailable');
    }

    // Stream the large NNUE file. Buffered Vercel function responses are capped at 4.5 MB.
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const contentLength = upstream.headers.get('content-length');
    if (contentLength) res.setHeader('Content-Length', contentLength);

    const stream = Readable.fromWeb(upstream.body);
    stream.on('error', () => {
      if (!res.headersSent) res.status(502).end('NNUE stream failed');
      else res.destroy();
    });
    return stream.pipe(res);
  } catch {
    return res.status(502).send('NNUE upstream unavailable');
  }
}
