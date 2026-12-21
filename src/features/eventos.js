import { HttpError } from '../core/http.js';
import { parseInputDate, parseMoney } from '../core/format.js';
import { newId } from '../core/ids.js';

const MAX_CAPACITY = 1_000_000;
const MAX_PRICE_CENTS = 100_000_000;

// R05: a única definição de vaga ocupada do produto.
const OCCUPIED = `(SELECT count(*) FROM tickets t WHERE t.event_id = e.id AND t.status IN ('pending', 'confirmed'))`;
const SELECT_EVENT = `SELECT e.*, ${OCCUPIED} AS occupied FROM events e`;

const withAvailable = (event) =>
  event && { ...event, available: event.status === 'cancelled' ? 0 : event.capacity - event.occupied };

export const eventWithSeats = (db, id) => withAvailable(db.get(`${SELECT_EVENT} WHERE e.id = ?`, id));

export const listSellableEvents = (db) =>
  db.all(`${SELECT_EVENT} WHERE e.status = 'published' ORDER BY e.starts_at, e.id`).map(withAvailable);

export const listOwnEvents = (db, organizerId) =>
  db.all(`${SELECT_EVENT} WHERE e.organizer_id = ? ORDER BY e.starts_at, e.id`, organizerId).map(withAvailable);

// R13: evento de outro organizador responde igual a evento inexistente.
export function ownedEvent(db, id, organizerId) {
  const event = eventWithSeats(db, id);
  if (event?.organizer_id !== organizerId) throw new HttpError(404, 'Evento não encontrado');
  return event;
}

export class InvalidEvent extends Error {}

function parseEvent(form) {
  const name = (form.name ?? '').trim();
  const venue = (form.venue ?? '').trim();
  const startsAt = parseInputDate(form.startsAt);
  const capacity = /^\d+$/.test((form.capacity ?? '').trim()) ? Number(form.capacity) : 0;
  const priceCents = parseMoney(form.price);

  if (!name || name.length > 200) throw new InvalidEvent('Informe o nome do evento, com até 200 caracteres.');
  if (!venue || venue.length > 200) throw new InvalidEvent('Informe o local, com até 200 caracteres.');
  if (!startsAt) throw new InvalidEvent('Informe uma data e hora de início válidas.');
  if (Date.parse(startsAt) <= Date.now()) throw new InvalidEvent('A data de início precisa estar no futuro.');
  if (capacity < 1 || capacity > MAX_CAPACITY) throw new InvalidEvent('A lotação precisa ser um número inteiro, de 1 a 1.000.000.');
  if (!priceCents || priceCents > MAX_PRICE_CENTS) throw new InvalidEvent('O preço precisa ser maior que zero, de até R$ 1.000.000,00.');
  return { name, venue, startsAt, capacity, priceCents };
}

export function createEvent(db, organizerId, form) {
  const event = parseEvent(form);
  const id = newId('evt');
  db.run(
    'INSERT INTO events (id, organizer_id, name, venue, starts_at, capacity, price_cents) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, organizerId, event.name, event.venue, event.startsAt, event.capacity, event.priceCents,
  );
  return id;
}

function assertNotCancelled(event) {
  if (event.status === 'cancelled') throw new HttpError(409, 'Evento cancelado não pode ser alterado');
}

export function updateEvent(db, id, organizerId, form) {
  db.tx(() => {
    const current = ownedEvent(db, id, organizerId);
    assertNotCancelled(current);
    const event = parseEvent(form);
    if (event.capacity < current.occupied) {
      throw new InvalidEvent(`A lotação não pode ficar menor que as vagas ocupadas (${current.occupied}).`);
    }
    db.run(
      'UPDATE events SET name = ?, venue = ?, starts_at = ?, capacity = ?, price_cents = ? WHERE id = ?',
      event.name, event.venue, event.startsAt, event.capacity, event.priceCents, id,
    );
  });
}

export function publishEvent(db, id, organizerId) {
  db.tx(() => {
    const event = ownedEvent(db, id, organizerId);
    assertNotCancelled(event);
    if (event.status === 'draft' && Date.parse(event.starts_at) <= Date.now()) {
      throw new InvalidEvent('A data de início já passou. Edite a data antes de publicar.');
    }
    db.run("UPDATE events SET status = 'published' WHERE id = ?", id);
  });
}

export const migrations = [`
  CREATE TABLE events (
    id TEXT PRIMARY KEY,
    organizer_id TEXT NOT NULL REFERENCES users (id),
    name TEXT NOT NULL,
    venue TEXT NOT NULL,
    starts_at TEXT NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity >= 1),
    price_cents INTEGER NOT NULL CHECK (price_cents > 0),
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX events_organizer ON events (organizer_id);

  CREATE TABLE tickets (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    event_id TEXT NOT NULL REFERENCES events (id),
    user_id TEXT REFERENCES users (id),
    buyer_email TEXT NOT NULL,
    channel TEXT NOT NULL CHECK (channel IN ('web', 'partner')),
    status TEXT NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
    price_cents INTEGER NOT NULL CHECK (price_cents > 0),
    checked_in_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX tickets_event_status ON tickets (event_id, status);
  CREATE INDEX tickets_user ON tickets (user_id);

  CREATE TRIGGER events_capacity_covers_occupied BEFORE UPDATE OF capacity ON events
  WHEN NEW.capacity < (SELECT count(*) FROM tickets WHERE event_id = NEW.id AND status IN ('pending', 'confirmed'))
  BEGIN SELECT RAISE(ABORT, 'capacity_below_occupied'); END;

  CREATE TRIGGER events_cancelled_is_final BEFORE UPDATE ON events
  WHEN OLD.status = 'cancelled'
  BEGIN SELECT RAISE(ABORT, 'event_cancelled'); END;
`];
