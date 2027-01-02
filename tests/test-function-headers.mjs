import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const source = fs.readFileSync(new URL('functions/[[path]].js', root), 'utf8');
const { onRequest } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const headersText = fs.readFileSync(new URL('_headers', root), 'utf8').trim();
const blocks = headersText.split(/\n\n+/).map((block) => {
  const lines = block.split('\n');
  const pattern = lines[0].trim();
  const entries = lines.slice(1).map((line) => {
    const colon = line.indexOf(':');
    return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
  });
  return { pattern, entries };
});

assert.ok(blocks.length <= 100, '_headers exceeds Cloudflare Pages 100-rule limit');
const globalBlock = blocks[0];
assert.equal(globalBlock.pattern, '/*', '_headers must start with the global /* rule');
const expected = globalBlock.entries;
const globalMap = new Map(expected);

// Pin required security headers and core semantics independently so deleting a
// header from both _headers and functions/[[path]].js cannot pass silently.
const requiredHeaders = [
  'X-Content-Type-Options',
  'X-Frame-Options',
  'Strict-Transport-Security',
  'Referrer-Policy',
  'Permissions-Policy',
  'Cross-Origin-Opener-Policy',
  'Content-Security-Policy',
];

const assertSecuritySemantics = (map, label) => {
  for (const name of requiredHeaders) {
    assert.ok(map.has(name), `${label}: missing required header ${name}`);
  }
  assert.equal(map.get('X-Content-Type-Options'), 'nosniff', `${label}: nosniff`);
  assert.equal(map.get('X-Frame-Options'), 'DENY', `${label}: X-Frame-Options`);
  const hstsMatch = /max-age=(\d+)/.exec(map.get('Strict-Transport-Security'));
  assert.ok(hstsMatch && Number(hstsMatch[1]) >= 31536000, `${label}: HSTS max-age >= 1 year`);
  assert.equal(map.get('Referrer-Policy'), 'strict-origin-when-cross-origin', `${label}: Referrer-Policy`);
  const pp = map.get('Permissions-Policy');
  for (const directive of ['camera=()', 'microphone=()', 'geolocation=()', 'payment=()']) {
    assert.ok(pp.includes(directive), `${label}: Permissions-Policy missing ${directive}`);
  }
  assert.equal(map.get('Cross-Origin-Opener-Policy'), 'same-origin', `${label}: COOP`);
  const csp = map.get('Content-Security-Policy');
  for (const directive of [
    "default-src 'self'",
    "style-src 'self'",
    "img-src 'self'",
    "script-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ]) {
    assert.ok(csp.includes(directive), `${label}: CSP missing ${directive}`);
  }
  assert.ok(!/unsafe-inline|unsafe-eval|\*/.test(csp), `${label}: CSP contains permissive token`);
};

assertSecuritySemantics(globalMap, '_headers /*');

// Ensure no public file matches more than one Cache-Control rule in _headers.
const toRegex = (pattern) => {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
};
const cacheRules = blocks
  .filter((b) => b.entries.some(([k]) => k.toLowerCase() === 'cache-control'))
  .map((b) => ({ pattern: b.pattern, re: toRegex(b.pattern) }));
const publicFiles = fs.readFileSync(new URL('scripts/public-files.txt', root), 'utf8')
  .split('\n')
  .filter(Boolean);
for (const file of publicFiles) {
  const urlPath = '/' + file;
  const matches = cacheRules.filter((r) => r.re.test(urlPath)).map((r) => r.pattern);
  assert.ok(matches.length <= 1, `${urlPath} matches multiple Cache-Control rules: ${matches.join(', ')}`);
}

const cases = [
  ['/logo.png', 302, '/eg-mark.png'],
  ['/favicon-32x32.png', 302, '/eg-mark-32.png'],
  ['/favicon.ico?next=https://attacker.invalid', 302, '/eg-mark.ico'],
  ['/apple-touch-icon.png', 302, '/eg-mark-180.png'],
  ['/README.md', 404, null],
  ['/unknown', 404, null],
  ['/.env', 404, null],
  ['/scripts/build-site.sh', 404, null],
  ['/runbooks/test.md', 404, null],
  ['/functions/[[path]].js', 404, null],
  ['/encryptedguru-v0.3-site.zip', 404, null],
  ['/app.log', 404, null],
  ['/file.bak', 404, null],
  ['/priv.pem', 404, null],
  ['/priv.key', 404, null],
];
for (const [path, status, location] of cases) {
  const response = onRequest({ request: new Request('https://www.encryptedguru.com' + path) });
  assert.equal(response.status, status, path);
  assert.equal(response.headers.get('Location'), location, path);
  assert.equal(response.headers.get('Cache-Control'), 'no-store', path);
  assert.equal(response.headers.get('X-Robots-Tag'), 'noindex', path);
  for (const [name, value] of expected) assert.equal(response.headers.get(name), value, path + ': ' + name);
  assertSecuritySemantics(new Map(requiredHeaders.map((name) => [name, response.headers.get(name)])), path);
  assert.equal(await response.text(), status === 404 ? 'Not Found\n' : '', path);
}
console.log(`Function headers passed: ${cases.length} cases, all ${requiredHeaders.length} pinned security headers match, ${blocks.length} _headers rules with zero Cache-Control overlap`);
