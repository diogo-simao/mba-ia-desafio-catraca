import { html, page } from '../core/html.js';
import { HttpError, redirect } from '../core/http.js';
import { requireRole, setFlash } from './contas.js';
import { ownedEvent } from './eventos.js';
import { manageSections } from './eventos-telas.js';

const NOT_PUBLISHED = 'Só evento publicado pode ser cancelado';

const manageUrl = (id) => `/organizador/eventos/${encodeURIComponent(id)}`;

// R11: evento e ingressos mudam na mesma transação; não existe instante com o
// evento cancelado e um ingresso ainda confirmado ou pendente. Recusados ficam
// como estão. O gateway só altera ingresso pendente, então a resposta que chegar
// depois não encontra o que mudar.
export function cancelEvent(db, eventId, organizerId) {
  return db.tx(() => {
    ownedEvent(db, eventId, organizerId);
    const { changes } = db.run("UPDATE events SET status = 'cancelled' WHERE id = ? AND status = 'published'", eventId);
    if (changes !== 1) throw new HttpError(409, NOT_PUBLISHED);
    const refunded = db.run("UPDATE tickets SET status = 'refunded' WHERE event_id = ? AND status = 'confirmed'", eventId).changes;
    const cancelled = db.run("UPDATE tickets SET status = 'cancelled' WHERE event_id = ? AND status = 'pending'", eventId).changes;
    return { refunded, cancelled };
  });
}

function cancelSection({ event }) {
  if (event.status === 'cancelled') {
    return html`<section class="card">
      <h2>Evento cancelado</h2>
      <p>Os ingressos confirmados foram estornados e os pendentes, cancelados. O cancelamento não tem volta.</p>
    </section>`;
  }
  if (event.status !== 'published') return '';
  return html`<section class="card">
    <h2>Cancelar evento</h2>
    <p>O evento sai da vitrine e para de vender. Ingressos confirmados viram estornados e pendentes viram cancelados. Não dá para desfazer.</p>
    <form method="post" action="${manageUrl(event.id)}/cancelar">
      <label><input type="checkbox" name="confirm" value="sim" required> Entendo que o cancelamento é definitivo</label>
      <button>Cancelar evento</button>
    </form>
  </section>`;
}

function cancel(ctx) {
  requireRole(ctx, 'organizer');
  const { id } = ctx.params;
  const event = ownedEvent(ctx.db, id, ctx.user.id);
  if (event.status !== 'published') throw new HttpError(409, NOT_PUBLISHED);
  if (ctx.form.confirm !== 'sim') {
    return page(ctx, event.name, html`<p><a href="${manageUrl(id)}">Voltar para o evento</a></p>`, {
      status: 422,
      error: 'O evento não foi cancelado: marque a confirmação de que o cancelamento é definitivo.',
    });
  }
  cancelEvent(ctx.db, id, ctx.user.id);
  setFlash(ctx, 'Evento cancelado.');
  return redirect(manageUrl(id));
}

export default {
  id: 'cancelamento',
  register(app) {
    app.post('/organizador/eventos/:id/cancelar', cancel);
  },
};

manageSections.push(cancelSection);
