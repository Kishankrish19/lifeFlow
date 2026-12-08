import { getDb } from '../config/db.js';
import { decrypt, encrypt } from './cryptoService.js';
import { AppError } from '../utils/errors.js';
import { getTodayInTimezone, nowIso } from '../utils/dates.js';

function mapEntry(row) {
  return {
    entryId: row.entry_id,
    entryDate: row.entry_date,
    accomplished: decrypt(row.accomplished_enc) || '',
    learned: decrypt(row.learned_enc) || '',
    improveNext: decrypt(row.improve_next_enc) || '',
    content: decrypt(row.content_enc) || '',
    mood: decrypt(row.mood_enc) || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listJournalEntries(userId, { search, limit = 60 } = {}) {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM journal_entries WHERE user_id = ? ORDER BY entry_date DESC LIMIT ?')
    .all(userId, Math.min(365, Number(limit || 60)));
  let entries = rows.map(mapEntry);

  if (search) {
    const q = search.toLowerCase();
    entries = entries.filter(
      (e) =>
        e.accomplished.toLowerCase().includes(q) ||
        e.learned.toLowerCase().includes(q) ||
        e.improveNext.toLowerCase().includes(q) ||
        e.content.toLowerCase().includes(q)
    );
  }
  return entries;
}

export function getJournalEntryByDate(userId, entryDate) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM journal_entries WHERE user_id = ? AND entry_date = ?')
    .get(userId, entryDate);
  return row ? mapEntry(row) : null;
}

export function upsertJournalEntry(
  userId,
  { entryDate, accomplished = '', learned = '', improveNext = '', content = '', mood = '' },
  timezone = 'UTC'
) {
  const dateStr = entryDate || getTodayInTimezone(timezone);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new AppError(400, 'Valid entryDate (YYYY-MM-DD) is required', 'VALIDATION_ERROR');
  }

  const db = getDb();
  const now = nowIso();
  db.prepare(`
    INSERT INTO journal_entries (
      user_id, entry_date, accomplished_enc, learned_enc, improve_next_enc, content_enc, mood_enc, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, entry_date) DO UPDATE SET
      accomplished_enc = excluded.accomplished_enc,
      learned_enc = excluded.learned_enc,
      improve_next_enc = excluded.improve_next_enc,
      content_enc = excluded.content_enc,
      mood_enc = excluded.mood_enc,
      updated_at = excluded.updated_at
  `).run(
    userId,
    dateStr,
    encrypt(String(accomplished || '')),
    encrypt(String(learned || '')),
    encrypt(String(improveNext || '')),
    encrypt(String(content || '')),
    encrypt(String(mood || '')),
    now,
    now
  );

  return getJournalEntryByDate(userId, dateStr);
}

export function deleteJournalEntry(userId, entryId) {
  const db = getDb();
  const res = db
    .prepare('DELETE FROM journal_entries WHERE entry_id = ? AND user_id = ?')
    .run(entryId, userId);
  if (res.changes === 0) throw new AppError(404, 'Journal entry not found', 'NOT_FOUND');
  return { deleted: true };
}
