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

    const bytes = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(bytes);
  } catch {
    return res.status(502).send('NNUE upstream unavailable');
  }
}
