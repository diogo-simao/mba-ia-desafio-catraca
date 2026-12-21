import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import test from 'node:test';
import { cancelEvent } from '../src/features/cancelamento.js';
import { eventWithSeats } from '../src/features/eventos.js';
import { settleDue } from '../src/features/gateway-simulado.js';
import { ORG_A, ORG_B, PARTICIPANT, createEvent, eventForm, insertTicket, startApp } from './apoio.js';

const card = (end) => `400000000000${end}`;
const buy = (browser, eventId, cardNumber = card('0001')) => browser.post(`/eventos/${eventId}/comprar`, { cardNumber });
const cancel = (browser, eventId, form = { confirm: 'sim' }) => browser.post(`/organizador/eventos/${eventId}/cancelar`, form);
const statuses = (db, eventId) => db.all('SELECT status FROM tickets WHERE event_id = ? ORDER BY rowid', eventId).map((r) => r.status);
const eventStatus = (db, eventId) => db.get('SELECT status FROM events WHERE id = ?', eventId).status;
const live = (db, eventId) =>
  db.get("SELECT count(*) AS n FROM tickets WHERE event_id = ? AND status IN ('pending', 'confirmed')", eventId).n;

async function scenario(t, changes, options) {
  const app = await startApp(t);
  const organizer = await app.client().login(ORG_A);
  const participant = await app.client().login(PARTICIPANT);
  const eventId = await createEvent(organizer, changes, options);
  return { ...app, organizer, participant, eventId };
}

// Um confirmado (0001), um recusado (0002) e um pendente lento (0003), comprados pela vitrine.
async function threeTickets(db, participant, eventId) {
  for (const end of ['0001', '0002', '0003']) assert.equal((await buy(participant, eventId, card(end))).status, 303);
  settleDue(db, Date.now() + 5_000);
  assert.deepEqual(statuses(db, eventId), ['confirmed', 'declined', 'pending']);
}

test('F05-C1 e X-F05-F03: confirmado vira estornado, pendente vira cancelado, recusado fica, e a resposta tardia não muda nada', async (t) => {
  const { db, organizer, participant, eventId } = await scenario(t, { name: 'Forró da Lua' });
  await threeTickets(db, participant, eventId);

  const response = await cancel(organizer, eventId);
  assert.equal(response.status, 303);
  assert.equal(response.location, `/organizador/eventos/${eventId}`);
  assert.equal(eventStatus(db, eventId), 'cancelled');
  assert.deepEqual(statuses(db, eventId), ['refunded', 'declined', 'cancelled']);

  // "Meus ingressos" lista do mais novo para o mais antigo.
  const page = () => participant.get('/meus-ingressos').then((r) => r.text);
  const labels = (text) => [...text.matchAll(/<td>(Pendente|Confirmado|Recusado|Cancelado|Estornado)<\/td>/g)].map((m) => m[1]);
  assert.deepEqual(labels(await page()), ['Cancelado', 'Recusado', 'Estornado']);

  // A cobrança do 0003 responde "confirmado" entre 30 e 40 s; o ingresso continua cancelado.
  settleDue(db, Date.now() + 41_000);
  assert.equal(db.get('SELECT count(*) AS n FROM gateway_charges WHERE responded_at IS NULL').n, 0);
  assert.deepEqual(statuses(db, eventId), ['refunded', 'declined', 'cancelled']);
  assert.deepEqual(labels(await page()), ['Cancelado', 'Recusado', 'Estornado']);
});

