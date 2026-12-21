import { migrate, openDb } from './core/db.js';
import { createHttpApp } from './core/http.js';
import cancelamento from './features/cancelamento.js';
import contas, { loadSession } from './features/contas.js';
import compras from './features/compras-telas.js';
import eventos from './features/eventos-telas.js';
import parceiros from './features/parceiros.js';
import portaria from './features/portaria.js';

// A ordem importa: as migrações de uma feature podem usar tabelas das anteriores.
export const features = [
  contas,
  eventos,
  compras,
  parceiros,
  cancelamento,
  portaria,
];

export function createApp({ dbPath, config = {} }) {
  const db = openDb(dbPath);
  migrate(db, features);

  const http = createHttpApp({ loadContext: (ctx) => loadSession(db, ctx) });
  const app = { ...http, db, config, stopTasks: [] };
  app.get('/saude', () => ({ status: 200, headers: { 'Content-Type': 'text/plain' }, body: 'ok' }));
  for (const feature of features) feature.register(app);

  return {
    db,
    server: http.server,
    stopTasks: app.stopTasks,
    async close() {
      for (const stop of app.stopTasks) stop();
      http.server.closeAllConnections();
      await new Promise((resolve) => { http.server.close(resolve); });
      db.close();
    },
  };
}
