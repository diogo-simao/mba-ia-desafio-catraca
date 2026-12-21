import assert from 'node:assert/strict';
import test from 'node:test';
import { settleDue } from '../src/features/gateway-simulado.js';
import { CHECKIN, checkIn, dashboard } from '../src/features/portaria.js';
import { ORG_A, ORG_B, PARTICIPANT, createEvent, eventForm, insertTicket, startApp } from './apoio.js';

const KEY = 'chave-de-teste';
const card = (end) => `400000000000${end}`;
const manage = (eventId) => `/organizador/eventos/${eventId}`;
const buy = (browser, eventId, cardNumber = card('0001')) => browser.post(`/eventos/${eventId}/comprar`, { cardNumber });
const later = (db, seconds) => settleDue(db, Date.now() + seconds * 1000);

const PANEL = ['Confirmados', 'Pendentes', 'Check-ins', 'Vagas disponíveis', 'Receita', 'Estornados'];

// Os seis números como aparecem na página de gestão.
async function panel(organizer, eventId) {
  const { text } = await organizer.get(manage(eventId));
  return Object.fromEntries(PANEL.map((label) => [label, new RegExp(`<th>${label}</th><td>([^<]*)</td>`).exec(text)?.[1]]));
}

// Faz o check-in pela tela e devolve a mensagem que a gestão mostra em seguida.
async function checkInScreen(organizer, eventId, code) {
  const response = await organizer.post(`${manage(eventId)}/checkin`, { code });
  assert.equal(response.status, 303);
  const { text } = await organizer.get(manage(eventId));
  return /role="status">([^<]*)</.exec(text)?.[1];
}

const api = (client) => {
  const call = async (method, path, body) => {
    const headers = { 'X-Api-Key': KEY, ...(body && { 'Content-Type': 'application/json' }) };
    const response = await client.send(method, path, { headers, body: body && JSON.stringify(body) });
    return { status: response.status, body: JSON.parse(response.text) };
  };
  return {
    events: () => call('GET', '/api/partner/events'),
    buy: (eventId, end, email = 'parceiro@example.com') =>
      call('POST', `/api/partner/events/${eventId}/purchases`, { buyerEmail: email, cardNumber: card(end) }),
    ticket: (ticketId) => call('GET', `/api/partner/tickets/${ticketId}`),
  };
};

async function scenario(t, changes) {
  const app = await startApp(t, { partnerApiKey: KEY });
  const organizer = await app.client().login(ORG_A);
  const eventId = await createEvent(organizer, changes);
  return { ...app, organizer, eventId, partner: api(app.client()) };
}

test('F06-C1 e F06-C2: cada situação tem a mensagem do brief, na ordem do brief', async (t) => {
  const { db, organizer, eventId } = await scenario(t, { capacity: '10' });
  const other = await createEvent(organizer);
  const confirmed = insertTicket(db, eventId, 'confirmed');
  const pending = insertTicket(db, eventId, 'pending');
  const declined = insertTicket(db, eventId, 'declined');
  const elsewhere = insertTicket(db, other, 'confirmed');

  assert.equal(await checkInScreen(organizer, eventId, 'NAOEXISTE'), CHECKIN.invalid);
  assert.equal(await checkInScreen(organizer, eventId, elsewhere.code), CHECKIN.invalid);
  assert.equal(await checkInScreen(organizer, eventId, pending.code), CHECKIN.notConfirmed);
  assert.equal(await checkInScreen(organizer, eventId, declined.code), CHECKIN.notConfirmed);
  assert.equal(await checkInScreen(organizer, eventId, ` ${confirmed.code.toLowerCase()} `), CHECKIN.allowed);
  assert.equal(await checkInScreen(organizer, eventId, confirmed.code), CHECKIN.used);
  // A mensagem aparece uma vez só: recarregar não repete nem mostra de novo.
  assert.doesNotMatch((await organizer.get(manage(eventId))).text, /role="status"/);

  assert.equal((await organizer.post(`${manage(eventId)}/cancelar`, { confirm: 'sim' })).status, 303);
  for (const code of [confirmed.code, pending.code, declined.code]) assert.equal(checkIn(db, eventId, code), CHECKIN.cancelled);
  assert.equal(checkIn(db, eventId, elsewhere.code), CHECKIN.invalid);
  assert.equal(await checkInScreen(organizer, eventId, confirmed.code), CHECKIN.cancelled);
});

