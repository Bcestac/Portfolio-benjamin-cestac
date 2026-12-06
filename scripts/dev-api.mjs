import http from 'node:http';
import * as contactHandler from '../api/contact.ts';

const PORT = Number(process.env.API_PORT || 3001);
const HOST = process.env.API_HOST || '127.0.0.1';
const MAX_BODY_BYTES = 64 * 1024;

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error('PAYLOAD_TOO_LARGE'));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function toWebHeaders(nodeHeaders) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(nodeHeaders)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else if (value !== undefined) {
      headers.set(key, value);
    }
  }
  return headers;
}

const server = http.createServer(async (req, res) => {
  const method = (req.method || 'GET').toUpperCase();
  const url = new URL(req.url || '/', `http://${req.headers.host || `${HOST}:${PORT}`}`);

  if (url.pathname !== '/api/contact') {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'not_found' }));
    return;
  }

  const handler = contactHandler[method];
  if (typeof handler !== 'function') {
    res.writeHead(405, {
      'Content-Type': 'application/json; charset=utf-8',
      Allow: 'POST',
    });
    res.end(JSON.stringify({ error: 'method_not_allowed' }));
    return;
  }

  try {
    const headers = toWebHeaders(req.headers);
    if (!headers.has('x-forwarded-for') && req.socket.remoteAddress) {
      headers.set('x-forwarded-for', req.socket.remoteAddress);
    }

    let body;
    if (method !== 'GET' && method !== 'HEAD') {
      const buffer = await readRequestBody(req);
      body = buffer.length > 0 ? buffer : undefined;
    }

    const webRequest = new Request(url.toString(), {
      method,
      headers,
      body,
    });

    const webResponse = await handler(webRequest);
    const responseBody = Buffer.from(await webResponse.arrayBuffer());
    const responseHeaders = Object.fromEntries(webResponse.headers.entries());

    res.writeHead(webResponse.status, responseHeaders);
    res.end(method === 'HEAD' ? undefined : responseBody);
  } catch (error) {
    if (error instanceof Error && error.message === 'PAYLOAD_TOO_LARGE') {
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'payload_too_large' }));
      return;
    }
    console.error('[dev-api] Unexpected error:', error instanceof Error ? error.name : 'unknown');
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'server_error' }));
  }
});

server.listen(PORT, HOST, () => {
  const hasKey = Boolean(process.env.RESEND_API_KEY?.trim());
  console.log(`[dev-api] Listening on http://${HOST}:${PORT}/api/contact (RESEND_API_KEY: ${hasKey ? 'set' : 'missing'})`);
});
