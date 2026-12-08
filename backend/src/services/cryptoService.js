import crypto from 'node:crypto';
import { env } from '../config/env.js';

function resolveKey(hexOrRaw) {
  if (/^[0-9a-fA-F]{64}$/.test(hexOrRaw)) {
    return Buffer.from(hexOrRaw, 'hex');
  }
  return crypto.createHash('sha256').update(String(hexOrRaw)).digest();
}

let encryptionKey = resolveKey(env.dataEncryptionKey);
let blindKey = resolveKey(env.blindIndexKey);

/** Allows tests to override keys cleanly if needed. */
export function configureCryptoKeys(dataKeyHex, blindKeyHex) {
  if (dataKeyHex) encryptionKey = resolveKey(dataKeyHex);
  if (blindKeyHex) blindKey = resolveKey(blindKeyHex);
}

/**
 * Encrypts any string or JSON-serializable value using AES-256-GCM.
 * Returns null if value is null or undefined.
 */
export function encrypt(value) {
  if (value === null || value === undefined) return null;
  const plaintext = typeof value === 'string' ? value : JSON.stringify(value);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts an AES-256-GCM payload (`iv:authTag:ciphertext`).
 * Returns null if payload is null/undefined.
 */
export function decrypt(payload) {
  if (payload === null || payload === undefined) return null;
  const str = String(payload);
  const parts = str.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted payload');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(dataB64, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export function encryptJson(obj) {
  if (obj === null || obj === undefined) return null;
  return encrypt(JSON.stringify(obj));
}

export function decryptJson(payload, fallback = null) {
  if (payload === null || payload === undefined) return fallback;
  const text = decrypt(payload);
  if (text === null || text === '') return fallback;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

/** Deterministic HMAC-SHA256 blind index (e.g., normalized email lookup). */
export function blindIndex(value) {
  const normalized = String(value).trim().toLowerCase();
  return crypto.createHmac('sha256', blindKey).update(normalized).digest('hex');
}

/** One-way SHA-256 hash for opaque tokens (refresh, reset, MCP tokens). */
export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}
