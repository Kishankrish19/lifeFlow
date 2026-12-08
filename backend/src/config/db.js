import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { env } from './env.js';

let dbInstance = null;

export function initDatabase(customDbPath = env.dbPath) {
  if (dbInstance) return dbInstance;

  if (customDbPath !== ':memory:') {
    const dir = path.dirname(customDbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(customDbPath);
  const schemaPath = path.join(env.backendRoot, 'sql', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);

  dbInstance = db;
  return dbInstance;
}

export function getDb() {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

export function closeDatabase() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

/** Helper to run inside a SQLite transaction safely. */
export function withTransaction(fn) {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
