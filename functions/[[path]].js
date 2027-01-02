// Keep these values aligned with the global block in _headers.
const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Strict-Transport-Security": "max-age=31536000",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'self'; style-src 'self'; img-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'"
};

const retiredAssets = new Map([
  ["/logo.png", "/eg-mark.png"],
  ["/favicon-32x32.png", "/eg-mark-32.png"],
  ["/favicon.ico", "/eg-mark.ico"],
  ["/apple-touch-icon.png", "/eg-mark-180.png"],
]);

export function onRequest({ request }) {
  const pathname = new URL(request.url).pathname;
  const replacement = retiredAssets.get(pathname);

  if (replacement) {
    return new Response(null, {
      status: 302,
      headers: {
        ...securityHeaders,
        "Cache-Control": "no-store",
        "Location": replacement,
        "X-Robots-Tag": "noindex",
      },
    });
  }

  return new Response("Not Found\n", {
    status: 404,
    headers: {
      ...securityHeaders,
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
      "X-Robots-Tag": "noindex",
    },
  });
}
