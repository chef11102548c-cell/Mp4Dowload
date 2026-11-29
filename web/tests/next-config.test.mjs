import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import nextConfig from '../next.config.mjs';

test('next.config.mjs defines security and API cache headers', async () => {
  assert.equal(typeof nextConfig.headers, 'function');
  const rules = await nextConfig.headers();

  const globalRule = rules.find((r) => r.source === '/:path*');
  assert.ok(globalRule, 'Expected /:path* header rule');
  assert.deepEqual(globalRule.headers, [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ]);

  const apiRule = rules.find((r) => r.source === '/api/:path*');
  assert.ok(apiRule, 'Expected /api/:path* header rule');
  assert.deepEqual(apiRule.headers, [
    { key: 'Cache-Control', value: 'no-store, max-age=0' },
  ]);
});

test('next.config.mjs preserves reactStrictMode and remotePatterns, and vercel.json is removed', () => {
  assert.equal(nextConfig.reactStrictMode, true);
  assert.ok(Array.isArray(nextConfig.images?.remotePatterns));
  assert.equal(nextConfig.images.remotePatterns.length, 4);

  const vercelJsonPath = path.resolve(import.meta.dirname, '..', 'vercel.json');
  assert.equal(fs.existsSync(vercelJsonPath), false);
});
