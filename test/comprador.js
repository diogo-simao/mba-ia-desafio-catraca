// Processo separado que compra no mesmo arquivo de banco. Começa quando recebe uma mensagem.
import { openDb } from '../src/core/db.js';
import { eventWithSeats } from '../src/features/eventos.js';
import { purchase } from '../src/features/compras.js';

const [dbPath, mode] = process.argv.slice(2);
const db = openDb(dbPath);

// Controle: o jeito ingênuo, que conta as vagas e só depois grava, sem transação.
function naivePurchase(eventId) {
  if (eventWithSeats(db, eventId).available < 1) throw new Error('sold_out');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
  db.run(
    "INSERT INTO tickets (id, code, event_id, buyer_email, channel, price_cents) VALUES (?, ?, ?, 'x@example.com', 'web', 100)",
    crypto.randomUUID(), crypto.randomUUID(), eventId,
  );
}

process.on('message', ({ eventId, attempts }) => {
  const outcomes = {};
  for (let i = 0; i < attempts; i += 1) {
    let outcome = 'sold';
    try {
      if (mode === 'ingenuo') naivePurchase(eventId);
      else purchase(db, { eventId, cardNumber: '4000000000000001', buyerEmail: 'x@example.com', channel: 'partner' });
    } catch (error) {
      outcome = error.code ?? error.message;
    }
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
  }
  process.send(outcomes);
});
process.send('pronto');
