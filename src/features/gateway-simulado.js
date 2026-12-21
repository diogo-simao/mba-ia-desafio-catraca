// Gateway de pagamento simulado. A cobrança é gravada já com a resposta e a hora
// de entregá-la; `settleDue` entrega as que venceram. O número do cartão não é guardado.
import { newId } from '../core/ids.js';

const OUTCOMES = {
  '0001': { outcome: 'confirmed', speed: 'fast' },
  '0002': { outcome: 'declined', speed: 'fast' },
  '0003': { outcome: 'confirmed', speed: 'slow' },
  '0004': { outcome: 'declined', speed: 'slow' },
};
const OTHER = { outcome: 'declined', speed: 'fast' };

// Dentro das faixas do brief (2 a 5 s e 30 a 40 s), com folga para o laço de entrega.
const DELAYS = {
  fast: () => range(process.env.GATEWAY_RAPIDO_MS, '2000-4500'),
  slow: () => range(process.env.GATEWAY_LENTO_MS, '30500-39500'),
};

const range = (text, standard) => (text || standard).split('-').map(Number);

// Chamada dentro da transação da compra: ou existem ingresso e cobrança, ou nenhum dos dois.
export function submitCharge(db, { ticketId, cardNumber }, now = Date.now()) {
  const { outcome, speed } = OUTCOMES[cardNumber.slice(-4)] ?? OTHER;
  const [min, max] = DELAYS[speed]();
  const respondAt = Math.round(now + min + Math.random() * (max - min));
  db.run('INSERT INTO gateway_charges (id, ticket_id, outcome, respond_at) VALUES (?, ?, ?, ?)', newId('chg'), ticketId, outcome, respondAt);
}

const DUE = 'SELECT id, ticket_id, outcome FROM gateway_charges WHERE responded_at IS NULL AND respond_at <= ?';

export function settleDue(db, now = Date.now()) {
  if (!db.get(DUE, now)) return; // não pega a trava de escrita à toa
  db.tx(() => {
    for (const charge of db.all(DUE, now)) {
      // R08 e R11: só ingresso pendente muda; resposta tardia não encontra o que alterar.
      db.run("UPDATE tickets SET status = ? WHERE id = ? AND status = 'pending'", charge.outcome, charge.ticket_id);
      db.run('UPDATE gateway_charges SET responded_at = ? WHERE id = ?', now, charge.id);
    }
  });
}

export function startGateway(db) {
  const timer = setInterval(() => {
    try {
      settleDue(db);
    } catch (error) {
      console.error('Falha ao entregar respostas do gateway; nova tentativa em seguida.', error);
    }
  }, 200);
  return () => clearInterval(timer);
}

export const migrations = [`
  CREATE TABLE gateway_charges (
    id TEXT PRIMARY KEY,
    ticket_id TEXT NOT NULL UNIQUE REFERENCES tickets (id),
    outcome TEXT NOT NULL CHECK (outcome IN ('confirmed', 'declined')),
    respond_at INTEGER NOT NULL,
    responded_at INTEGER
  );
  CREATE INDEX gateway_charges_waiting ON gateway_charges (respond_at) WHERE responded_at IS NULL;
`];
