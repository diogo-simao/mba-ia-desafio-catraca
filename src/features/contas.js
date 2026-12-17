import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { html, page } from '../core/html.js';
import { HttpError, Redirect, redirect } from '../core/http.js';
import { newId } from '../core/ids.js';
import { isEmail } from '../core/validate.js';

const COOKIE = 'catraca_sessao';
const SESSION_DAYS = 7;
const MIN_PASSWORD = 8;
const scryptAsync = promisify(scrypt);

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const normalizeEmail = (value) => (value ?? '').trim().toLowerCase();

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${(await scryptAsync(password, salt, 32)).toString('hex')}`;
}

async function passwordMatches(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(await scryptAsync(password, salt, 32), Buffer.from(hash, 'hex'));
}

// Devolve false quando o e-mail já tem conta.
export async function createUser(db, { name, email, password, role }) {
  const passwordHash = await hashPassword(password);
  const { changes } = db.run(
    'INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?) ON CONFLICT (email) DO NOTHING',
    newId('usr'), name, normalizeEmail(email), passwordHash, role,
  );
  return changes === 1;
}

export function requireRole(ctx, role) {
  if (!ctx.user) throw new Redirect('/entrar');
  if (ctx.user.role !== role) throw new HttpError(403, 'Você não tem acesso a esta área');
}

const sessionToken = (req) =>
  (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

export function setFlash(ctx, message) {
  ctx.db.run('UPDATE sessions SET flash = ? WHERE token_hash = ?', message, ctx.sessionHash);
}

export function loadSession(db, ctx) {
  ctx.db = db;
  const token = sessionToken(ctx.req);
  if (!token) return;
  const hash = sha256(token);
  const row = db.get(
    `SELECT u.id, u.name, u.email, u.role, s.flash FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
    hash, Date.now(),
  );
  if (!row) return;
  const { flash, ...user } = row;
  ctx.user = user;
  ctx.sessionHash = hash;
  ctx.takeFlash = () => {
    if (flash) db.run('UPDATE sessions SET flash = NULL WHERE token_hash = ?', hash);
    return flash;
  };
}

function startSession(ctx, userId) {
  const token = randomBytes(32).toString('base64url');
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  ctx.db.run('DELETE FROM sessions WHERE expires_at <= ?', Date.now());
  ctx.db.run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', sha256(token), userId, Date.now() + maxAge * 1000);
  ctx.setCookies.push(`${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`);
}

const signupForm = (values = {}) => html`
  <form method="post" action="/cadastro" class="card">
    <label>Nome <input name="name" required maxlength="120" autocomplete="name" value="${values.name}"></label>
    <label>E-mail <input name="email" type="email" required autocomplete="email" value="${values.email}"></label>
    <label>Senha (mínimo de ${MIN_PASSWORD} caracteres) <input name="password" type="password" required minlength="${MIN_PASSWORD}" autocomplete="new-password"></label>
    <button>Criar conta</button>
  </form>
  <p>Já tem conta? <a href="/entrar">Entrar</a></p>`;

const loginForm = (values = {}) => html`
  <form method="post" action="/entrar" class="card">
    <label>E-mail <input name="email" type="email" required autocomplete="email" value="${values.email}"></label>
    <label>Senha <input name="password" type="password" required autocomplete="current-password"></label>
    <button>Entrar</button>
  </form>
  <p>Ainda não tem conta? <a href="/cadastro">Criar conta</a></p>`;

function signupError({ name, email, password }) {
  if (!name?.trim()) return 'Informe o seu nome.';
  if (name.length > 120) return 'O nome pode ter até 120 caracteres.';
  if (!isEmail(normalizeEmail(email))) return 'Informe um e-mail válido.';
  if ([...(password ?? '')].length < MIN_PASSWORD) return `A senha precisa de pelo menos ${MIN_PASSWORD} caracteres.`;
  return null;
}

async function signup(ctx) {
  const { name, email, password } = ctx.form;
  const reject = (error) => page(ctx, 'Criar conta', signupForm(ctx.form), { status: 422, error });
  const error = signupError(ctx.form);
  if (error) return reject(error);
  if (!(await createUser(ctx.db, { name: name.trim(), email, password, role: 'participant' }))) return reject('Este e-mail já tem conta.');
  startSession(ctx, ctx.db.get('SELECT id FROM users WHERE email = ?', normalizeEmail(email)).id);
  return redirect('/');
}

async function login(ctx) {
  const user = ctx.db.get('SELECT id, role, password_hash FROM users WHERE email = ?', normalizeEmail(ctx.form.email));
  if (!user || !(await passwordMatches(ctx.form.password ?? '', user.password_hash))) {
    return page(ctx, 'Entrar', loginForm(ctx.form), { status: 401, error: 'E-mail ou senha incorretos.' });
  }
  startSession(ctx, user.id);
  return redirect(user.role === 'organizer' ? '/organizador' : '/');
}

function logout(ctx) {
  if (ctx.sessionHash) ctx.db.run('DELETE FROM sessions WHERE token_hash = ?', ctx.sessionHash);
  ctx.setCookies.push(`${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return redirect('/');
}

export default {
  id: 'contas',
  migrations: [`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('participant', 'organizer')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users (id),
      flash TEXT,
      expires_at INTEGER NOT NULL
    );
  `],
  register(app) {
    app.get('/cadastro', (ctx) => page(ctx, 'Criar conta', signupForm()));
    app.post('/cadastro', signup);
    app.get('/entrar', (ctx) => page(ctx, 'Entrar', loginForm()));
    app.post('/entrar', login);
    app.post('/sair', logout);
  },
};
