import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP_DIR = dirname(fileURLToPath(import.meta.url));
const COOKIE = 'side_a_session';
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const MIME = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://www.youtube.com https://s.ytimg.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
  "connect-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join('; ');

function same(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

export function signSession(secret, now = Date.now()) {
  const payload = `v1.${Math.floor(now / 1000) + SESSION_SECONDS}`;
  const signature = createHmac('sha256', secret).update(`side-a-session:${payload}`).digest('base64url');
  return `${payload}.${signature}`;
}

export function validSession(token, secret, now = Date.now()) {
  if (typeof token !== 'string' || token.length > 150) return false;
  const [version, expiry, signature, extra] = token.split('.');
  const expiresAt = Number(expiry);
  if (version !== 'v1' || extra || !/^\d+$/.test(expiry || '') || !Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(now / 1000)) return false;
  if (expiresAt > Math.floor(now / 1000) + SESSION_SECONDS + 60) return false;
  const expected = createHmac('sha256', secret).update(`side-a-session:${version}.${expiry}`).digest('base64url');
  return same(signature || '', expected);
}

function getCookie(req) {
  for (const cookie of (req.headers.cookie || '').split(';')) {
    const i = cookie.indexOf('=');
    if (cookie.slice(0, i).trim() === COOKIE) return cookie.slice(i + 1).trim();
  }
  return '';
}

async function readBody(req) {
  if (Number(req.headers['content-length']) > 2048) throw Object.assign(new Error('Request too large'), { status: 413 });
  let body = '';
  for await (const chunk of req) {
    body += chunk.toString('utf8');
    if (Buffer.byteLength(body) > 2048) throw Object.assign(new Error('Request too large'), { status: 413 });
  }
  try { return JSON.parse(body); } catch { throw Object.assign(new Error('Invalid request'), { status: 400 }); }
}

export function createApp({
  secret = process.env.SIDE_A_INVITE_KEY || '',
  devMode = process.env.SIDE_A_DEV_MODE === '1' && process.env.NODE_ENV !== 'production',
  production = process.env.NODE_ENV === 'production',
  publicDir = resolve(APP_DIR, 'public'),
  dedication = process.env.SIDE_A_DEDICATION || 'For Mom',
  message = process.env.SIDE_A_MESSAGE || 'Your kind of music. Take your time.',
  now = () => Date.now()
} = {}) {
  if (production && devMode) throw new Error('Development access cannot be enabled in production.');
  if (!devMode && !/^[A-Za-z0-9_-]{32,128}$/.test(secret)) {
    throw new Error('Set SIDE_A_INVITE_KEY to a random URL-safe value of at least 32 characters. Access stays closed without it.');
  }
  const failedAttempts = new Map();
  const rootDir = resolve(publicDir);

  return http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-Frame-Options', 'DENY');
    if (production) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    const send = (status, body, type = 'application/json; charset=utf-8') => {
      res.statusCode = status;
      res.setHeader('Content-Type', type);
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const json = (status, data) => send(status, JSON.stringify(data));
    try {
      const url = new URL(req.url, 'http://side-a.local');
      const pathname = decodeURIComponent(url.pathname);
      if (pathname.includes('\0') || pathname.includes('\\')) return json(400, { error: 'Invalid path.' });
      if (!['GET', 'HEAD', 'POST'].includes(req.method)) {
        res.setHeader('Allow', 'GET, HEAD, POST');
        return json(405, { error: 'Method not allowed.' });
      }
      if (pathname === '/healthz' && ['GET', 'HEAD'].includes(req.method)) return json(200, { status: 'ok' });
      if (pathname === '/robots.txt' && ['GET', 'HEAD'].includes(req.method)) return send(200, 'User-agent: *\nDisallow: /\n', 'text/plain; charset=utf-8');

      if (req.method === 'POST') {
        if (!['/api/unlock', '/api/logout'].includes(pathname)) return json(404, { error: 'Not found.' });
        // Browser POSTs must originate on this exact host. Non-browser clients may omit Origin.
        if (req.headers.origin) {
          let source;
          try { source = new URL(req.headers.origin); } catch { return json(403, { error: 'Request origin not allowed.' }); }
          if (source.host !== req.headers.host || (production && source.protocol !== 'https:')) return json(403, { error: 'Request origin not allowed.' });
        }
        const cookieFlags = `Path=/; HttpOnly; SameSite=Lax${production ? '; Secure' : ''}`;
        if (pathname === '/api/logout') {
          res.setHeader('Set-Cookie', `${COOKIE}=; Max-Age=0; ${cookieFlags}`);
          return json(200, { ok: true });
        }
        if (!(req.headers['content-type'] || '').startsWith('application/json')) return json(415, { error: 'JSON is required.' });
        // Do not log request bodies, URLs, cookies, or invite values.
        const ip = req.socket.remoteAddress || 'unknown';
        const timestamp = now();
        const recent = failedAttempts.get(ip);
        if (recent && recent.until > timestamp && recent.count >= 30) {
          res.setHeader('Retry-After', '60');
          return json(429, { error: 'Please wait a minute before trying again.' });
        }
        const data = await readBody(req);
        if (!devMode && (typeof data?.key !== 'string' || !same(data.key, secret))) {
          const next = recent && recent.until > timestamp ? recent : { count: 0, until: timestamp + 60000 };
          next.count++;
          failedAttempts.set(ip, next);
          if (failedAttempts.size > 1000) for (const [key, value] of failedAttempts) if (value.until <= timestamp) failedAttempts.delete(key);
          return json(401, { error: 'That invitation did not open. Please use the complete link you were sent.' });
        }
        failedAttempts.delete(ip);
        res.setHeader('Set-Cookie', `${COOKIE}=${signSession(secret || 'development-only-local-access', timestamp)}; Max-Age=${SESSION_SECONDS}; ${cookieFlags}`);
        return json(200, { ok: true });
      }

      const authorized = devMode || validSession(getCookie(req), secret, now());
      // The invitation page and its tiny script are the only public UI assets.
      if (pathname === '/invite.mjs') {
        return send(200, await readFile(resolve(APP_DIR, 'invite.mjs')), MIME['.mjs']);
      }
      if (!authorized) {
        if (pathname === '/' || pathname === '/index.html') {
          return send(200, await readFile(resolve(APP_DIR, 'invite.html')), MIME['.html']);
        }
        return json(401, { error: 'Open your private invitation link to continue.' });
      }
      if (pathname === '/api/config') return json(200, { dedication, message, release: '1.0.0', years: [1964, 1984] });
      if (pathname.startsWith('/api/')) return json(404, { error: 'Not found.' });
      const relative = pathname === '/' ? '/index.html' : pathname;
      const file = resolve(rootDir, `.${relative}`);
      if (!file.startsWith(rootDir + sep) || relative.split('/').some(part => part.startsWith('.'))) return json(404, { error: 'Not found.' });
      const fileStat = await stat(file).catch(() => null);
      if (!fileStat?.isFile()) return json(404, { error: 'Not found.' });
      const type = MIME[extname(file)];
      if (!type) return json(404, { error: 'Not found.' });
      return send(200, await readFile(file), type);
    } catch (error) {
      if (res.headersSent) return res.destroy();
      const status = error.status || (error instanceof URIError ? 400 : 500);
      return json(status, { error: status === 500 ? 'Something went wrong. Please try again.' : 'Invalid request.' });
    }
  });
}

export function startApp() {
  const devMode = process.env.SIDE_A_DEV_MODE === '1' && process.env.NODE_ENV !== 'production';
  const port = Number(process.env.PORT || 4317);
  const host = devMode ? '127.0.0.1' : '0.0.0.0';
  const server = createApp();
  server.listen(port, host, () => console.log(`Side A ready on port ${port}${devMode ? ' (localhost development)' : ''}`));
  process.on('SIGTERM', () => server.close(() => process.exit(0)));
  process.on('SIGINT', () => server.close(() => process.exit(0)));
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) startApp();
