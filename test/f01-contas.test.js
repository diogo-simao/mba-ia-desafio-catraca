import assert from 'node:assert/strict';
import test from 'node:test';
import { seed } from '../src/seed.js';
import { ORG_A, ORG_B, PARTICIPANT, startApp } from './apoio.js';

const ana = { name: 'Ana', email: 'ana@example.com', password: 'senha-da-ana' };
const countUsers = (db) => db.get('SELECT count(*) AS n FROM users').n;

test('F01-C4: a seed repete sem duplicar nem apagar', async (t) => {
  const { db, client } = await startApp(t);
  await client().post('/cadastro', ana);
  const before = countUsers(db);
  await seed(db);
  await seed(db);
  assert.equal(countUsers(db), before);
  for (const account of [ORG_A, ORG_B, PARTICIPANT, ana]) await client().login(account);
});

test('F01-C5: cadastro já entra, sair encerra a sessão e entrar de novo funciona', async (t) => {
  const { client } = await startApp(t);
  const browser = client();
  assert.equal((await browser.post('/cadastro', ana)).status, 303);
  assert.match((await browser.get('/')).text, /Ana/);

  const oldCookie = browser.cookie;
  assert.equal((await browser.post('/sair')).status, 303);
  browser.cookie = oldCookie;
  assert.doesNotMatch((await browser.get('/')).text, /Ana/);

  await client().login({ ...ana, email: ' ANA@example.com ' });
  assert.equal((await client().post('/entrar', { ...ana, password: 'outra-senha' })).status, 401);
  assert.equal((await client().post('/entrar', { email: 'ninguem@example.com', password: 'x' })).status, 401);
});

test('F01-C6: cadastro inválido não cria conta', async (t) => {
  const { db, client } = await startApp(t);
  await client().post('/cadastro', ana);
  const before = countUsers(db);
  const invalid = [
    { ...ana, email: 'b@example.com', name: '  ' },
    { ...ana, email: 'semarroba' },
    { ...ana, email: 'b@example.com', password: '1234567' },
    { ...ana, email: 'b@example.com', password: '😀234567' },
    { ...ana, email: 'ANA@Example.com' },
    {},
  ];
  for (const form of invalid) {
    const response = await client().post('/cadastro', form);
    assert.equal(response.status, 422, JSON.stringify(form));
  }
  assert.equal(countUsers(db), before);
});

test('F01-C7: só organizador entra na área de organizador', async (t) => {
  const { client } = await startApp(t);
  const visitor = await client().get('/organizador');
  assert.deepEqual([visitor.status, visitor.location], [303, '/entrar']);
  assert.equal((await (await client().login(PARTICIPANT)).get('/organizador')).status, 403);
  assert.equal((await (await client().login(ORG_A)).get('/organizador')).status, 200);
});

test('F01-C8: o papel enviado no formulário é ignorado', async (t) => {
  const { client } = await startApp(t);
  const browser = client();
  await browser.post('/cadastro', { ...ana, role: 'organizer' });
  assert.equal((await browser.get('/organizador')).status, 403);
});

test('a tela escapa o que a pessoa digita', async (t) => {
  const { client } = await startApp(t);
  const browser = client();
  await browser.post('/cadastro', { ...ana, name: '<script>alert(1)</script>' });
  const { text } = await browser.get('/');
  assert.doesNotMatch(text, /<script>alert/);
  assert.match(text, /&lt;script&gt;/);
});

test('endereço inexistente ou mal formado responde 404', async (t) => {
  const { client } = await startApp(t);
  assert.equal((await client().get('/nada')).status, 404);
  assert.equal((await client().get('/%E0%A4%A')).status, 404);
  assert.equal((await client().get('//')).status, 404);
  assert.equal((await client().get('//organizador')).status, 404);
  assert.equal((await client().get('/?origem=teste')).status, 200);
});
