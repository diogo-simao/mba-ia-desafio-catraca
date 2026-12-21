import assert from 'node:assert/strict';
import test from 'node:test';
import { formatMoney, parseInputDate, parseMoney, toApiDate } from '../src/core/format.js';
import { ORG_A, ORG_B, PARTICIPANT, createEvent, eventForm, insertTicket, startApp } from './apoio.js';

const yesterday = () => new Date(Date.now() - 27 * 3600 * 1000).toISOString().slice(0, 16);

const INVALID = [
  { name: ' ' }, { venue: '' }, { startsAt: '' }, { startsAt: yesterday() }, { startsAt: '2027-02-31T20:00' },
  { capacity: '0' }, { capacity: '-1' }, { capacity: '1.5' }, { capacity: '' },
  { price: '0' }, { price: '-10' }, { price: 'abc' }, { price: '' },
];

test('datas e dinheiro', () => {
  assert.equal(toApiDate(parseInputDate('2026-12-31T22:30')), '2026-12-31T22:30:00-03:00');
  assert.equal(formatMoney(123456789), 'R$ 1.234.567,89');
  assert.equal(formatMoney(5), 'R$ 0,05');
  const cases = { 100: 10000, '100,00': 10000, '100.5': 10050, '1.000,00': 100000, '1.000': 100000, 'R$ 20,00': 2000, '1,234': null, '10,': null, '0.500': null, '0.001': null, '0.50': 50 };
  for (const [text, cents] of Object.entries(cases)) assert.equal(parseMoney(text), cents, text);
});

test('F02-C1: evento válido nasce rascunho com página própria', async (t) => {
  const { client } = await startApp(t);
  const org = await client().login(ORG_A);
  const id = await createEvent(org, { name: 'Jazz no Porão' }, { publish: false });
  const { status, text } = await org.get(`/organizador/eventos/${id}`);
  assert.equal(status, 200);
  assert.match(text, /Jazz no Porão/);
  assert.match(text, /Situação: Rascunho/);
});

test('F02-C2: criação inválida é rejeitada', async (t) => {
  const { db, client } = await startApp(t);
  const org = await client().login(ORG_A);
  for (const change of INVALID) {
    assert.equal((await org.post('/organizador/eventos', eventForm(change))).status, 422, JSON.stringify(change));
  }
  assert.equal(db.get('SELECT count(*) AS n FROM events').n, 0);
});

test('F02-C3: edição inválida é rejeitada e não muda nada', async (t) => {
  const { db, client } = await startApp(t);
  const org = await client().login(ORG_A);
  const id = await createEvent(org);
  const before = db.get('SELECT * FROM events WHERE id = ?', id);
  for (const change of INVALID) {
    assert.equal((await org.post(`/organizador/eventos/${id}/editar`, eventForm(change))).status, 422, JSON.stringify(change));
  }
  assert.deepEqual(db.get('SELECT * FROM events WHERE id = ?', id), before);
});

test('F02-C4: rascunho fica fora da vitrine, publicado aparece e edição reflete', async (t) => {
  const { client } = await startApp(t);
  const org = await client().login(ORG_A);
  const id = await createEvent(org, { name: 'Jazz no Porão', capacity: '2', price: '100,00' }, { publish: false });
  assert.doesNotMatch((await client().get('/')).text, /Jazz no Porão/);
  assert.equal((await client().get(`/eventos/${id}`)).status, 404);

  await org.post(`/organizador/eventos/${id}/publicar`);
  const { text } = await client().get('/');
  for (const expected of ['Jazz no Porão', 'Bar do Zé', 'R$ 100,00', 'Vagas disponíveis: 2']) assert.ok(text.includes(expected), expected);

  await org.post(`/organizador/eventos/${id}/editar`, eventForm({ name: 'Jazz no Sótão', price: '150' }));
  const edited = (await client().get('/')).text;
  assert.ok(edited.includes('Jazz no Sótão') && edited.includes('R$ 150,00'));
});

test('F02-C5: lotação não fica abaixo das vagas ocupadas', async (t) => {
  const { db, client } = await startApp(t);
  const org = await client().login(ORG_A);
  const id = await createEvent(org, { capacity: '5' });
  for (const status of ['confirmed', 'confirmed', 'pending', 'declined', 'refunded', 'cancelled']) insertTicket(db, id, status);
  const edit = (capacity) => org.post(`/organizador/eventos/${id}/editar`, eventForm({ capacity }));
  assert.equal((await edit('2')).status, 422);
  assert.equal((await edit('3')).status, 303);
  assert.match((await client().get('/')).text, /Vagas disponíveis: 0/);
  assert.equal((await edit('4')).status, 303);
  assert.throws(() => db.run('UPDATE events SET capacity = 2 WHERE id = ?', id), /capacity_below_occupied/);
});

test('F02-C6 e X-F02-F01: evento só aparece para o dono', async (t) => {
  const { db, client } = await startApp(t);
  const orgA = await client().login(ORG_A);
  const id = await createEvent(orgA, { name: 'Segredo de A' }, { publish: false });
  const url = `/organizador/eventos/${id}`;
  const orgB = await client().login(ORG_B);
  const participant = await client().login(PARTICIPANT);

  assert.match((await orgA.get('/organizador')).text, /Segredo de A/);
  assert.doesNotMatch((await orgB.get('/organizador')).text, /Segredo de A/);
  for (const [browser, status] of [[orgB, 404], [participant, 403], [client(), 303]]) {
    for (const response of [await browser.get(url), await browser.post(`${url}/editar`, eventForm()), await browser.post(`${url}/publicar`)]) {
      assert.equal(response.status, status);
      assert.doesNotMatch(response.text, /Segredo de A|Bar do Zé/);
    }
  }
  const { name, status } = db.get('SELECT name, status FROM events WHERE id = ?', id);
  assert.deepEqual([name, status], ['Segredo de A', 'draft']);
});

test('rascunho com data vencida não é publicado', async (t) => {
  const { db, client } = await startApp(t);
  const org = await client().login(ORG_A);
  const id = await createEvent(org, { name: 'Vencido' }, { publish: false });
  db.run("UPDATE events SET starts_at = '2020-01-01T12:00:00.000Z' WHERE id = ?", id);
  assert.equal((await org.post(`/organizador/eventos/${id}/publicar`)).status, 422);
  assert.equal(db.get('SELECT status FROM events WHERE id = ?', id).status, 'draft');
  assert.doesNotMatch((await client().get('/')).text, /Vencido/);
});