test('F06-C3: check-ins simultâneos do mesmo código liberam uma entrada só', async (t) => {
  const { db, client, eventId } = await scenario(t);
  for (let round = 0; round < 5; round += 1) {
    const { code } = insertTicket(db, eventId, 'confirmed');
    const organizers = await Promise.all(Array.from({ length: 10 }, () => client().login(ORG_A)));
    const messages = await Promise.all(organizers.map((organizer) => checkInScreen(organizer, eventId, code)));
    assert.equal(messages.filter((m) => m === CHECKIN.allowed).length, 1, JSON.stringify(messages));
    assert.equal(messages.filter((m) => m === CHECKIN.used).length, 9);
  }
  assert.equal(dashboard(db, eventId).checkedIn, 5);
});

test('F06-C4, F06-C5 e X-F06-F02: painel calculado dos ingressos, com a lotação de F02', async (t) => {
  const { db, organizer, eventId } = await scenario(t, { capacity: '10', price: '100' });
  assert.deepEqual(await panel(organizer, eventId), {
    Confirmados: '0', Pendentes: '0', 'Check-ins': '0', 'Vagas disponíveis': '10', Receita: 'R$ 0,00', Estornados: '0',
  });

  const used = insertTicket(db, eventId, 'confirmed', { price_cents: 10000 });
  insertTicket(db, eventId, 'confirmed', { price_cents: 15050 });
  insertTicket(db, eventId, 'pending');
  insertTicket(db, eventId, 'declined');
  insertTicket(db, eventId, 'cancelled');
  checkIn(db, eventId, used.code);
  assert.deepEqual(await panel(organizer, eventId), {
    Confirmados: '2', Pendentes: '1', 'Check-ins': '1', 'Vagas disponíveis': '7', Receita: 'R$ 250,50', Estornados: '0',
  });

  await organizer.post(`${manage(eventId)}/editar`, eventForm({ capacity: '14', price: '100' }));
  assert.equal((await panel(organizer, eventId))['Vagas disponíveis'], '11');
});

test('X-F06-F01: B, participante e visitante não veem o painel nem fazem check-in', async (t) => {
  const { db, client, eventId } = await scenario(t);
  const { code, id } = insertTicket(db, eventId, 'confirmed');
  const orgB = await client().login(ORG_B);
  const participant = await client().login(PARTICIPANT);
  for (const [browser, status] of [[orgB, 404], [participant, 403], [client(), 303]]) {
    for (const response of [await browser.get(manage(eventId)), await browser.post(`${manage(eventId)}/checkin`, { code })]) {
      assert.equal(response.status, status);
      assert.doesNotMatch(response.text, /Confirmados|Entrada liberada|Show/);
    }
  }
  assert.equal(db.get('SELECT checked_in_at FROM tickets WHERE id = ?', id).checked_in_at, null);
});

test('X-F06-F04 e X-F06-F05: ingresso da API entra, e o cancelamento zera o painel', async (t) => {
  const { db, organizer, eventId, partner } = await scenario(t, { capacity: '5', price: '100' });
  const viaApi = (await partner.buy(eventId, '0001')).body;
  const second = (await partner.buy(eventId, '0001')).body;
  const slow = (await partner.buy(eventId, '0003')).body;
  later(db, 5);

  assert.equal(await checkInScreen(organizer, eventId, viaApi.code), CHECKIN.allowed);
  assert.deepEqual((await partner.ticket(viaApi.ticketId)).body, {
    ticketId: viaApi.ticketId, code: viaApi.code, eventId, status: 'confirmed', checkedIn: true,
  });
  assert.deepEqual(await panel(organizer, eventId), {
    Confirmados: '2', Pendentes: '1', 'Check-ins': '1', 'Vagas disponíveis': '2', Receita: 'R$ 200,00', Estornados: '0',
  });

  await organizer.post(`${manage(eventId)}/cancelar`, { confirm: 'sim' });
  later(db, 41);
  const zeroed = {
    Confirmados: '0', Pendentes: '0', 'Check-ins': '0', 'Vagas disponíveis': '0', Receita: 'R$ 0,00', Estornados: '2',
  };
  assert.deepEqual(await panel(organizer, eventId), zeroed);
  assert.equal((await partner.ticket(slow.ticketId)).body.status, 'cancelled');
  assert.equal((await partner.ticket(second.ticketId)).body.status, 'refunded');
  assert.equal((await partner.ticket(viaApi.ticketId)).body.checkedIn, true);
  assert.equal(await checkInScreen(organizer, eventId, second.code), CHECKIN.cancelled);
});

