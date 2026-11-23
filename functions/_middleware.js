// Runs in Cloudflare Pages before both application routes and static assets.
const encoder = new TextEncoder();

async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}

export async function onRequest({ request, env, next }) {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!env.GALLERY_PASSWORD) {
    return new Response('Gallery access is not configured.', { status: 503, headers });
  }

  const challenge = () => new Response('Sign in to view the planet gallery.', {
    status: 401,
    headers: { ...headers, 'WWW-Authenticate': 'Basic realm="Planet Gallery", charset="UTF-8"' },
  });
  const token = /^Basic ([A-Za-z0-9+/]+=*)$/i.exec(request.headers.get('Authorization') ?? '');
  if (!token) return challenge();

  let credentials;
  try {
    credentials = new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(atob(token[1]), character => character.charCodeAt(0)),
    );
  } catch {
    return challenge();
  }

  const [actual, expected] = await Promise.all([digest(credentials), digest('planet:' + env.GALLERY_PASSWORD)]);
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= actual[i] ^ expected[i];
  if (difference !== 0) return challenge();

  const asset = await next();
  const response = new Response(asset.body, asset);
  response.headers.set('Cache-Control', headers['Cache-Control']);
  return response;
}
