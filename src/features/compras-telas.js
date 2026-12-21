import { formatDate, formatMoney } from '../core/format.js';
import { html, navLinks, page } from '../core/html.js';
import { HttpError, redirect } from '../core/http.js';
import { PurchaseError, listUserTickets, migrations as purchaseMigrations, purchase } from './compras.js';
import { requireRole, setFlash } from './contas.js';
import { eventPage, saleSections, sellableEvent } from './eventos-telas.js';
import { migrations as gatewayMigrations, startGateway } from './gateway-simulado.js';

const STATUS_LABEL = {
  pending: 'Pendente', confirmed: 'Confirmado', declined: 'Recusado', cancelled: 'Cancelado', refunded: 'Estornado',
};

function purchaseSection({ event, ctx }) {
  if (event.available < 1) return html`<section class="card"><p><strong>Ingressos esgotados</strong></p></section>`;
  if (!ctx.user) return html`<section class="card"><p><a href="/entrar">Entre</a> ou <a href="/cadastro">crie uma conta</a> para comprar.</p></section>`;
  if (ctx.user.role !== 'participant') return html`<section class="card"><p>Só contas de participante compram ingressos.</p></section>`;
  return html`
    <section class="card">
      <h2>Comprar ingresso</h2>
      <form method="post" action="/eventos/${event.id}/comprar">
        <label>Número do cartão (16 dígitos)
          <input name="cardNumber" required inputmode="numeric" pattern="[0-9]{16}" maxlength="16" autocomplete="off"></label>
        <button>Comprar</button>
      </form>
    </section>`;
}

function buy(ctx) {
  requireRole(ctx, 'participant');
  const { id } = ctx.params;
  try {
    purchase(ctx.db, {
      eventId: id,
      cardNumber: (ctx.form.cardNumber ?? '').trim(),
      buyerEmail: ctx.user.email,
      userId: ctx.user.id,
      channel: 'web',
    });
  } catch (error) {
    if (!(error instanceof PurchaseError)) throw error;
    if (error.code === 'event_not_available') throw new HttpError(404, 'Evento não encontrado');
    const [status, message] = error.code === 'sold_out'
      ? [409, 'Ingressos esgotados']
      : [422, 'O número do cartão precisa ter 16 dígitos.'];
    return eventPage(ctx, sellableEvent(ctx.db, id), { status, error: message });
  }
  setFlash(ctx, 'Compra recebida. Recarregue a página para ver a resposta do pagamento.');
  return redirect('/meus-ingressos');
}

function myTickets(ctx) {
  requireRole(ctx, 'participant');
  const tickets = listUserTickets(ctx.db, ctx.user.id);
  return page(ctx, 'Meus ingressos', tickets.length
    ? html`<table>
        <thead><tr><th>Evento</th><th>Início</th><th>Valor</th><th>Status</th><th>Código</th></tr></thead>
        <tbody>${tickets.map((ticket) => html`<tr>
          <td>${ticket.event_name}</td>
          <td>${formatDate(ticket.starts_at)}, ${ticket.venue}</td>
          <td>${formatMoney(ticket.price_cents)}</td>
          <td>${STATUS_LABEL[ticket.status]}</td>
          <td><code>${ticket.code}</code></td></tr>`)}</tbody>
      </table>`
    : html`<p>Você ainda não comprou nenhum ingresso.</p>`);
}

export default {
  id: 'compras',
  migrations: [...purchaseMigrations, ...gatewayMigrations],
  register(app) {
    app.post('/eventos/:id/comprar', buy);
    app.get('/meus-ingressos', myTickets);
    app.stopTasks.push(startGateway(app.db));
  },
};

saleSections.push(purchaseSection);
navLinks.push({ role: 'participant', href: '/meus-ingressos', label: 'Meus ingressos' });
