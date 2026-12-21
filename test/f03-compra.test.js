import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { eventWithSeats } from '../src/features/eventos.js';
import { purchase } from '../src/features/compras.js';
import { settleDue } from '../src/features/gateway-simulado.js';
import { ORG_A, PARTICIPANT, createEvent, eventForm, startApp } from './apoio.js';

const card = (end) => `400000000000${end}`;
const buy = (browser, eventId, cardNumber = card('0001')) => browser.post(`/eventos/${eventId}/comprar`, { cardNumber });
const statusOf = (db, id) => db.get('SELECT status FROM tickets WHERE id = ?', id).status;
const countTickets = (db, eventId) => db.get('SELECT count(*) AS n FROM tickets WHERE event_id = ?', eventId).n;

async function scenario(t, changes, options) {
  const app = await startApp(t);
  const organizer = await app.client().login(ORG_A);
  const participant = await app.client().login(PARTICIPANT);
  const eventId = await createEvent(organizer, changes, options);
  return { ...app, organizer, participant, eventId };
}

test('F03-C1 e F03-C10: compra nasce pendente, ocupa vaga e só participante compra', async (t) => {
  const { db, client, organizer, participant, eventId } = await scenario(t, { capacity: '2' });
  assert.equal((await buy(client(), eventId)).location, '/entrar');
  assert.equal((await buy(organizer, eventId)).status, 403);
  assert.equal(countTickets(db, eventId), 0);

  assert.equal((await buy(participant, eventId)).location, '/meus-ingressos');
  assert.match((await participant.get('/meus-ingressos')).text, /Pendente/);
  assert.match((await client().get('/')).text, /Vagas disponíveis: 1/);
});

test('F03-C2: cartão sem 16 dígitos não cria ingresso', async (t) => {
  const { db, participant, eventId } = await scenario(t);
  for (const number of ['', '123', '4'.repeat(15), '4'.repeat(17), '400000000000000a']) {
    assert.equal((await buy(participant, eventId, number)).status, 422, number);
  }
  assert.equal(countTickets(db, eventId), 0);
});

test('F03-C3 a F03-C5: cada final de cartão responde no prazo e com o resultado do brief', async (t) => {
  const { db, eventId } = await scenario(t, { capacity: '500' });
  const cases = [['0001', 'confirmed', 2, 5], ['0002', 'declined', 2, 5], ['9999', 'declined', 2, 5], ['0003', 'confirmed', 30, 40], ['0004', 'declined', 30, 40]];
  for (const [end, outcome, min, max] of cases) {
    for (let i = 0; i < 40; i += 1) {
      const start = Date.now();
      const { id } = purchase(db, { eventId, cardNumber: card(end), buyerEmail: 'x@example.com', channel: 'web' });
      const charge = db.get('SELECT outcome, respond_at FROM gateway_charges WHERE ticket_id = ?', id);
      assert.equal(charge.outcome, outcome);
      const wait = (charge.respond_at - start) / 1000;
      assert.ok(wait >= min && wait <= max, `${end}: ${wait} s`);
    }
  }
});

test('F03-C4 e F03-C6: pendente ocupa, esgotado é recusado e recusa libera a vaga', async (t) => {
  const { db, client, participant, eventId } = await scenario(t, { capacity: '1' });
  await buy(participant, eventId, card('0004'));
  const page = (await participant.get(`/eventos/${eventId}`)).text;
  assert.match(page, /Ingressos esgotados/);
  assert.doesNotMatch(page, /cardNumber/);
  assert.match((await client().get('/')).text, /Ingressos esgotados/);
  const refused = await buy(participant, eventId);
  assert.equal(refused.status, 409);
  assert.match(refused.text, /Ingressos esgotados/);

  settleDue(db, Date.now() + 29_000);
  assert.equal(eventWithSeats(db, eventId).available, 0);
  settleDue(db, Date.now() + 41_000);
  assert.equal(eventWithSeats(db, eventId).available, 1);
  assert.match((await participant.get('/meus-ingressos')).text, /Recusado/);
});

test('F03-C8 e X-F03-F01: conta nova compra e só ela vê o ingresso', async (t) => {
  const { db, client, participant, eventId } = await scenario(t, { name: 'Jazz no Porão' });
  const ana = client();
  await ana.post('/cadastro', { name: 'Ana', email: 'ana@example.com', password: 'senha-da-ana' });
  await buy(ana, eventId);
  await buy(ana, eventId);
  settleDue(db, Date.now() + 5_000);
  const codes = db.all('SELECT code FROM tickets').map((row) => row.code);
  assert.equal(new Set(codes).size, 2);
  const { text } = await ana.get('/meus-ingressos');
  for (const expected of ['Jazz no Porão', 'Confirmado', ...codes]) assert.ok(text.includes(expected), expected);
  assert.ok(!(await participant.get('/meus-ingressos')).text.includes(codes[0]));
});

