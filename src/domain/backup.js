/**
 * Backup domain: export envelope, structural parsing and full validation of
 * imported data. Pure module: it works on plain objects and injectable dates.
 */

import { isValidCivilDate, todayLocal } from './dates.js';
import { HABIT_ERROR, validateHabitName } from './habits.js';

/** Identifier written in every export envelope (RF-23). */
export const BACKUP_APP_ID = 'habits-sdd';

/** Supported backup format version (RF-24). */
export const BACKUP_FORMAT_VERSION = 1;

/** Maximum accepted backup file size: 5 MB (RF-24). */
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

/** Maximum number of habits in an import (RF-24). */
export const MAX_BACKUP_HABITS = 1000;

/** Maximum number of completions in an import (RF-24). */
export const MAX_BACKUP_COMPLETIONS = 100000;

/** Schema version of the persisted app state. */
export const STATE_SCHEMA_VERSION = 1;
const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** Stable error codes so the UI can show a specific reason (RF-24). */
export const BACKUP_ERROR = Object.freeze({
  INVALID_JSON: 'INVALID_JSON',
  INVALID_FORMAT: 'INVALID_FORMAT',
  WRONG_APP: 'WRONG_APP',
  UNKNOWN_VERSION: 'UNKNOWN_VERSION',
  INVALID_STATE: 'INVALID_STATE',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  TOO_MANY_HABITS: 'TOO_MANY_HABITS',
  TOO_MANY_COMPLETIONS: 'TOO_MANY_COMPLETIONS',
  DUPLICATE_HABIT_ID: 'DUPLICATE_HABIT_ID',
  INVALID_HABIT: 'INVALID_HABIT',
  INVALID_NAME: 'INVALID_NAME',
  DUPLICATE_NAME: 'DUPLICATE_NAME',
  INVALID_PERIOD: 'INVALID_PERIOD',
  OVERLAPPING_PERIODS: 'OVERLAPPING_PERIODS',
  UNKNOWN_HABIT: 'UNKNOWN_HABIT',
  INVALID_COMPLETION: 'INVALID_COMPLETION',
  DUPLICATE_COMPLETION: 'DUPLICATE_COMPLETION',
  FUTURE_COMPLETION: 'FUTURE_COMPLETION',
  COMPLETION_IN_ARCHIVE: 'COMPLETION_IN_ARCHIVE',
});

