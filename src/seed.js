import { migrate, openDb } from './core/db.js';
import { features } from './app.js';
import { createUser } from './features/contas.js';

const USERS = [
  { name: 'Organizador A', email: 'organizador.a@catraca.test', password: 'catraca-org-a', role: 'organizer' },
  { name: 'Organizador B', email: 'organizador.b@catraca.test', password: 'catraca-org-b', role: 'organizer' },
  { name: 'Participante', email: 'participante@catraca.test', password: 'catraca-participante', role: 'participant' },
];

// Pode rodar quantas vezes for preciso: conta que já existe fica como está.
export async function seed(db, log = () => {}) {
  for (const user of USERS) {
    const created = await createUser(db, user);
    log(`Seed: ${user.email} ${created ? 'criada' : 'já existia'}`);
  }
}

if (import.meta.main) {
  const db = openDb(process.env.DB_PATH);
  migrate(db, features);
  await seed(db, console.log);
  db.close();
}
