import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '..', '..');

test('web/apphosting.yaml defines runConfig and all 7 env variables with proper availability', () => {
  const yamlPath = path.join(repoRoot, 'web', 'apphosting.yaml');
  assert.equal(fs.existsSync(yamlPath), true);
  const content = fs.readFileSync(yamlPath, 'utf8');

  for (const key of ['cpu: 1', 'memoryMiB: 512', 'concurrency: 80', 'minInstances: 0', 'maxInstances: 10']) {
    assert.ok(content.includes(key), `Missing runConfig entry: ${key}`);
  }

  for (const envVar of [
    'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
    'NEXT_PUBLIC_DMCA_EMAIL',
    'WORKER_URL',
    'UPSTASH_REDIS_REST_URL',
    'WORKER_SECRET',
    'TURNSTILE_SECRET_KEY',
    'UPSTASH_REDIS_REST_TOKEN',
  ]) {
    assert.ok(content.includes(`variable: ${envVar}`), `Missing env variable: ${envVar}`);
  }

  assert.ok(content.includes('secret: WORKER_SECRET'));
  assert.ok(content.includes('secret: TURNSTILE_SECRET_KEY'));
  assert.ok(content.includes('secret: UPSTASH_REDIS_REST_TOKEN'));
  assert.ok(content.includes('- BUILD'));
  assert.ok(content.includes('- RUNTIME'));
});

test('firebase.json configures apphosting rootDir to web and .gitignore ignores .firebase/', () => {
  const fbPath = path.join(repoRoot, 'firebase.json');
  assert.equal(fs.existsSync(fbPath), true);
  const fbConfig = JSON.parse(fs.readFileSync(fbPath, 'utf8'));

  assert.ok(Array.isArray(fbConfig.apphosting));
  assert.equal(fbConfig.apphosting[0].backendId, 'saveclip-web');
  assert.equal(fbConfig.apphosting[0].rootDir, 'web');
  assert.ok(fbConfig.apphosting[0].ignore.includes('worker'));

  const gitignore = fs.readFileSync(path.join(repoRoot, '.gitignore'), 'utf8');
  assert.ok(gitignore.includes('.firebase/'));
  assert.ok(gitignore.includes('firebase-debug*.log'));
});
