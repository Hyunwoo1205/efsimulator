import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyPageRedirect } from '../worker/legacy-domain.mjs';

const old = 'https://efsimulator.hyunw09.chatgpt.site';
const current = 'https://efsimulator.xyz.ci';

test('old home reaches packs directly and deep links keep their exact path and query', () => {
  for (const [path, expected = path] of [
    ['/', '/packs'], ['/?from=home', '/packs?from=home'], ['/packs'],
    ['/packs/potw-22-oct-26%3A%3A2026-10'], ['/players/105877654846760'],
    ['/players?q=%EC%84%A0%EC%88%98+%26+GK&filter=7&filter=5'],
    ['/simulator?pack=potw-22-oct-26%3A%3A2026-10'],
    ['/simulator?next=https%3A%2F%2Fexample.org%2F'],
  ]) {
    for (const method of ['GET', 'HEAD']) {
      const response = legacyPageRedirect(new Request(old + path, { method }));
      assert.equal(response.status, 308);
      assert.equal(response.headers.get('Location'), current + expected);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.equal(legacyPageRedirect(new Request(current + expected, { method })), null);
    }
  }
});

test('custom, local and unrelated hosts never redirect, even with a forwarded host', () => {
  for (const origin of [current, 'http://localhost:3000', old + '.example.org', 'https://preview.chatgpt.site']) {
    const headers = { 'X-Forwarded-Host': new URL(old).host };
    assert.equal(legacyPageRedirect(new Request(origin + '/simulator', { headers })), null);
  }
});

test('API calls, assets and writes on the old origin stay with the app', () => {
  for (const path of ['/api/v1/packs', '/studio-xi/scene-c150.js', '/fonts/title.woff',
    '/images/simulator/card.png', '/_next/static/entry.js', '/packs-api', '//example.org/']) {
    assert.equal(legacyPageRedirect(new Request(old + path)), null);
  }
  for (const method of ['POST', 'PUT', 'OPTIONS', 'DELETE']) {
    assert.equal(legacyPageRedirect(new Request(old + '/simulator', { method })), null);
  }
});