// Passos 2 a 14 do Fluxo do avaliador, com o tempo do gateway adiantado.
test('fluxo inteiro: vitrine, API, edição, painel, check-in, outro organizador e cancelamento', async (t) => {
  const { db, client, organizer: orgA, partner } = await scenario(t, { name: 'Descarte', capacity: '1' });
  const E1 = await createEvent(orgA, { name: 'Jazz no Porão', capacity: '2', price: '100,00' });
  const listedE1 = async () => (await partner.events()).body.find((event) => event.id === E1);

  // Passos 2 a 4: rascunho fora da API até publicar.
  const draft = await createEvent(orgA, { name: 'Rascunho' }, { publish: false });
  assert.ok(!(await partner.events()).body.some((event) => event.id === draft));
  const first = await listedE1();
  assert.deepEqual([first.priceCents, first.availableSeats], [10000, 2]);

  // Passo 5: conta nova compra na vitrine.
  const ana = client();
  await ana.post('/cadastro', { name: 'Ana', email: 'ana@example.com', password: 'senha-da-ana' });
  assert.equal((await buy(ana, E1)).status, 303);
  later(db, 5);
  const C1 = db.get("SELECT code FROM tickets WHERE event_id = ? AND channel = 'web'", E1).code;
  assert.match((await ana.get('/meus-ingressos')).text, new RegExp(`Confirmado[\\s\\S]*${C1}`));

  // Passos 6 a 8: compra lenta ocupa a última vaga; recusa libera.
  const T2 = (await partner.buy(E1, '0004')).body;
  assert.deepEqual(await partner.buy(E1, '0001'), { status: 409, body: { error: 'sold_out' } });
  assert.match((await ana.get(`/eventos/${E1}`)).text, /Ingressos esgotados/);
  later(db, 41);
  assert.equal((await partner.ticket(T2.ticketId)).body.status, 'declined');
  const T3 = (await partner.buy(E1, '0001')).body;
  later(db, 5);
  assert.equal((await partner.ticket(T3.ticketId)).body.status, 'confirmed');

  // Passo 9: lotação não cai abaixo das vendas; preço novo só nas compras seguintes.
  const edit = (changes) => orgA.post(`${manage(E1)}/editar`, eventForm({ name: 'Jazz no Porão', ...changes }));
  assert.equal((await edit({ capacity: '1', price: '100,00' })).status, 422);
  assert.equal((await edit({ capacity: '3', price: '150,00' })).status, 303);
  await partner.buy(E1, '0001');
  later(db, 5);
  assert.deepEqual(await panel(orgA, E1), {
    Confirmados: '3', Pendentes: '0', 'Check-ins': '0', 'Vagas disponíveis': '0', Receita: 'R$ 350,00', Estornados: '0',
  });

  // Passo 10: check-in.
  assert.equal(await checkInScreen(orgA, E1, C1), CHECKIN.allowed);
  assert.equal(await checkInScreen(orgA, E1, C1), CHECKIN.used);
  assert.equal((await panel(orgA, E1))['Check-ins'], '1');

  // Passo 11: B não vê E1, e o código do evento de B é inválido em E1.
  const orgB = await client().login(ORG_B);
  assert.doesNotMatch((await orgB.get('/organizador')).text, /Jazz no Porão/);
  const hidden = await orgB.get(manage(E1));
  assert.equal(hidden.status, 404);
  assert.doesNotMatch(hidden.text, /Jazz no Porão|350|Confirmados/);
  const E2 = await createEvent(orgB, { name: 'Do B', capacity: '1', price: '20,00' });
  const C3 = (await partner.buy(E2, '0001')).body.code;
  assert.equal(await checkInScreen(orgA, E1, C3), CHECKIN.invalid);

  // Passos 12 a 14: cancelamento com compra lenta em andamento.
  const E3 = await createEvent(orgA, { name: 'Cancelado', capacity: '5', price: '50,00' });
  const T5 = (await partner.buy(E3, '0003')).body;
  const T6 = (await partner.buy(E3, '0001')).body;
  later(db, 5);
  assert.equal((await partner.ticket(T6.ticketId)).body.status, 'confirmed');
  assert.equal((await orgA.post(`${manage(E3)}/cancelar`, { confirm: 'sim' })).status, 303);
  assert.ok(!(await partner.events()).body.some((event) => event.id === E3));
  assert.deepEqual(await partner.buy(E3, '0001'), { status: 404, body: { error: 'event_not_available' } });
  later(db, 45);
  assert.equal((await partner.ticket(T5.ticketId)).body.status, 'cancelled');
  assert.equal((await partner.ticket(T6.ticketId)).body.status, 'refunded');
  assert.equal(await checkInScreen(orgA, E3, T6.code), CHECKIN.cancelled);
  assert.deepEqual(await panel(orgA, E3), {
    Confirmados: '0', Pendentes: '0', 'Check-ins': '0', 'Vagas disponíveis': '0', Receita: 'R$ 0,00', Estornados: '1',
  });
});
