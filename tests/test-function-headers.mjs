import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const source = fs.readFileSync(new URL('functions/[[path]].js', root), 'utf8');
const { onRequest } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const globalBlock = fs.readFileSync(new URL('_headers', root), 'utf8').split('\n\n')[0];
const expected = globalBlock.split('\n').slice(1).map(line => {
  const colon = line.indexOf(':');
  return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
});
for (const [path, status, location] of [
  ['/logo.png', 302, '/eg-mark.png'],
  ['/favicon-32x32.png', 302, '/eg-mark-32.png'],
  ['/favicon.ico?next=https://attacker.invalid', 302, '/eg-mark.ico'],
  ['/apple-touch-icon.png', 302, '/eg-mark-180.png'],
  ['/README.md', 404, null], ['/unknown', 404, null], ['/.env', 404, null],
]) {
  const response = onRequest({ request: new Request('https://www.encryptedguru.com' + path) });
  assert.equal(response.status, status, path);
  assert.equal(response.headers.get('Location'), location, path);
  assert.equal(response.headers.get('Cache-Control'), 'no-store', path);
  assert.equal(response.headers.get('X-Robots-Tag'), 'noindex', path);
  for (const [name, value] of expected) assert.equal(response.headers.get(name), value, path + ': ' + name);
  assert.equal(await response.text(), status === 404 ? 'Not Found\n' : '', path);
}
console.log('Function headers passed: 7 cases, all 6 global security headers match');
