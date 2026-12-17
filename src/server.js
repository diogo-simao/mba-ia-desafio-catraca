import { createApp } from './app.js';
import { seed } from './seed.js';

const { DB_PATH = 'catraca.db', PORT = '3000' } = process.env;

const app = createApp({ dbPath: DB_PATH });
await seed(app.db, console.log);
app.server.listen(Number(PORT), () => console.log(`Catraca ouvindo na porta ${PORT}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await app.close();
    process.exit(0);
  });
}
