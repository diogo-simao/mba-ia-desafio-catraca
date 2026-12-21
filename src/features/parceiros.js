// API de parceiros: traduz HTTP e JSON para as operações de F02 e F03. O contrato
// é fixo, então cada resposta monta os campos um a um, sem nada a mais.
import { createHash, timingSafeEqual } from 'node:crypto';
import { toApiDate } from '../core/format.js';
import { json } from '../core/http.js';
import { isEmail } from '../core/validate.js';
import { PurchaseError, isCardNumber, purchase } from './compras.js';
import { listSellableEvents } from './eventos.js';

const PREFIX = '/api/partner';

const error = (status, code) => json(status, { error: code });

const digest = (text) => createHash('sha256').update(text, 'utf8').digest();

// D2: comparar os resumos tem tempo fixo e não revela o tamanho da chave.
export function isPartnerKey(received, expected) {
  if (typeof received !== 'string' || !expected) return false;
  return timingSafeEqual(digest(received), digest(expected));
}

// D4: o corpo inteiro é validado antes de qualquer busca. Devolve null se inválido.
export function parsePurchaseBody(rawBody) {
  if (!rawBody) return null;
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { buyerEmail, cardNumber } = body;
  if (!isEmail(buyerEmail) || !isCardNumber(cardNumber)) return null;
  return { buyerEmail, cardNumber };
}

const PURCHASE_ERRORS = {
  invalid_card: [422, 'invalid_request'],
  event_not_available: [404, 'event_not_available'],
  sold_out: [409, 'sold_out'],
};

function listEvents(ctx) {
  return json(200, listSellableEvents(ctx.db).map((event) => ({
    id: event.id,
    name: event.name,
    startsAt: toApiDate(event.starts_at),
    priceCents: event.price_cents,
    availableSeats: event.available,
  })));
}

function buy(ctx) {
  const body = parsePurchaseBody(ctx.rawBody);
  if (!body) return error(422, 'invalid_request');
  try {
    // D6: o parceiro não tem conta; o ingresso fica sem usuário e com canal próprio.
    const ticket = purchase(ctx.db, { eventId: ctx.params.id, ...body, userId: null, channel: 'partner' });
    return json(202, { ticketId: ticket.id, code: ticket.code, status: ticket.status });
  } catch (failure) {
    if (!(failure instanceof PurchaseError)) throw failure;
    return error(...PURCHASE_ERRORS[failure.code]);
  }
}

function showTicket(ctx) {
  const ticket = ctx.db.get('SELECT id, code, event_id, status, checked_in_at FROM tickets WHERE id = ?', ctx.params.id);
  if (!ticket) return error(404, 'ticket_not_found');
  return json(200, {
    ticketId: ticket.id,
    code: ticket.code,
    eventId: ticket.event_id,
    status: ticket.status,
    checkedIn: ticket.checked_in_at !== null,
  });
}

export default {
  id: 'parceiros',
  register(app) {
    // D3: a configuração do app vence a variável de ambiente, para os testes.
    const key = app.config.partnerApiKey ?? process.env.PARTNER_API_KEY;
    // D2 e D5: a chave é a única credencial, conferida antes de qualquer rota do prefixo.
    app.guard(PREFIX, (ctx) => (isPartnerKey(ctx.req.headers['x-api-key'], key) ? null : error(401, 'unauthorized')));
    app.get(`${PREFIX}/events`, listEvents);
    app.post(`${PREFIX}/events/:id/purchases`, buy);
    app.get(`${PREFIX}/tickets/:id`, showTicket);
  },
};
