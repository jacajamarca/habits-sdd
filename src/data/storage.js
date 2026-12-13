/**
 * localStorage adapter for the single versioned app document. It never
 * overwrites unreadable data: corruption is reported so the store can enter
 * recovery mode.
 */

import { STATE_SCHEMA_VERSION, validateBackupState } from '../domain/backup.js';

/** Single storage key for the whole app state (D5). */
export const STORAGE_KEY = 'habits-sdd:v1';

// Persisted data may legitimately contain marks after a clock rewind, so
// validation uses the maximum civil date to skip only the "future" checks.
const MAX_CIVIL_DATE = '9999-12-31';

function resolveStorage(storage) {
  if (storage !== undefined) return storage ?? null;

  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function isQuotaError(error) {
  return (
    Boolean(error) &&
    (error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      error.code === 22 ||
      error.code === 1014)
  );
}

/**
 * Load and validate the persisted state.
 *
 * @param {Storage | null} [storage] Storage-like object; defaults to
 *   `localStorage` when available.
 * @returns {
 *   | { status: 'empty' }
 *   | { status: 'ready', state: object, raw: string }
 *   | { status: 'corrupt', raw: string, reason: string }
 *   | { status: 'unavailable' }
 * } Discriminated result describing the stored document.
 */
export function loadStoredState(storage) {
  const target = resolveStorage(storage);
  if (target === null) return { status: 'unavailable' };

  let raw;
  try {
    raw = target.getItem(STORAGE_KEY);
  } catch {
    return { status: 'unavailable' };
  }

  if (raw === null || raw === '') return { status: 'empty' };

  let state;
  try {
    state = JSON.parse(raw);
  } catch {
    return { status: 'corrupt', raw, reason: 'INVALID_JSON' };
  }

  try {
    validateBackupState(state, { today: MAX_CIVIL_DATE });
  } catch (error) {
    return { status: 'corrupt', raw, reason: error.code ?? 'INVALID_STATE' };
  }

  return { status: 'ready', state, raw };
}

/**
 * Persist a state document.
 *
 * @param {object} state App state to store.
 * @param {Storage | null} [storage] Storage-like object.
 * @returns {{ ok: true } | { ok: false, reason: 'quota' | 'unavailable' }}
 *   Write outcome.
 */
export function saveStoredState(state, storage) {
  const target = resolveStorage(storage);
  if (target === null) return { ok: false, reason: 'unavailable' };

  try {
    target.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: isQuotaError(error) ? 'quota' : 'unavailable' };
  }
}

/**
 * Remove the persisted document.
 *
 * @param {Storage | null} [storage] Storage-like object.
 * @returns {{ ok: true } | { ok: false, reason: 'unavailable' }} Clear outcome.
 */
export function clearStoredState(storage) {
  const target = resolveStorage(storage);
  if (target === null) return { ok: false, reason: 'unavailable' };

  try {
    target.removeItem(STORAGE_KEY);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

/**
 * Build a state document with no habits or completions.
 *
 * @param {string} updatedAt ISO timestamp for the document.
 * @returns {object} Empty app state.
 */
export function createEmptyState(updatedAt) {
  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    revision: 0,
    updatedAt,
    habits: [],
    completions: {},
  };
}
