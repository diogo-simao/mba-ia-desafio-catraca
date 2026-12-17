import { DatabaseSync } from 'node:sqlite';

export function openDb(path) {
  const sqlite = new DatabaseSync(path);
  // O tempo de espera vem primeiro: os demais PRAGMAs também podem encontrar a trava.
  sqlite.exec('PRAGMA busy_timeout = 5000');
  sqlite.exec('PRAGMA journal_mode = WAL');
  sqlite.exec('PRAGMA foreign_keys = ON');

  return {
    get: (sql, ...params) => sqlite.prepare(sql).get(...params),
    all: (sql, ...params) => sqlite.prepare(sql).all(...params),
    run: (sql, ...params) => sqlite.prepare(sql).run(...params),
    exec: (sql) => sqlite.exec(sql),
    close: () => sqlite.close(),

    // BEGIN IMMEDIATE pega a trava de escrita antes da primeira leitura: o que
    // `fn` leu continua verdade até o COMMIT. `fn` precisa ser síncrona.
    tx(fn) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = fn();
        if (result instanceof Promise) throw new Error('db.tx não aceita função assíncrona');
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        if (sqlite.isTransaction) sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

export function migrate(db, features) {
  db.exec('CREATE TABLE IF NOT EXISTS migrations (id TEXT PRIMARY KEY)');
  for (const feature of features) {
    (feature.migrations ?? []).forEach((sql, index) => {
      const id = `${feature.id}-${index + 1}`;
      db.tx(() => {
        if (db.get('SELECT 1 FROM migrations WHERE id = ?', id)) return;
        db.exec(sql);
        db.run('INSERT INTO migrations (id) VALUES (?)', id);
      });
    });
  }
}
