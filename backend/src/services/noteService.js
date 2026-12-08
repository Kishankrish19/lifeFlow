import { getDb } from '../config/db.js';
import { decrypt, decryptJson, encrypt, encryptJson } from './cryptoService.js';
import { AppError } from '../utils/errors.js';
import { nowIso } from '../utils/dates.js';

function mapNote(row) {
  return {
    noteId: row.note_id,
    goalId: row.goal_id,
    title: decrypt(row.title_enc),
    content: decrypt(row.content_enc),
    category: decrypt(row.category_enc) || 'General',
    tags: decryptJson(row.tags_enc, []),
    isPinned: Boolean(row.is_pinned),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listNotes(userId, { search, category, tag, pinnedOnly } = {}) {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM notes WHERE user_id = ? ORDER BY is_pinned DESC, updated_at DESC')
    .all(userId);
  let notes = rows.map(mapNote);

  if (pinnedOnly) {
    notes = notes.filter((n) => n.isPinned);
  }
  if (category && category !== 'all') {
    notes = notes.filter((n) => n.category.toLowerCase() === category.toLowerCase());
  }
  if (tag) {
    const t = tag.toLowerCase();
    notes = notes.filter((n) => n.tags.some((x) => x.toLowerCase() === t));
  }
  if (search) {
    const q = search.toLowerCase();
    notes = notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((x) => x.toLowerCase().includes(q))
    );
  }
  return notes;
}

export function getNoteById(userId, noteId) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM notes WHERE note_id = ? AND user_id = ?').get(noteId, userId);
  if (!row) throw new AppError(404, 'Note not found', 'NOT_FOUND');
  return mapNote(row);
}

export function createNote(
  userId,
  { title, content = '', category = 'General', tags = [], isPinned = false, goalId = null }
) {
  if (!title || !String(title).trim()) {
    throw new AppError(400, 'Note title is required', 'VALIDATION_ERROR');
  }
  const db = getDb();
  const now = nowIso();
  const cleanTags = Array.isArray(tags)
    ? tags.map((t) => String(t).trim()).filter(Boolean)
    : String(tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

  const info = db
    .prepare(`
      INSERT INTO notes (user_id, goal_id, title_enc, content_enc, category_enc, tags_enc, is_pinned, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      userId,
      goalId || null,
      encrypt(String(title).trim()),
      encrypt(String(content || '')),
      encrypt(String(category || 'General').trim()),
      encryptJson(cleanTags),
      isPinned ? 1 : 0,
      now,
      now
    );

  return getNoteById(userId, info.lastInsertRowid);
}

export function updateNote(userId, noteId, updates) {
  const existing = getNoteById(userId, noteId);
  const nextTitle = updates.title !== undefined ? String(updates.title).trim() : existing.title;
  if (!nextTitle) throw new AppError(400, 'Note title cannot be empty', 'VALIDATION_ERROR');

  const nextContent = updates.content !== undefined ? String(updates.content) : existing.content;
  const nextCategory = updates.category !== undefined ? String(updates.category || 'General').trim() : existing.category;
  const nextTags =
    updates.tags !== undefined
      ? Array.isArray(updates.tags)
        ? updates.tags.map((t) => String(t).trim()).filter(Boolean)
        : String(updates.tags).split(',').map((t) => t.trim()).filter(Boolean)
      : existing.tags;
  const nextPinned =
    updates.isPinned !== undefined ? (updates.isPinned ? 1 : 0) : existing.isPinned ? 1 : 0;
  const nextGoalId = updates.goalId !== undefined ? updates.goalId || null : existing.goalId;

  const db = getDb();
  db.prepare(`
    UPDATE notes
    SET goal_id = ?, title_enc = ?, content_enc = ?, category_enc = ?, tags_enc = ?, is_pinned = ?, updated_at = ?
    WHERE note_id = ? AND user_id = ?
  `).run(
    nextGoalId,
    encrypt(nextTitle),
    encrypt(nextContent),
    encrypt(nextCategory),
    encryptJson(nextTags),
    nextPinned,
    nowIso(),
    noteId,
    userId
  );

  return getNoteById(userId, noteId);
}

export function deleteNote(userId, noteId) {
  const db = getDb();
  const res = db.prepare('DELETE FROM notes WHERE note_id = ? AND user_id = ?').run(noteId, userId);
  if (res.changes === 0) throw new AppError(404, 'Note not found', 'NOT_FOUND');
  return { deleted: true };
}
