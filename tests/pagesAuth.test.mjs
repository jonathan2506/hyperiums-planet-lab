import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequest } from '../functions/_middleware.js';
import routes from '../public/_routes.json' with { type: 'json' };

test('all gallery and asset routes require the shared password', async () => {
  assert.deepEqual(routes, { version: 1, include: ['/*'], exclude: [] });
  const password = 'test-only:🌙';
  const auth = value => 'Basic ' + Buffer.from(value).toString('base64');
  for (const path of ['/', '/?type=techno', '/assets/app.js', '/planets/agro/surface.png']) {
    for (const [secret, authorization, status] of [
      ['', '', 503], [password, '', 401], [password, 'Basic !!!', 401],
      [password, auth('reborn:wrong'), 401], [password, auth('planet:' + password), 401],
      [password, auth('reborn:' + password), 200],
    ]) {
      let served = false;
      const response = await onRequest({
        request: new Request('https://example.test' + path, { headers: { Authorization: authorization } }),
        env: { GALLERY_PASSWORD: secret },
        next: async () => { served = true; return new Response('asset'); },
      });
      assert.equal(response.status, status);
      assert.equal(served, status === 200);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      if (status === 401) assert.match(response.headers.get('www-authenticate'), /^Basic /);
    }
  }
});
