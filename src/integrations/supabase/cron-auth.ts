export async function authenticateCronRequest(
  request: Request,
): Promise<Response | null> {
  const currentSecret = process.env['CRON_SECRET']?.trim();

  if (!currentSecret) {
    return new Response('Server configuration error', { status: 500 });
  }

  const match = /^Bearer ([^\s,]+)$/i.exec(
    request.headers.get('authorization')?.trim() ?? '',
  );
  const token = match?.[1];
  if (!token) {
    return new Response('Unauthorized', { status: 401 });
  }

  const { createHash, timingSafeEqual } = await import('node:crypto');
  const digest = (value: string) =>
    createHash('sha256').update(value, 'utf8').digest();
  const providedDigest = digest(token);
  const currentMatches = timingSafeEqual(providedDigest, digest(currentSecret));

  if (!currentMatches) {
    return new Response('Unauthorized', { status: 401 });
  }

  return null;
}