test('F03-C9: a resposta do gateway sobrevive a um reinício', async (t) => {
  const { db, dbPath, eventId } = await scenario(t);
  const { id } = purchase(db, { eventId, cardNumber: card('0003'), buyerEmail: 'x@example.com', channel: 'web' });
  const restarted = createApp({ dbPath });
  settleDue(restarted.db, Date.now() + 40_000);
  assert.equal(statusOf(restarted.db, id), 'confirmed');
  for (const stop of restarted.stopTasks) stop();
  restarted.db.close();
});

test('X-F03-F02: rascunho não vende, lotação respeita compras reais e preço pago não muda', async (t) => {
  const { db, organizer, participant, eventId } = await scenario(t, { capacity: '3', price: '100' });
  const draft = await createEvent(organizer, {}, { publish: false });
  assert.equal((await buy(participant, draft)).status, 404);
  await buy(participant, eventId);
  await buy(participant, eventId);
  const edit = (changes) => organizer.post(`/organizador/eventos/${eventId}/editar`, eventForm(changes));
  assert.equal((await edit({ capacity: '1' })).status, 422);
  assert.equal((await edit({ capacity: '3', price: '150' })).status, 303);
  await buy(participant, eventId);
  assert.deepEqual(db.all('SELECT price_cents FROM tickets ORDER BY rowid').map((row) => row.price_cents), [10000, 10000, 15000]);
});

test('F03-C7: rajada de 30 compras pela vitrine, em 10 rodadas', async (t) => {
  const { db, organizer, participant } = await scenario(t);
  for (let round = 0; round < 10; round += 1) {
    const eventId = await createEvent(organizer, { capacity: '5' });
    const responses = await Promise.all(Array.from({ length: 30 }, () => buy(participant, eventId)));
    assert.equal(responses.filter((r) => r.status === 303).length, 5);
    assert.equal(responses.filter((r) => r.status === 409).length, 25);
    assert.equal(countTickets(db, eventId), 5);
  }
});

// Vários processos no mesmo arquivo: aqui a disputa é real, sem a fila natural de um processo só.
async function raceProcesses(t, dbPath, mode) {
  const children = Array.from({ length: 6 }, () => fork(new URL('./comprador.js', import.meta.url), [dbPath, mode]));
  t.after(() => children.forEach((child) => child.kill()));
  await Promise.all(children.map((child) => once(child, 'message')));
  return async (eventId) => {
    const answers = children.map((child) => once(child, 'message'));
    for (const child of children) child.send({ eventId, attempts: 5 });
    return (await Promise.all(answers)).map(([outcomes]) => outcomes);
  };
}

const total = (results, outcome) => results.reduce((sum, r) => sum + (r[outcome] ?? 0), 0);

test('F03-C7: 6 processos disputando o mesmo evento, em 20 rodadas', { timeout: 120_000 }, async (t) => {
  const { db, dbPath, organizer } = await scenario(t);
  const race = await raceProcesses(t, dbPath, 'real');
  for (let round = 0; round < 20; round += 1) {
    const eventId = await createEvent(organizer, { capacity: '5' });
    const results = await race(eventId);
    assert.deepEqual([total(results, 'sold'), total(results, 'sold_out')], [5, 25], JSON.stringify(results));
    assert.equal(countTickets(db, eventId), 5);
  }
});

test('controle: sem transação e sem gatilho, a mesma disputa vende demais', { timeout: 60_000 }, async (t) => {
  const { db, dbPath, organizer } = await scenario(t);
  db.exec('DROP TRIGGER tickets_within_capacity');
  const race = await raceProcesses(t, dbPath, 'ingenuo');
  const eventId = await createEvent(organizer, { capacity: '5' });
  await race(eventId);
  assert.ok(countTickets(db, eventId) > 5, 'o teste de concorrência não enxergaria o defeito');
});

test('o banco recusa ingresso acima da lotação mesmo fora de purchase', async (t) => {
  const { db, eventId } = await scenario(t, { capacity: '1' });
  const insert = () => db.run(
    "INSERT INTO tickets (id, code, event_id, buyer_email, channel, price_cents) VALUES (?, ?, ?, 'x@example.com', 'web', 100)",
    crypto.randomUUID(), crypto.randomUUID(), eventId,
  );
  insert();
  assert.throws(insert, /capacity_exceeded/);
});
