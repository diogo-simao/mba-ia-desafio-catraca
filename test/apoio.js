import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { seed } from '../src/seed.js';

export const ORG_A = { email: 'organizador.a@catraca.test', password: 'catraca-org-a' };
export const ORG_B = { email: 'organizador.b@catraca.test', password: 'catraca-org-b' };
export const PARTICIPANT = { email: 'participante@catraca.test', password: 'catraca-participante' };

// Produto inteiro, com banco próprio em pasta temporária.
export async function startApp(t, config) {
  const dir = mkdtempSync(join(tmpdir(), 'catraca-'));
  const dbPath = join(dir, 'teste.db');
  const app = createApp({ dbPath, config });
  await seed(app.db);
  await new Promise((resolve) => { app.server.listen(0, '127.0.0.1', resolve); });
  const base = `http://127.0.0.1:${app.server.address().port}`;
  t.after(async () => { await app.close(); rmSync(dir, { recursive: true }); });
  return { db: app.db, dbPath, base, client: () => new Client(base) };
}

// Um navegador mínimo: guarda o cookie e não segue redirecionamento sozinho.
class Client {
  constructor(base) { this.base = base; this.cookie = ''; }

  async send(method, path, { form, headers = {}, body } = {}) {
    const response = await fetch(this.base + path, {
      method,
      redirect: 'manual',
      headers: { ...(this.cookie && { cookie: this.cookie }), ...headers },
      body: form ? new URLSearchParams(form) : body,
    });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) this.cookie = setCookie.split(';')[0];
    return { status: response.status, location: response.headers.get('location'), text: await response.text() };
  }

  get(path, options) { return this.send('GET', path, options); }
  post(path, form) { return this.send('POST', path, { form: form ?? {} }); }

  async login(account) {
    const response = await this.post('/entrar', account);
    if (response.status !== 303) throw new Error(`Não entrou: ${response.status}`);
    return this;
  }
}
