// Check-in e painel na página de gestão. Os dois só leem e marcam ingressos:
// nenhum número fica guardado à parte.
import { formatMoney } from '../core/format.js';
import { html } from '../core/html.js';
import { redirect } from '../core/http.js';
import { requireRole, setFlash } from './contas.js';
import { eventWithSeats, ownedEvent } from './eventos.js';
import { manageSections } from './eventos-telas.js';

// R10: textos do brief, letra por letra.
export const CHECKIN = {
  invalid: 'Ingresso inválido para este evento',
  cancelled: 'Evento cancelado',
  notConfirmed: 'Ingresso não confirmado',
  used: 'Ingresso já utilizado',
  allowed: 'Entrada liberada',
};

const manageUrl = (id) => `/organizador/eventos/${encodeURIComponent(id)}`;

// D7: o código chega digitado na porta.
const normalizeCode = (code) => String(code ?? '').replace(/\s+/g, '').toUpperCase();

// R10: a primeira situação verdadeira, na ordem do brief, define a mensagem.
export function checkIn(db, eventId, code) {
  return db.tx(() => {
    const ticket = db.get('SELECT id, status, checked_in_at FROM tickets WHERE code = ? AND event_id = ?', normalizeCode(code), eventId);
    if (!ticket) return CHECKIN.invalid;
    const event = db.get('SELECT status FROM events WHERE id = ?', eventId);
    if (event.status === 'cancelled') return CHECKIN.cancelled;
    if (ticket.status !== 'confirmed') return CHECKIN.notConfirmed;
    if (ticket.checked_in_at) return CHECKIN.used;
    // D2: a condição no UPDATE garante uma entrada só, mesmo com leituras simultâneas.
    const { changes } = db.run(
      'UPDATE tickets SET checked_in_at = ? WHERE id = ? AND checked_in_at IS NULL',
      new Date().toISOString(), ticket.id,
    );
    return changes === 1 ? CHECKIN.allowed : CHECKIN.used;
  });
}

// R12: os seis números, calculados dos ingressos a cada chamada.
export function dashboard(db, eventId) {
  const counts = db.get(
    `SELECT
       count(*) FILTER (WHERE status = 'confirmed') AS confirmed,
       count(*) FILTER (WHERE status = 'pending') AS pending,
       count(*) FILTER (WHERE status = 'confirmed' AND checked_in_at IS NOT NULL) AS checkedIn,
       coalesce(sum(price_cents) FILTER (WHERE status = 'confirmed'), 0) AS revenueCents,
       count(*) FILTER (WHERE status = 'refunded') AS refunded
     FROM tickets WHERE event_id = ?`,
    eventId,
  );
  return { ...counts, available: eventWithSeats(db, eventId).available };
}

function panelSection({ event, db }) {
  const numbers = dashboard(db, event.id);
  const rows = [
    ['Confirmados', numbers.confirmed],
    ['Pendentes', numbers.pending],
    ['Check-ins', numbers.checkedIn],
    ['Vagas disponíveis', numbers.available],
    ['Receita', formatMoney(numbers.revenueCents)],
    ['Estornados', numbers.refunded],
  ];
  return html`<section class="card">
    <h2>Painel</h2>
    <table><tbody>${rows.map(([label, value]) => html`<tr><th>${label}</th><td>${value}</td></tr>`)}</tbody></table>
    <p>Recarregue a página para ver os números atualizados.</p>
  </section>`;
}

// D5: o campo continua em evento cancelado, e a lista de R10 decide a mensagem.
function checkInSection({ event }) {
  return html`<section class="card">
    <h2>Check-in</h2>
    <form method="post" action="${manageUrl(event.id)}/checkin">
      <label>Código do ingresso <input name="code" required autocomplete="off" autocapitalize="characters"></label>
      <button>Conferir</button>
    </form>
  </section>`;
}

function checkInRoute(ctx) {
  requireRole(ctx, 'organizer');
  const { id } = ctx.params;
  ownedEvent(ctx.db, id, ctx.user.id);
  // D6: a mensagem aparece depois do redirecionamento, uma vez só.
  setFlash(ctx, checkIn(ctx.db, id, ctx.form.code));
  return redirect(manageUrl(id));
}

export default {
  id: 'portaria',
  register(app) {
    app.post('/organizador/eventos/:id/checkin', checkInRoute);
  },
};

// Painel e check-in vêm antes das demais seções da gestão.
manageSections.unshift(panelSection, checkInSection);
