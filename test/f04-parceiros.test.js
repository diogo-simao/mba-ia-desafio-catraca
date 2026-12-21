import assert from 'node:assert/strict';
import test from 'node:test';
import { settleDue } from '../src/features/gateway-simulado.js';
import { isPartnerKey, parsePurchaseBody } from '../src/features/parceiros.js';
import { ORG_A, PARTICIPANT, createEvent, eventForm, startApp } from './apoio.js';

const KEY = 'chave-de-teste';
const card = (end) => `400000000000${end}`;
const purchaseBody = (changes = {}) => JSON.stringify({ buyerEmail: 'ana@example.com', cardNumber: card('0001'), ...changes });

// Chamada pela API: devolve o status e o corpo já lido como JSON. `key: null` omite o cabeçalho.
async function call(client, method, path, { key = KEY, body } = {}) {
  const headers = { ...(key !== null && { 'X-Api-Key': key }), ...(body !== undefined && { 'Content-Type': 'application/json' }) };
  const response = await client.send(method, path, { headers, body });
  return { status: response.status, body: JSON.parse(response.text) };
}

const partner = (client) => ({
  events: (options) => call(client, 'GET', '/api/partner/events', options),
  buy: (eventId, body = purchaseBody(), options) => call(client, 'POST', `/api/partner/events/${eventId}/purchases`, { body, ...options }),
  ticket: (ticketId, options) => call(client, 'GET', `/api/partner/tickets/${ticketId}`, options),
});

async function scenario(t, changes, options) {
  const app = await startApp(t, { partnerApiKey: KEY });
  const organizer = await app.client().login(ORG_A);
  const participant = await app.client().login(PARTICIPANT);
  const eventId = await createEvent(organizer, changes, options);
  return { ...app, organizer, participant, eventId, api: partner(app.client()) };
}

const listed = async (api, eventId) => (await api.events()).body.find((event) => event.id === eventId);

test('F04-C1 e X-F04-F02: listagem só com eventos à venda e campos exatos', async (t) => {
  const { db, organizer, api, eventId } = await scenario(t, { name: 'Jazz no Porão', capacity: '2', price: '100,00' });
  const draft = await createEvent(organizer, {}, { publish: false });
  const cancelled = await createEvent(organizer);
  db.run("UPDATE events SET status = 'cancelled' WHERE id = ?", cancelled);

  const { status, body } = await api.events();
  assert.equal(status, 200);
  const ids = body.map((event) => event.id);
  assert.ok(ids.includes(eventId));
  assert.ok(!ids.includes(draft) && !ids.includes(cancelled));

  const event = body.find((item) => item.id === eventId);
  assert.deepEqual(Object.keys(event).sort(), ['availableSeats', 'id', 'name', 'priceCents', 'startsAt']);
  const day = eventForm().startsAt.slice(0, 10);
  assert.deepEqual(event, { id: eventId, name: 'Jazz no Porão', startsAt: `${day}T21:00:00-03:00`, priceCents: 10000, availableSeats: 2 });

  await organizer.post(`/organizador/eventos/${draft}/publicar`);
  assert.ok(await listed(api, draft));

  assert.equal((await organizer.post(`/organizador/eventos/${eventId}/editar`, eventForm({ name: 'Jazz no Porão', capacity: '7', price: '150,50' }))).status, 303);
  assert.deepEqual(await listed(api, eventId), { ...event, priceCents: 15050, availableSeats: 7 });
});

test('F04-C2: compra responde 202 com campos exatos, rápido e sem vínculo com conta', async (t) => {
  const { db, api, eventId } = await scenario(t);
  const start = Date.now();
  const { status, body } = await api.buy(eventId);
  assert.ok(Date.now() - start < 1000);
  assert.equal(status, 202);
  assert.deepEqual(Object.keys(body).sort(), ['code', 'status', 'ticketId']);
  assert.equal(body.status, 'pending');
  assert.match(body.code, /^[A-Z2-9]{8}$/);

  const row = db.get('SELECT code, event_id, user_id, buyer_email, channel FROM tickets WHERE id = ?', body.ticketId);
  assert.deepEqual({ ...row }, { code: body.code, event_id: eventId, user_id: null, buyer_email: 'ana@example.com', channel: 'partner' });
  assert.equal((await listed(api, eventId)).availableSeats, 4);
});

