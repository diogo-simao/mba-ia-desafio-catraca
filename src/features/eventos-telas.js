import { formatDate, formatMoney, toInputDate, toInputMoney } from '../core/format.js';
import { html, navLinks, page } from '../core/html.js';
import { HttpError, redirect } from '../core/http.js';
import { requireRole, setFlash } from './contas.js';
import {
  InvalidEvent, createEvent, eventWithSeats, listOwnEvents, listSellableEvents, migrations, ownedEvent, publishEvent, updateEvent,
} from './eventos.js';

const STATUS_LABEL = { draft: 'Rascunho', published: 'Publicado', cancelled: 'Cancelado' };

// Blocos que outras features acrescentam: ({ event, ctx, db }) => html
export const manageSections = [];
export const saleSections = [];

const manageUrl = (id) => `/organizador/eventos/${encodeURIComponent(id)}`;

const summary = (event) => html`
  <p>${formatDate(event.starts_at)}, ${event.venue}</p>
  <p>${formatMoney(event.price_cents)}</p>
  <p>Vagas disponíveis: ${event.available}</p>`;

const eventFields = (values = {}) => html`
  <label>Nome <input name="name" required maxlength="200" value="${values.name}"></label>
  <label>Local <input name="venue" required maxlength="200" value="${values.venue}"></label>
  <label>Data e hora de início <input name="startsAt" type="datetime-local" required value="${values.startsAt}"></label>
  <label>Lotação <input name="capacity" type="number" min="1" step="1" required value="${values.capacity}"></label>
  <label>Preço em reais <input name="price" inputmode="decimal" required placeholder="100,00" value="${values.price}"></label>`;

const toForm = (event) => ({
  name: event.name,
  venue: event.venue,
  startsAt: toInputDate(event.starts_at),
  capacity: event.capacity,
  price: toInputMoney(event.price_cents),
});

function showcase(ctx) {
  const events = listSellableEvents(ctx.db);
  return page(ctx, 'Eventos', events.length
    ? events.map((event) => html`<article class="card">
      <h2><a href="/eventos/${event.id}">${event.name}</a></h2>${summary(event)}
      ${event.available < 1 ? html`<p><strong>Ingressos esgotados</strong></p>` : html`<p><a href="/eventos/${event.id}">Comprar</a></p>`}
    </article>`)
    : html`<p>Nenhum evento à venda.</p>`);
}

export function sellableEvent(db, id) {
  const event = eventWithSeats(db, id);
  if (event?.status !== 'published') throw new HttpError(404, 'Evento não encontrado');
  return event;
}

export function eventPage(ctx, event, options) {
  return page(ctx, event.name, html`
    <section class="card">${summary(event)}</section>
    ${saleSections.map((section) => section({ event, ctx, db: ctx.db }))}`, options);
}

function organizerHome(ctx) {
  requireRole(ctx, 'organizer');
  const events = listOwnEvents(ctx.db, ctx.user.id);
  return page(ctx, 'Meus eventos', html`
    <p><a href="/organizador/eventos/novo">Criar evento</a></p>
    ${events.length
      ? html`<table>
          <thead><tr><th>Evento</th><th>Início</th><th>Situação</th><th>Vagas disponíveis</th></tr></thead>
          <tbody>${events.map((event) => html`<tr>
            <td><a href="${manageUrl(event.id)}">${event.name}</a></td>
            <td>${formatDate(event.starts_at)}</td>
            <td>${STATUS_LABEL[event.status]}</td>
            <td>${event.available}</td></tr>`)}</tbody>
        </table>`
      : html`<p>Você ainda não criou nenhum evento.</p>`}`);
}

function newEventPage(ctx, values, options) {
  return page(ctx, 'Criar evento', html`
    <form method="post" action="/organizador/eventos" class="card">
      ${eventFields(values)}
      <p>O evento nasce como rascunho. Ele só aparece na vitrine depois de publicado.</p>
      <button>Criar evento</button>
    </form>`, options);
}

function managePage(ctx, event, { values = toForm(event), ...options } = {}) {
  return page(ctx, event.name, html`
    <section class="card">
      <h2>Evento</h2>
      <p>Situação: ${STATUS_LABEL[event.status]}</p>
      ${summary(event)}
      <p>Lotação: ${event.capacity}</p>
      ${event.status === 'draft' && html`<form method="post" action="${manageUrl(event.id)}/publicar"><button>Publicar</button></form>`}
    </section>
    ${manageSections.map((section) => section({ event, ctx, db: ctx.db }))}
    ${event.status !== 'cancelled' && html`
      <section class="card">
        <h2>Editar evento</h2>
        <form method="post" action="${manageUrl(event.id)}/editar">${eventFields(values)}<button>Salvar</button></form>
      </section>`}`, options);
}

function create(ctx) {
  requireRole(ctx, 'organizer');
  try {
    return redirect(manageUrl(createEvent(ctx.db, ctx.user.id, ctx.form)));
  } catch (error) {
    if (error instanceof InvalidEvent) return newEventPage(ctx, ctx.form, { status: 422, error: error.message });
    throw error;
  }
}

function edit(ctx) {
  requireRole(ctx, 'organizer');
  const { id } = ctx.params;
  try {
    updateEvent(ctx.db, id, ctx.user.id, ctx.form);
  } catch (error) {
    if (!(error instanceof InvalidEvent)) throw error;
    return managePage(ctx, ownedEvent(ctx.db, id, ctx.user.id), { values: ctx.form, status: 422, error: error.message });
  }
  setFlash(ctx, 'Evento atualizado.');
  return redirect(manageUrl(id));
}

function publish(ctx) {
  requireRole(ctx, 'organizer');
  const { id } = ctx.params;
  try {
    publishEvent(ctx.db, id, ctx.user.id);
  } catch (error) {
    if (!(error instanceof InvalidEvent)) throw error;
    return managePage(ctx, ownedEvent(ctx.db, id, ctx.user.id), { status: 422, error: error.message });
  }
  setFlash(ctx, 'Evento publicado.');
  return redirect(manageUrl(id));
}

export default {
  id: 'eventos',
  migrations,
  register(app) {
    app.get('/', showcase);
    app.get('/eventos/:id', (ctx) => eventPage(ctx, sellableEvent(ctx.db, ctx.params.id)));
    app.get('/organizador', organizerHome);
    app.get('/organizador/eventos/novo', (ctx) => {
      requireRole(ctx, 'organizer');
      return newEventPage(ctx);
    });
    app.post('/organizador/eventos', create);
    app.get('/organizador/eventos/:id', (ctx) => {
      requireRole(ctx, 'organizer');
      return managePage(ctx, ownedEvent(ctx.db, ctx.params.id, ctx.user.id));
    });
    app.post('/organizador/eventos/:id/editar', edit);
    app.post('/organizador/eventos/:id/publicar', publish);
  },
};

navLinks.push({ role: 'organizer', href: '/organizador', label: 'Meus eventos' });
