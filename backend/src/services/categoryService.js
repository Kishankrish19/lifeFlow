import { getDb } from '../config/db.js';
import { decrypt, encrypt } from './cryptoService.js';
import { AppError } from '../utils/errors.js';
import { nowIso } from '../utils/dates.js';

function mapCategory(row) {
  return {
    categoryId: row.category_id,
    name: decrypt(row.category_name_enc),
    color: row.color,
    createdAt: row.created_at,
  };
}

export function listCategories(userId) {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM categories WHERE user_id = ? ORDER BY category_id ASC')
    .all(userId);
  return rows.map(mapCategory);
}

export function createCategory(userId, { name, color = '#6366f1' }) {
  if (!name || !String(name).trim()) {
    throw new AppError(400, 'Category name is required', 'VALIDATION_ERROR');
  }
  const db = getDb();
  const now = nowIso();
  const info = db
    .prepare('INSERT INTO categories (user_id, category_name_enc, color, created_at) VALUES (?, ?, ?, ?)')
    .run(userId, encrypt(String(name).trim()), color || '#6366f1', now);
  const row = db.prepare('SELECT * FROM categories WHERE category_id = ?').get(info.lastInsertRowid);
  return mapCategory(row);
}

export function updateCategory(userId, categoryId, { name, color }) {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM categories WHERE category_id = ? AND user_id = ?')
    .get(categoryId, userId);
  if (!row) throw new AppError(404, 'Category not found', 'NOT_FOUND');

  const nextName = name !== undefined ? String(name).trim() : decrypt(row.category_name_enc);
  if (!nextName) throw new AppError(400, 'Category name cannot be empty', 'VALIDATION_ERROR');
  const nextColor = color || row.color;

  db.prepare('UPDATE categories SET category_name_enc = ?, color = ? WHERE category_id = ? AND user_id = ?').run(
    encrypt(nextName),
    nextColor,
    categoryId,
    userId
  );

  return mapCategory(db.prepare('SELECT * FROM categories WHERE category_id = ?').get(categoryId));
}

export function deleteCategory(userId, categoryId) {
  const db = getDb();
  const res = db
    .prepare('DELETE FROM categories WHERE category_id = ? AND user_id = ?')
    .run(categoryId, userId);
  if (res.changes === 0) throw new AppError(404, 'Category not found', 'NOT_FOUND');
  return { deleted: true };
}