test('F04-C3: corpo inválido responde 422 antes de olhar o evento', async (t) => {
  const { db, organizer, api, eventId } = await scenario(t, { capacity: '1' });
  const invalid = [
    '{', '', '[]', 'null', '"texto"', '42',
    JSON.stringify([{ buyerEmail: 'ana@example.com', cardNumber: card('0001') }]),
    JSON.stringify({ cardNumber: card('0001') }),
    JSON.stringify({ buyerEmail: 'ana@example.com' }),
    purchaseBody({ buyerEmail: 'semarroba' }),
    purchaseBody({ buyerEmail: 42 }),
    purchaseBody({ cardNumber: '123' }),
    purchaseBody({ cardNumber: '4'.repeat(17) }),
    purchaseBody({ cardNumber: '400000000000000a' }),
    purchaseBody({ cardNumber: 4000000000000001 }),
    'x'.repeat(70 * 1024),
  ];
  const draft = await createEvent(organizer, {}, { publish: false });
  assert.equal((await api.buy(eventId)).status, 202); // agora esgotado
  for (const target of [eventId, 'evt_inexistente', draft]) {
    for (const body of invalid) {
      assert.deepEqual(await api.buy(target, body), { status: 422, body: { error: 'invalid_request' } }, `${target} ${body.slice(0, 40)}`);
    }
  }
  assert.equal(db.get('SELECT count(*) AS n FROM tickets').n, 1);
});

test('F04-C3: evento indisponível responde 404 e sem vaga responde 409', async (t) => {
  const { db, organizer, api, eventId } = await scenario(t, { capacity: '1' });
  const draft = await createEvent(organizer, {}, { publish: false });
  const cancelled = await createEvent(organizer);
  db.run("UPDATE events SET status = 'cancelled' WHERE id = ?", cancelled);
  for (const target of ['evt_inexistente', draft, cancelled]) {
    assert.deepEqual(await api.buy(target), { status: 404, body: { error: 'event_not_available' } }, target);
  }
  assert.equal((await api.buy(eventId)).status, 202);
  assert.deepEqual(await api.buy(eventId), { status: 409, body: { error: 'sold_out' } });
  assert.equal(db.get('SELECT count(*) AS n FROM tickets').n, 1);
});

test('F04-C3 e F04-C4: sem chave ou com chave errada, as três rotas respondem 401 antes de tudo', async (t) => {
  const { db, api, eventId } = await scenario(t);
  const requests = [
    (key) => api.events({ key }),
    (key) => api.buy(eventId, purchaseBody(), { key }),
    (key) => api.buy(eventId, '{', { key }),
    (key) => api.buy('evt_inexistente', purchaseBody(), { key }),
    (key) => api.ticket('tkt_inexistente', { key }),
  ];
  for (const key of [null, '', 'errada', `${KEY}x`, KEY.slice(0, -1), KEY.toUpperCase()]) {
    for (const request of requests) {
      assert.deepEqual(await request(key), { status: 401, body: { error: 'unauthorized' } }, String(key));
    }
  }
  assert.equal(db.get('SELECT count(*) AS n FROM tickets').n, 0);
});

test('F04-C4: caminho desconhecido sob o prefixo também exige a chave', async (t) => {
  const { client } = await scenario(t);
  assert.deepEqual(await call(client(), 'GET', '/api/partner/nada', { key: null }), { status: 401, body: { error: 'unauthorized' } });
  assert.equal((await call(client(), 'GET', '/api/partner/nada')).status, 404);
});

test('F04-C4: a chave é conferida inteira e sem chave configurada nada passa', () => {
  assert.equal(isPartnerKey(KEY, KEY), true);
  for (const wrong of [undefined, null, '', 'x', `${KEY}x`, ['chave']]) assert.equal(isPartnerKey(wrong, KEY), false);
  assert.equal(isPartnerKey('', ''), false);
  assert.equal(isPartnerKey('qualquer', undefined), false);
  assert.deepEqual(parsePurchaseBody(purchaseBody()), { buyerEmail: 'ana@example.com', cardNumber: card('0001') });
  assert.equal(parsePurchaseBody(null), null);
});

test('X-F04-F01: sessão de organizador não substitui a chave e a chave funciona sem sessão', async (t) => {
  const { organizer, api, eventId } = await scenario(t);
  const asOrganizer = partner(organizer);
  assert.equal((await asOrganizer.events({ key: null })).status, 401);
  assert.equal((await asOrganizer.buy(eventId, purchaseBody(), { key: null })).status, 401);
  assert.equal((await asOrganizer.ticket('tkt_inexistente', { key: null })).status, 401);
  const bought = await api.buy(eventId);
  assert.equal(bought.status, 202);
  assert.equal((await api.ticket(bought.body.ticketId)).status, 200);
  assert.equal((await api.events()).status, 200);
});

