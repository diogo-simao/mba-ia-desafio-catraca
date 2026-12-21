import { createServer } from 'node:http';
import { html, page } from './html.js';

const BODY_LIMIT = 64 * 1024;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Para interromper uma rota e levar a pessoa a outra página.
export class Redirect extends Error {
  constructor(location) {
    super(location);
    this.location = location;
  }
}

export const redirect = (location) => ({ status: 303, headers: { Location: location }, body: '' });

export const json = (status, value) => ({
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  body: JSON.stringify(value),
});

function compile(path) {
  const names = [];
  const pattern = path.replace(/:(\w+)/g, (_, name) => { names.push(name); return '([^/]+)'; });
  return { regex: new RegExp(`^${pattern}$`), names };
}

// Devolve null quando o corpo passa do limite; cada rota decide como responder.
async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= BODY_LIMIT) chunks.push(chunk);
  }
  return size > BODY_LIMIT ? null : Buffer.concat(chunks).toString('utf8');
}

export function createHttpApp({ loadContext }) {
  const routes = [];
  const guards = [];
  const add = (method) => (path, handler) => routes.push({ method, ...compile(path), handler });

  function findRoute(method, path) {
    for (const route of routes) {
      const match = route.method === method && route.regex.exec(path);
      if (!match) continue;
      try {
        return { handler: route.handler, params: Object.fromEntries(route.names.map((name, i) => [name, decodeURIComponent(match[i + 1])])) };
      } catch {
        return undefined; // % mal formado no endereço
      }
    }
    return undefined;
  }

  async function respond(req, ctx) {
    // `new URL` leria `//nada` como endereço de outro servidor.
    const [pathname] = req.url.split('?');
    ctx.path = pathname;
    ctx.rawBody = await readBody(req);
    loadContext(ctx);

    for (const guard of guards) {
      if (pathname !== guard.prefix && !pathname.startsWith(`${guard.prefix}/`)) continue;
      const blocked = guard.fn(ctx);
      if (blocked) return blocked;
    }

    const route = findRoute(req.method === 'HEAD' ? 'GET' : req.method, pathname);
    if (!route) throw new HttpError(404, 'Página não encontrada');
    ctx.params = route.params;
    ctx.form = Object.fromEntries(new URLSearchParams(ctx.rawBody ?? ''));
    return route.handler(ctx);
  }

  function respondError(error, ctx) {
    if (error instanceof Redirect) return redirect(error.location);
    const known = error instanceof HttpError;
    if (!known) console.error(error);
    const status = known ? error.status : 500;
    const message = known ? error.message : 'Algo deu errado do nosso lado. Tente de novo.';
    if (ctx.path?.startsWith('/api/')) return json(status, { error: status === 404 ? 'not_found' : 'internal_error' });
    return page(ctx, message, html`<p><a href="/">Voltar para a vitrine</a></p>`, { status });
  }

  const server = createServer(async (req, res) => {
    const ctx = { req, user: null, setCookies: [] };
    let response;
    try {
      response = await respond(req, ctx);
    } catch (error) {
      response = respondError(error, ctx);
    }
    if (ctx.setCookies.length) res.setHeader('Set-Cookie', ctx.setCookies);
    res.writeHead(response.status, { 'X-Content-Type-Options': 'nosniff', ...response.headers });
    res.end(req.method === 'HEAD' ? undefined : response.body);
  });

  return { server, get: add('GET'), post: add('POST'), guard: (prefix, fn) => guards.push({ prefix, fn }) };
}