test('sem a marcação de confirmação, nada é cancelado e a tela explica o motivo', async (t) => {
  const { db, client, organizer, participant, eventId } = await scenario(t);
  await buy(participant, eventId);
  const manage = (await organizer.get(`/organizador/eventos/${eventId}`)).text;
  assert.match(manage, /name="confirm" value="sim"/);
  assert.match(manage, /\/cancelar"/);

  for (const form of [{}, { confirm: '' }, { confirm: 'nao' }]) {
    const response = await cancel(organizer, eventId, form);
    assert.equal(response.status, 422);
    assert.match(response.text, /não foi cancelado: marque a confirmação/);
  }
  assert.equal(eventStatus(db, eventId), 'published');
  assert.deepEqual(statuses(db, eventId), ['pending']);
  assert.ok((await client().get('/')).text.includes(`/eventos/${eventId}`));
});

test('F05-C2 e X-F05-F02: cancelado some da vitrine, não vende, não edita, não publica e não cancela de novo', async (t) => {
  const { db, client, organizer, participant, eventId } = await scenario(t, { name: 'Samba de Roda' });
  await threeTickets(db, participant, eventId);
  await cancel(organizer, eventId);
  const before = { event: db.get('SELECT * FROM events WHERE id = ?', eventId), tickets: statuses(db, eventId) };

  assert.ok(!(await client().get('/')).text.includes('Samba de Roda'));
  assert.equal((await client().get(`/eventos/${eventId}`)).status, 404);
  assert.equal((await buy(participant, eventId)).status, 404);

  assert.equal((await organizer.post(`/organizador/eventos/${eventId}/editar`, eventForm({ name: 'Outro' }))).status, 409);
  assert.equal((await organizer.post(`/organizador/eventos/${eventId}/publicar`)).status, 409);
  const again = await cancel(organizer, eventId);
  assert.equal(again.status, 409);
  assert.match(again.text, /Só evento publicado pode ser cancelado/);
  assert.throws(() => cancelEvent(db, eventId, before.event.organizer_id), (error) => error.status === 409);

  assert.deepEqual(db.get('SELECT * FROM events WHERE id = ?', eventId), before.event);
  assert.deepEqual(statuses(db, eventId), before.tickets);
  assert.equal(statuses(db, eventId).length, 3);

  const manage = (await organizer.get(`/organizador/eventos/${eventId}`)).text;
  assert.match(manage, /Situação: Cancelado/);
  assert.doesNotMatch(manage, /\/editar"/);
  assert.doesNotMatch(manage, /\/publicar"/);
  assert.doesNotMatch(manage, /\/cancelar"/);
});

test('F05-C3: rascunho não é cancelado, continua rascunho e ainda pode ser publicado', async (t) => {
  const { db, organizer, eventId } = await scenario(t, {}, { publish: false });
  assert.doesNotMatch((await organizer.get(`/organizador/eventos/${eventId}`)).text, /\/cancelar"/);
  assert.equal((await cancel(organizer, eventId)).status, 409);
  assert.equal((await cancel(organizer, eventId, {})).status, 409);
  assert.equal(eventStatus(db, eventId), 'draft');
  assert.equal((await organizer.post(`/organizador/eventos/${eventId}/publicar`)).status, 303);
  assert.equal(eventStatus(db, eventId), 'published');
});

test('F05-C4: evento cancelado tem zero vagas, mesmo com lotação maior que as vendas', async (t) => {
  const { db, organizer, participant, eventId } = await scenario(t, { capacity: '10' });
  await buy(participant, eventId);
  insertTicket(db, eventId, 'declined');
  assert.equal(eventWithSeats(db, eventId).available, 9);
  await cancel(organizer, eventId);
  assert.equal(eventWithSeats(db, eventId).available, 0);
  const manage = (await organizer.get(`/organizador/eventos/${eventId}`)).text;
  assert.match(manage, /Lotação: 10/);
  assert.match(manage, /Vagas disponíveis: 0/);
  assert.match((await organizer.get('/organizador')).text, /<td>Cancelado<\/td>\s*<td>0<\/td>/);
});

test('X-F05-F01: B recebe 404, participante 403 e visitante vai para /entrar, e o evento continua à venda', async (t) => {
  const { db, client, participant, eventId } = await scenario(t, { name: 'Choro no Quintal' });
  await buy(participant, eventId);
  const orgB = await client().login(ORG_B);

  const fromB = await cancel(orgB, eventId);
  assert.equal(fromB.status, 404);
  assert.ok(!fromB.text.includes('Choro no Quintal'));
  assert.equal((await cancel(orgB, eventId, {})).status, 404);
  assert.equal((await cancel(orgB, 'evt_inexistente')).status, 404);
  assert.equal((await cancel(participant, eventId)).status, 403);
  assert.equal((await cancel(client(), eventId)).location, '/entrar');

  const organizerB = db.get('SELECT id FROM users WHERE email = ?', ORG_B.email).id;
  assert.throws(() => cancelEvent(db, eventId, organizerB), (error) => error.status === 404);

  assert.equal(eventStatus(db, eventId), 'published');
  assert.deepEqual(statuses(db, eventId), ['pending']);
  assert.ok((await client().get('/')).text.includes('Choro no Quintal'));
});

const assertNothingLive = (db, eventId, when) => {
  assert.equal(eventStatus(db, eventId), 'cancelled', when);
  assert.equal(live(db, eventId), 0, `${when}: ${JSON.stringify(statuses(db, eventId))}`);
};

test('X-F05-F03: 30 compras pela vitrine ao mesmo tempo que o cancelamento, em 5 rodadas', async (t) => {
  const { db, organizer, participant } = await scenario(t);
  for (let round = 0; round < 5; round += 1) {
    const eventId = await createEvent(organizer, { capacity: '30' });
    const purchases = Array.from({ length: 30 }, (_, i) => buy(participant, eventId, card(['0001', '0003'][i % 2])));
    const [cancelled] = await Promise.all([cancel(organizer, eventId), ...purchases]);
    assert.equal(cancelled.status, 303);
    assertNothingLive(db, eventId, `rodada ${round}, logo depois`);
    settleDue(db, Date.now() + 41_000);
    assertNothingLive(db, eventId, `rodada ${round}, depois do gateway`);
  }
});

// Compradores em outros processos, no mesmo arquivo de banco: a disputa com o cancelamento é real.
test('X-F05-F03: 6 processos comprando enquanto o evento é cancelado, em 10 rodadas', { timeout: 120_000 }, async (t) => {
  const { db, dbPath, organizer } = await scenario(t);
  const children = Array.from({ length: 6 }, () => fork(new URL('./comprador.js', import.meta.url), [dbPath, 'real']));
  t.after(() => children.forEach((child) => child.kill()));
  await Promise.all(children.map((child) => once(child, 'message')));

  let sold = 0;
  for (let round = 0; round < 10; round += 1) {
    const eventId = await createEvent(organizer, { capacity: '30' });
    const answers = children.map((child) => once(child, 'message'));
    for (const child of children) child.send({ eventId, attempts: 5 });
    const [cancelled] = await Promise.all([cancel(organizer, eventId), ...answers]);
    assert.equal(cancelled.status, 303);
    sold += statuses(db, eventId).length;
    assertNothingLive(db, eventId, `rodada ${round}, logo depois`);
    settleDue(db, Date.now() + 41_000);
    assertNothingLive(db, eventId, `rodada ${round}, depois do gateway`);
  }
  // Sem nenhuma venda, o teste não provaria a disputa.
  assert.ok(sold > 0, 'nenhuma compra aconteceu antes do cancelamento');
});