test('F04-C5: consulta traz campos exatos, checkedIn booleano, e inexistente responde 404', async (t) => {
  const { db, api, eventId } = await scenario(t);
  const { body: bought } = await api.buy(eventId);
  const { status, body } = await api.ticket(bought.ticketId);
  assert.equal(status, 200);
  assert.deepEqual(body, { ticketId: bought.ticketId, code: bought.code, eventId, status: 'pending', checkedIn: false });

  db.run("UPDATE tickets SET status = 'confirmed', checked_in_at = CURRENT_TIMESTAMP WHERE id = ?", bought.ticketId);
  assert.deepEqual((await api.ticket(bought.ticketId)).body, { ...body, status: 'confirmed', checkedIn: true });
  assert.deepEqual(await api.ticket('tkt_inexistente'), { status: 404, body: { error: 'ticket_not_found' } });
});

test('X-F04-F03: a compra da API recebe a resposta do gateway e a recusa devolve a vaga', async (t) => {
  const { db, api, eventId } = await scenario(t, { capacity: '2' });
  const approved = (await api.buy(eventId, purchaseBody({ cardNumber: card('0001') }))).body;
  const declined = (await api.buy(eventId, purchaseBody({ cardNumber: card('0002') }))).body;
  assert.equal((await listed(api, eventId)).availableSeats, 0);
  settleDue(db, Date.now() + 5_000);
  assert.equal((await api.ticket(approved.ticketId)).body.status, 'confirmed');
  assert.equal((await api.ticket(declined.ticketId)).body.status, 'declined');
  assert.equal((await listed(api, eventId)).availableSeats, 1);
});

test('X-F04-F03: vitrine e API disputam as mesmas vagas e o ingresso da vitrine é consultável', async (t) => {
  const { db, participant, client, api, eventId } = await scenario(t, { capacity: '2' });
  assert.equal((await participant.post(`/eventos/${eventId}/comprar`, { cardNumber: card('0001') })).status, 303);
  assert.equal((await api.buy(eventId)).status, 202);
  assert.equal((await listed(api, eventId)).availableSeats, 0);
  assert.deepEqual(await api.buy(eventId), { status: 409, body: { error: 'sold_out' } });
  const web = await participant.post(`/eventos/${eventId}/comprar`, { cardNumber: card('0001') });
  assert.equal(web.status, 409);
  assert.match(web.text, /Ingressos esgotados/);
  assert.match((await client().get('/')).text, /Ingressos esgotados/);

  const fromWeb = db.get("SELECT id, code FROM tickets WHERE channel = 'web'");
  settleDue(db, Date.now() + 5_000);
  assert.deepEqual((await api.ticket(fromWeb.id)).body, { ticketId: fromWeb.id, code: fromWeb.code, eventId, status: 'confirmed', checkedIn: false });
});

test('F04-C6: rajada de 30 compras simultâneas pela API, em 5 eventos novos', async (t) => {
  const { db, organizer, api } = await scenario(t);
  for (let round = 0; round < 5; round += 1) {
    const eventId = await createEvent(organizer, { capacity: '5' });
    const responses = await Promise.all(Array.from({ length: 30 }, () => api.buy(eventId)));
    assert.equal(responses.filter((r) => r.status === 202).length, 5);
    assert.equal(responses.filter((r) => r.status === 409 && r.body.error === 'sold_out').length, 25);
    assert.equal((await listed(api, eventId)).availableSeats, 0);
    assert.equal(db.get('SELECT count(*) AS n FROM tickets WHERE event_id = ?', eventId).n, 5);
  }
});

test('F04-C6 e X-F04-F03: rajada com canais misturados não passa da lotação', async (t) => {
  const { db, organizer, participant, api } = await scenario(t);
  for (let round = 0; round < 5; round += 1) {
    const eventId = await createEvent(organizer, { capacity: '5' });
    const attempts = Array.from({ length: 30 }, (_, i) => (i % 2
      ? api.buy(eventId).then((r) => r.status === 202)
      : participant.post(`/eventos/${eventId}/comprar`, { cardNumber: card('0001') }).then((r) => r.status === 303)));
    const sold = (await Promise.all(attempts)).filter(Boolean).length;
    assert.equal(sold, 5);
    assert.equal(db.get("SELECT count(*) AS n FROM tickets WHERE event_id = ? AND status = 'pending'", eventId).n, 5);
    assert.equal((await listed(api, eventId)).availableSeats, 0);
  }
});
