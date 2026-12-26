const ALLOWED_IMAGE_HOSTS = new Set([
  'upload.wikimedia.org',
  'commons.wikimedia.org',
  'thumb.wikimedia.org',
  'images.unsplash.com',
  'plus.unsplash.com',
  'res.cloudinary.com',
  'lh3.googleusercontent.com',
]);

const MAX_IMAGE_BYTES = 6 * 1024 * 1024; // 6 MB
const FETCH_TIMEOUT_MS = 7000;

export async function GET(request: Request) {
  const rawUrl = new URL(request.url).searchParams.get('url')?.trim();
  if (!rawUrl) {
    return Response.json({ error: 'Missing image url' }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return Response.json({ error: 'Invalid image url' }, { status: 400 });
  }

  if (
    parsed.protocol !== 'https:' ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    (parsed.port !== '' && parsed.port !== '443') ||
    !ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())
  ) {
    return Response.json({ error: 'Disallowed image host' }, { status: 403 });
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      signal: AbortSignal.any([
        request.signal,
        AbortSignal.timeout(FETCH_TIMEOUT_MS),
      ]),
      headers: {
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'User-Agent': 'TravelPlannerImageProxy/1.0',
      },
      redirect: 'follow',
      next: { revalidate: 86_400 },
    });

    if (!upstream.ok) {
      return Response.json(
        { error: 'Upstream image unavailable' },
        { status: 502 }
      );
    }

    const finalUrl = new URL(upstream.url || parsed.toString());
    if (
      finalUrl.protocol !== 'https:' ||
      !ALLOWED_IMAGE_HOSTS.has(finalUrl.hostname.toLowerCase())
    ) {
      return Response.json({ error: 'Disallowed redirect host' }, { status: 403 });
    }

    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.toLowerCase().startsWith('image/')) {
      return Response.json({ error: 'Not an image resource' }, { status: 415 });
    }

    const declaredLength = Number(upstream.headers.get('content-length') || '0');
    if (declaredLength > MAX_IMAGE_BYTES) {
      return Response.json({ error: 'Image too large' }, { status: 413 });
    }

    const buffer = await upstream.arrayBuffer();
    if (buffer.byteLength > MAX_IMAGE_BYTES) {
      return Response.json({ error: 'Image too large' }, { status: 413 });
    }

    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400, immutable',
      },
    });
  } catch {
    return Response.json({ error: 'Failed to fetch image' }, { status: 502 });
  }
}
