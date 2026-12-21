import { newId, randomText } from '../core/ids.js';
import { eventWithSeats } from './eventos.js';
import { submitCharge } from './gateway-simulado.js';

// Sem I, O, 0 e 1, que se confundem na leitura em voz alta.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class PurchaseError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

export const isCardNumber = (value) => typeof value === 'string' && /^\d{16}$/.test(value);

// R07: a única porta de entrada de ingressos. Contar as vagas e gravar o ingresso
// acontecem na mesma transação de escrita, então duas compras nunca contam juntas.
export function purchase(db, { eventId, cardNumber, buyerEmail, userId = null, channel }) {
  if (!isCardNumber(cardNumber)) throw new PurchaseError('invalid_card');

  return db.tx(() => {
    const event = eventWithSeats(db, eventId);
    if (event?.status !== 'published') throw new PurchaseError('event_not_available');
    if (event.available < 1) throw new PurchaseError('sold_out');

    const ticket = insertTicket(db, { event, buyerEmail, userId, channel });
    submitCharge(db, { ticketId: ticket.id, cardNumber });
    return ticket;
  });
}

function insertTicket(db, { event, buyerEmail, userId, channel }) {
  const id = newId('tkt');
  for (;;) {
    const code = randomText(CODE_ALPHABET, 8);
    const { changes } = db.run(
      `INSERT INTO tickets (id, code, event_id, user_id, buyer_email, channel, price_cents)
       VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (code) DO NOTHING`,
      id, code, event.id, userId, buyerEmail, channel, event.price_cents,
    );
    if (changes === 1) return { id, code, status: 'pending' };
  }
}

export const listUserTickets = (db, userId) =>
  db.all(
    `SELECT t.code, t.status, t.price_cents, e.name AS event_name, e.starts_at, e.venue
     FROM tickets t JOIN events e ON e.id = t.event_id
     WHERE t.user_id = ? ORDER BY t.rowid DESC`,
    userId,
  );

export const migrations = [`
  CREATE TRIGGER tickets_within_capacity BEFORE INSERT ON tickets
  WHEN NEW.status IN ('pending', 'confirmed') AND
    (SELECT count(*) FROM tickets WHERE event_id = NEW.event_id AND status IN ('pending', 'confirmed'))
      >= (SELECT capacity FROM events WHERE id = NEW.event_id)
  BEGIN SELECT RAISE(ABORT, 'capacity_exceeded'); END;
`];
