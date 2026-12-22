interface PagesContext {
  params: { filename: string };
}

export const onRequestGet = async ({ params }: PagesContext): Promise<Response> => {
  const filename = params.filename;
  // Only serve the exact network paired with the pinned Stockfish Dev build.
  if (filename !== 'nn-bddd9d57eb87.nnue') {
    return new Response('Not found', { status: 404 });
  }

  try {
    const upstream = await fetch('https://tests.stockfishchess.org/api/nn/' + filename, {
      headers: { Accept: 'application/octet-stream' },
      cf: { cacheEverything: true, cacheTtl: 31536000 },
    } as RequestInit);

    if (!upstream.ok || !upstream.body) {
      return new Response('NNUE upstream unavailable', { status: 502 });
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('NNUE upstream unavailable', { status: 502 });
  }
};