function backupError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function isIsoTimestamp(value) {
  return (
    typeof value === 'string' &&
    ISO_TIMESTAMP_PATTERN.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

function utf8ByteLength(text) {
  let bytes = 0;

  for (const character of text) {
    const codePoint = character.codePointAt(0);
    if (codePoint <= 0x7f) bytes += 1;
    else if (codePoint <= 0x7ff) bytes += 2;
    else if (codePoint <= 0xffff) bytes += 3;
    else bytes += 4;
  }

  return bytes;
}

function requireStateShape(state) {
  if (!isPlainObject(state)) {
    throw backupError(BACKUP_ERROR.INVALID_STATE, 'El campo "state" debe ser un objeto.');
  }
  if (state.schemaVersion !== STATE_SCHEMA_VERSION) {
    throw backupError(
      BACKUP_ERROR.INVALID_STATE,
      'La versión de esquema del estado no es compatible.',
    );
  }
  if (!Number.isInteger(state.revision) || state.revision < 0) {
    throw backupError(
      BACKUP_ERROR.INVALID_STATE,
      'El campo "state.revision" debe ser un entero no negativo.',
    );
  }
  if (!isIsoTimestamp(state.updatedAt)) {
    throw backupError(
      BACKUP_ERROR.INVALID_STATE,
      'El campo "state.updatedAt" debe ser una fecha ISO.',
    );
  }
  if (!Array.isArray(state.habits)) {
    throw backupError(BACKUP_ERROR.INVALID_STATE, 'El campo "state.habits" debe ser un array.');
  }
  if (!isPlainObject(state.completions)) {
    throw backupError(
      BACKUP_ERROR.INVALID_STATE,
      'El campo "state.completions" debe ser un objeto.',
    );
  }
  return state;
}

function requireEnvelope(envelope) {
  if (!isPlainObject(envelope)) {
    throw backupError(
      BACKUP_ERROR.INVALID_FORMAT,
      'El archivo debe contener un objeto JSON de backup.',
    );
  }
  if (!hasOwn(envelope, 'app')) {
    throw backupError(BACKUP_ERROR.INVALID_FORMAT, 'Falta el campo "app" del backup.');
  }
  if (envelope.app !== BACKUP_APP_ID) {
    throw backupError(
      BACKUP_ERROR.WRONG_APP,
      `El archivo no pertenece a la aplicación "${BACKUP_APP_ID}".`,
    );
  }
  if (!hasOwn(envelope, 'version')) {
    throw backupError(BACKUP_ERROR.INVALID_FORMAT, 'Falta el campo "version" del backup.');
  }
  if (envelope.version !== BACKUP_FORMAT_VERSION) {
    throw backupError(
      BACKUP_ERROR.UNKNOWN_VERSION,
      `La versión de backup ${String(envelope.version)} no es compatible.`,
    );
  }
  if (!hasOwn(envelope, 'exportedAt') || !isIsoTimestamp(envelope.exportedAt)) {
    throw backupError(BACKUP_ERROR.INVALID_FORMAT, 'El campo "exportedAt" debe ser una fecha ISO.');
  }
  if (!hasOwn(envelope, 'state')) {
    throw backupError(BACKUP_ERROR.INVALID_FORMAT, 'Falta el campo "state" del backup.');
  }

  requireStateShape(envelope.state);
  return envelope;
}

function isInArchivePeriod(habit, date) {
  return habit.archivePeriods.some(
    (period) => date >= period.from && (period.to === null || date <= period.to),
  );
}

function validateArchivePeriods(archivePeriods, habitId) {
  const invalid = (detail) =>
    backupError(
      BACKUP_ERROR.INVALID_PERIOD,
      `El hábito "${habitId}" tiene un periodo de archivo inválido: ${detail}.`,
    );

  let previousTo = null;

  archivePeriods.forEach((period, index) => {
    if (!isPlainObject(period)) throw invalid('debe ser un objeto');
    if (!isValidCivilDate(period.from)) throw invalid('fecha "from" no válida');
    if (period.to !== null && !isValidCivilDate(period.to)) {
      throw invalid('fecha "to" no válida');
    }
    if (period.to !== null && period.to < period.from) {
      throw invalid('"to" es anterior a "from"');
    }
    if (previousTo !== null && period.from <= previousTo) {
      throw backupError(
        BACKUP_ERROR.OVERLAPPING_PERIODS,
        `Los periodos de archivo del hábito "${habitId}" se solapan o no están ordenados.`,
      );
    }
    if (period.to === null) {
      if (index !== archivePeriods.length - 1) {
        throw invalid('solo puede haber un periodo abierto y debe ser el último');
      }
    } else {
      previousTo = period.to;
    }
  });
}

function validateImportedName(habit, habits) {
  let normalized;

  try {
    normalized = validateHabitName(habit.name, habits, { excludeHabitId: habit.id });
  } catch (error) {
    if (error.code === HABIT_ERROR.DUPLICATE_NAME) {
      throw backupError(BACKUP_ERROR.DUPLICATE_NAME, error.message);
    }
    throw backupError(BACKUP_ERROR.INVALID_NAME, error.message);
  }

  if (normalized !== habit.name) {
    throw backupError(
      BACKUP_ERROR.INVALID_NAME,
      `El nombre del hábito "${habit.id}" no está normalizado.`,
    );
  }
}

function validateImportedHabits(habits, today) {
  if (habits.length > MAX_BACKUP_HABITS) {
    throw backupError(
      BACKUP_ERROR.TOO_MANY_HABITS,
      `El backup supera el máximo de ${MAX_BACKUP_HABITS} hábitos.`,
    );
  }

  const habitsById = new Map();

  for (const habit of habits) {
    if (!isPlainObject(habit)) {
      throw backupError(BACKUP_ERROR.INVALID_HABIT, 'Cada hábito debe ser un objeto.');
    }
    if (typeof habit.id !== 'string' || habit.id.trim() === '') {
      throw backupError(
        BACKUP_ERROR.INVALID_HABIT,
        'Hay un hábito con un identificador no válido.',
      );
    }
    if (habitsById.has(habit.id)) {
      throw backupError(
        BACKUP_ERROR.DUPLICATE_HABIT_ID,
        `El identificador de hábito "${habit.id}" está duplicado.`,
      );
    }
    if (typeof habit.name !== 'string') {
      throw backupError(
        BACKUP_ERROR.INVALID_HABIT,
        `El hábito "${habit.id}" no tiene un nombre de texto.`,
      );
    }
    if (!isValidCivilDate(habit.createdAt)) {
      throw backupError(
        BACKUP_ERROR.INVALID_HABIT,
        `El hábito "${habit.id}" tiene una fecha de creación no válida.`,
      );
    }
    if (habit.createdAt > today) {
      throw backupError(
        BACKUP_ERROR.INVALID_HABIT,
        `El hábito "${habit.id}" tiene una fecha de creación futura.`,
      );
    }
    if (!Array.isArray(habit.archivePeriods)) {
      throw backupError(
        BACKUP_ERROR.INVALID_HABIT,
        `El hábito "${habit.id}" debe tener un array de periodos de archivo.`,
      );
    }

    validateArchivePeriods(habit.archivePeriods, habit.id);
    habitsById.set(habit.id, habit);
  }

  for (const habit of habits) {
    validateImportedName(habit, habits);
  }

  return habitsById;
}

function validateImportedCompletions(completions, habitsById, today) {
  const entries = Object.entries(completions);
  let total = 0;

  for (const [habitId, marks] of entries) {
    if (!habitsById.has(habitId)) {
      throw backupError(
        BACKUP_ERROR.UNKNOWN_HABIT,
        `Hay marcas para un hábito inexistente: "${habitId}".`,
      );
    }
    if (!Array.isArray(marks)) {
      throw backupError(
        BACKUP_ERROR.INVALID_COMPLETION,
        `Las marcas del hábito "${habitId}" deben ser un array.`,
      );
    }
    total += marks.length;
  }

  if (total > MAX_BACKUP_COMPLETIONS) {
    throw backupError(
      BACKUP_ERROR.TOO_MANY_COMPLETIONS,
      `El backup supera el máximo de ${MAX_BACKUP_COMPLETIONS} marcas.`,
    );
  }

  for (const [habitId, marks] of entries) {
    const habit = habitsById.get(habitId);
    const seen = new Set();
    let previous = null;

    for (const mark of marks) {
      if (typeof mark !== 'string' || !isValidCivilDate(mark)) {
        throw backupError(
          BACKUP_ERROR.INVALID_COMPLETION,
          `El hábito "${habitId}" tiene una marca con fecha no válida.`,
        );
      }
      if (seen.has(mark)) {
        throw backupError(
          BACKUP_ERROR.DUPLICATE_COMPLETION,
          `El hábito "${habitId}" tiene la marca duplicada "${mark}".`,
        );
      }
      if (previous !== null && mark < previous) {
        throw backupError(
          BACKUP_ERROR.INVALID_COMPLETION,
          `Las marcas del hábito "${habitId}" deben estar ordenadas.`,
        );
      }
      if (mark > today) {
        throw backupError(
          BACKUP_ERROR.FUTURE_COMPLETION,
          `El hábito "${habitId}" tiene una marca futura: "${mark}".`,
        );
      }
      if (mark < habit.createdAt) {
        throw backupError(
          BACKUP_ERROR.INVALID_COMPLETION,
          `El hábito "${habitId}" tiene una marca anterior a su creación.`,
        );
      }
      if (isInArchivePeriod(habit, mark)) {
        throw backupError(
          BACKUP_ERROR.COMPLETION_IN_ARCHIVE,
          `El hábito "${habitId}" tiene una marca dentro de un periodo archivado: "${mark}".`,
        );
      }

      seen.add(mark);
      previous = mark;
    }
  }
}

/**
 * Create the export envelope with the full app state (RF-23).
 *
 * @param {object} state App state to export.
 * @param {{ exportedAt?: string }} [options] Export date in ISO format.
 * @returns {{ app: string, version: number, exportedAt: string, state: object }}
 *   Versioned backup envelope.
 */
export function createBackupEnvelope(state, { exportedAt = new Date().toISOString() } = {}) {
  requireStateShape(state);
  if (!isIsoTimestamp(exportedAt)) {
    throw new TypeError('exportedAt must be an ISO timestamp');
  }

  return {
    app: BACKUP_APP_ID,
    version: BACKUP_FORMAT_VERSION,
    exportedAt,
    state,
  };
}

/**
 * Serialize an export envelope as pretty JSON.
 *
 * @param {object} envelope Backup envelope.
 * @returns {string} JSON text ready to download.
 */
export function serializeBackup(envelope) {
  if (!isPlainObject(envelope)) {
    throw new TypeError('envelope must be an object');
  }
  return JSON.stringify(envelope, null, 2);
}

/**
 * Parse a backup file and validate the envelope structure (RF-24).
 *
 * @param {string} text Raw backup file contents.
 * @returns {object} Parsed and structurally valid envelope.
 * @throws {Error & { code: string }} When the file is too large or malformed.
 */
export function parseBackup(text) {
  if (typeof text !== 'string') {
    throw new TypeError('backup must be a string');
  }
  if (utf8ByteLength(text) > MAX_BACKUP_BYTES) {
    throw backupError(
      BACKUP_ERROR.FILE_TOO_LARGE,
      `El archivo supera el máximo de ${MAX_BACKUP_BYTES / (1024 * 1024)} MB.`,
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw backupError(BACKUP_ERROR.INVALID_JSON, 'El archivo no contiene JSON válido.');
  }

  return requireEnvelope(parsed);
}

/**
 * Validate every invariant of an imported state (RF-24).
 *
 * @param {object} state State extracted from a backup envelope.
 * @param {{ today?: string }} [options] Current civil date for future checks.
 * @returns {object} The same state when it is valid.
 * @throws {Error & { code: string }} With a specific reason when invalid.
 */
export function validateBackupState(state, { today = todayLocal() } = {}) {
  if (!isValidCivilDate(today)) {
    throw new RangeError(`Invalid civil date: ${String(today)}`);
  }

  requireStateShape(state);
  const habitsById = validateImportedHabits(state.habits, today);
  validateImportedCompletions(state.completions, habitsById, today);

  return state;
}

/**
 * Parse and fully validate a backup, returning the state to replace (RF-24).
 *
 * @param {string} text Raw backup file contents.
 * @param {{ today?: string }} [options] Current civil date for future checks.
 * @returns {object} Validated state ready to persist.
 */
export function importBackup(text, { today = todayLocal() } = {}) {
  const envelope = parseBackup(text);
  return validateBackupState(envelope.state, { today });
}
