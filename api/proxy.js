// api/proxy.js
// Plain Node.js Vercel Function (no TypeScript, no custom runtime)
const ORIGIN = 'https://www.skylinksimulations.com';

function rewriteLocation(loc, hostOrigin) {
  try {
    const u = new URL(loc, ORIGIN); // handles relative redirects
    if (u.origin === new URL(ORIGIN).origin) {
      return hostOrigin + u.pathname + u.search + u.hash;
    }
    return loc;
  } catch {
    return loc;
  }
}

module.exports = async (req, res) => {
  const proto = (req.headers['x-forwarded-proto'] || 'https');
  const host = req.headers.host;
  const hostOrigin = `${proto}://${host}`;
  const path = req.url || '/';
  const upstream = new URL(path, ORIGIN);

  // Build headers for upstream request
  const h = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) h.set(k, v.join(', '));
    else if (v) h.set(k, v);
  }
  h.set('Host', new URL(ORIGIN).host);
  h.set('Origin', ORIGIN);
  h.set('Referer', ORIGIN);
  h.delete('accept-encoding'); // simplifies response processing

  const method = (req.method || 'GET').toUpperCase();

  const init = {
    method,
    headers: h,
    redirect: 'manual',
    body: (method === 'GET' || method === 'HEAD') ? undefined : req,
  };

  const upstreamRes = await fetch(upstream.toString(), init);

  // Handle redirects (3xx) by rewriting Location back to our host
  if (upstreamRes.status >= 300 && upstreamRes.status < 400) {
    const loc = upstreamRes.headers.get('location') || '/';
    res.status(upstreamRes.status).setHeader('Location', rewriteLocation(loc, hostOrigin));
    return res.end();
  }

  // Copy headers, strip a few that can cause issues
  const headersToSend = {};
  upstreamRes.headers.forEach((v, k) => {
    if (/^content-security-policy$/i.test(k)) return;
    if (/^x-frame-options$/i.test(k)) return;
    if (/^transfer-encoding$/i.test(k)) return;
    headersToSend[k] = v;
  });

  // Rewrite cookie Domain to our host
  const setCookie = upstreamRes.headers.get('set-cookie');
  if (setCookie) {
    const cookies = setCookie.split(/,(?=[^;]+?=)/g).map(c =>
      c.replace(/;\s*Domain=[^;]+/i, `; Domain=${host}`)
    );
    headersToSend['set-cookie'] = cookies;
  }

  const ct = upstreamRes.headers.get('content-type') || '';

  if (ct.includes('text/html')) {
    let html = await upstreamRes.text();

    // Replace absolute origin (https://www.skylinksimulations.com) with our host origin
    const originOrigin = new URL(ORIGIN).origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const reAbs = new RegExp(originOrigin, 'g');
    html = html.replace(reAbs, hostOrigin);

    res.status(upstreamRes.status);
    for (const [k, v] of Object.entries(headersToSend)) res.setHeader(k, v);
    res.setHeader('content-type', 'text/html; charset=utf-8');
    return res.send(html);
  } else {
    // Binary / non-HTML passthrough
    const buf = Buffer.from(await upstreamRes.arrayBuffer());
    res.status(upstreamRes.status);
    for (const [k, v] of Object.entries(headersToSend)) res.setHeader(k, v);
    return res.send(buf);
  }
};
