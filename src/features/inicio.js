// Páginas provisórias: F02 troca pela vitrine e pela área do organizador.
import { html, page } from '../core/html.js';
import { requireRole } from './contas.js';

export default {
  id: 'inicio',
  register(app) {
    app.get('/', (ctx) => page(ctx, 'Eventos', html`<p>Nenhum evento à venda.</p>`));
    app.get('/organizador', (ctx) => {
      requireRole(ctx, 'organizer');
      return page(ctx, 'Meus eventos', html`<p>Nenhum evento criado.</p>`);
    });
  },
};
