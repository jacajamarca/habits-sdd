/**
 * Habit domain: name validation, creation, rename, mark/unmark, archive,
 * reorder and delete. Functions are pure: they receive the app state and
 * return a new state without mutating the input.
 */

import { addDays, isValidCivilDate } from './dates.js';

/** Maximum habit name length in Unicode code points (RF-01). */
export const MAX_HABIT_NAME_LENGTH = 60;

/** Stable error codes so the UI can map specific messages (RF-10). */
export const HABIT_ERROR = Object.freeze({
  INVALID_NAME: 'INVALID_NAME',
  EMPTY_NAME: 'EMPTY_NAME',
  NAME_TOO_LONG: 'NAME_TOO_LONG',
  CONTROL_CHARACTERS: 'CONTROL_CHARACTERS',
  DUPLICATE_NAME: 'DUPLICATE_NAME',
  INVALID_ID: 'INVALID_ID',
  DUPLICATE_ID: 'DUPLICATE_ID',
  HABIT_NOT_FOUND: 'HABIT_NOT_FOUND',
  NOT_TODAY: 'NOT_TODAY',
  BEFORE_CREATION: 'BEFORE_CREATION',
  HABIT_ARCHIVED: 'HABIT_ARCHIVED',
  HABIT_ALREADY_ARCHIVED: 'HABIT_ALREADY_ARCHIVED',
  HABIT_NOT_ARCHIVED: 'HABIT_NOT_ARCHIVED',
});

// Control characters: C0, DEL and C1.
const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001F\u007F-\u009F]/;

// Whitespace runs collapse to a single space after trimming.
const WHITESPACE_RUN_PATTERN = /\s+/g;

function habitError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function requireState(state) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('state must be an object');
  }
  if (!Array.isArray(state.habits)) {
    throw new TypeError('state.habits must be an array');
  }
  if (
    state.completions === null ||
    typeof state.completions !== 'object' ||
    Array.isArray(state.completions)
  ) {
    throw new TypeError('state.completions must be an object');
  }
  return state;
}

function requireHabitId(habitId) {
  if (typeof habitId !== 'string' || habitId.trim() === '') {
    throw habitError(HABIT_ERROR.INVALID_ID, 'El identificador del hábito no es válido.');
  }
  return habitId;
}

function requireCivilDate(value) {
  if (!isValidCivilDate(value)) {
    throw new RangeError(`Invalid civil date: ${String(value)}`);
  }
  return value;
}

function findHabit(state, habitId) {
  const habit = state.habits.find((candidate) => candidate.id === habitId);
  if (habit === undefined) {
    throw habitError(HABIT_ERROR.HABIT_NOT_FOUND, 'El hábito no existe.');
  }
  return habit;
}

function isArchivedHabit(habit) {
  return habit.archivePeriods.some((period) => period.to === null);
}

function requireActiveHabit(habit) {
  if (isArchivedHabit(habit)) {
    throw habitError(HABIT_ERROR.HABIT_ARCHIVED, 'No puedes modificar un hábito archivado.');
  }
  return habit;
}

function requireTodayAction(habit, date, today) {
  if (date !== today) {
    throw habitError(HABIT_ERROR.NOT_TODAY, 'Solo puedes marcar o desmarcar el día actual.');
  }
  if (date < habit.createdAt) {
    throw habitError(
      HABIT_ERROR.BEFORE_CREATION,
      'No puedes marcar un día anterior a la creación del hábito.',
    );
  }
  return date;
}

function marksFor(state, habitId) {
  return state.completions[habitId] ?? [];
}

/**
 * Normalize a habit name: NFC, trimmed and with collapsed internal whitespace.
 *
 * @param {string} name Raw name.
 * @returns {string} Normalized name, possibly empty.
 * @throws {TypeError} When `name` is not a string.
 */
export function normalizeHabitName(name) {
  if (typeof name !== 'string') {
    throw new TypeError('name must be a string');
  }
  return name.normalize('NFC').trim().replace(WHITESPACE_RUN_PATTERN, ' ');
}

/**
 * Validate and normalize a habit name against every existing habit, including
 * archived ones (RF-01, RF-02, RF-10).
 *
 * @param {unknown} name Raw name.
 * @param {object[]} habits All habits, active and archived.
 * @param {{ excludeHabitId?: string }} [options] Habit ignored for uniqueness
 *   when renaming.
 * @returns {string} The normalized, valid name.
 * @throws {Error & { code: string }} With a specific code per invalid case.
 */
export function validateHabitName(name, habits, { excludeHabitId } = {}) {
  if (!Array.isArray(habits)) {
    throw new TypeError('habits must be an array');
  }
  if (typeof name !== 'string') {
    throw habitError(HABIT_ERROR.INVALID_NAME, 'El nombre debe ser texto.');
  }

  const unicodeName = name.normalize('NFC');
  if (CONTROL_CHARACTER_PATTERN.test(unicodeName)) {
    throw habitError(
      HABIT_ERROR.CONTROL_CHARACTERS,
      'El nombre no puede contener caracteres de control.',
    );
  }

  const normalized = normalizeHabitName(unicodeName);
  if (normalized === '') {
    throw habitError(HABIT_ERROR.EMPTY_NAME, 'El nombre no puede estar vacío.');
  }
  if ([...normalized].length > MAX_HABIT_NAME_LENGTH) {
    throw habitError(
      HABIT_ERROR.NAME_TOO_LONG,
      `El nombre no puede superar los ${MAX_HABIT_NAME_LENGTH} caracteres.`,
    );
  }

  const comparable = normalized.toLowerCase();
  const duplicated = habits.some(
    (habit) => habit.id !== excludeHabitId && habit.name.toLowerCase() === comparable,
  );
  if (duplicated) {
    throw habitError(HABIT_ERROR.DUPLICATE_NAME, 'Ya existe un hábito con ese nombre.');
  }

  return normalized;
}

/**
 * Create a habit at the top of the list with an empty history (RF-01, RF-07).
 *
 * @param {object} state App state with `habits` and `completions`.
 * @param {{ id: string, name: string, today: string }} input New habit data.
 * @returns {object} New state with the habit prepended.
 */
export function createHabit(state, { id, name, today }) {
  requireState(state);
  requireHabitId(id);
  requireCivilDate(today);

  if (state.habits.some((habit) => habit.id === id)) {
    throw habitError(HABIT_ERROR.DUPLICATE_ID, 'Ya existe un hábito con ese identificador.');
  }

  const normalized = validateHabitName(name, state.habits);
  const habit = { id, name: normalized, createdAt: today, archivePeriods: [] };

  return {
    ...state,
    habits: [habit, ...state.habits],
    completions: { ...state.completions, [id]: [] },
  };
}

/**
 * Rename a habit keeping its history and archive periods (RF-02).
 *
 * @param {object} state App state.
 * @param {{ habitId: string, name: string }} input Rename data.
 * @returns {object} New state with the updated name.
 */
export function renameHabit(state, { habitId, name }) {
  requireState(state);
  requireHabitId(habitId);

  findHabit(state, habitId);
  const normalized = validateHabitName(name, state.habits, { excludeHabitId: habitId });

  return {
    ...state,
    habits: state.habits.map((candidate) =>
      candidate.id === habitId ? { ...candidate, name: normalized } : candidate,
    ),
  };
}

/**
 * Mark today as completed, once, without duplicates (RF-11, RF-13).
 *
 * @param {object} state App state.
 * @param {{ habitId: string, today: string, date?: string }} input Mark data.
 * @returns {object} New state with today marked.
 */
export function markHabit(state, { habitId, today, date = today }) {
  requireState(state);
  requireHabitId(habitId);
  requireCivilDate(today);
  requireCivilDate(date);

  const habit = findHabit(state, habitId);
  requireTodayAction(habit, date, today);
  requireActiveHabit(habit);

  const marks = new Set(marksFor(state, habitId));
  marks.add(date);

  return {
    ...state,
    completions: { ...state.completions, [habitId]: [...marks].sort() },
  };
}

/**
 * Remove today's completion when it exists (RF-12, RF-13).
 *
 * @param {object} state App state.
 * @param {{ habitId: string, today: string, date?: string }} input Unmark data.
 * @returns {object} New state without today's mark.
 */
export function unmarkHabit(state, { habitId, today, date = today }) {
  requireState(state);
  requireHabitId(habitId);
  requireCivilDate(today);
  requireCivilDate(date);

  const habit = findHabit(state, habitId);
  requireTodayAction(habit, date, today);
  requireActiveHabit(habit);

  const marks = marksFor(state, habitId).filter((mark) => mark !== date);

  return {
    ...state,
    completions: { ...state.completions, [habitId]: marks },
  };
}

/**
 * Archive a habit from tomorrow on, keeping its history (RF-03, RF-04).
 *
 * @param {object} state App state.
 * @param {{ habitId: string, today: string }} input Archive data.
 * @returns {object} New state with an open archive period from tomorrow.
 */
export function archiveHabit(state, { habitId, today }) {
  requireState(state);
  requireHabitId(habitId);
  requireCivilDate(today);

  const habit = findHabit(state, habitId);
  if (today < habit.createdAt) {
    throw habitError(
      HABIT_ERROR.BEFORE_CREATION,
      'No puedes archivar antes de la creación del hábito.',
    );
  }
  if (isArchivedHabit(habit)) {
    throw habitError(HABIT_ERROR.HABIT_ALREADY_ARCHIVED, 'El hábito ya está archivado.');
  }

  const period = { from: addDays(today, 1), to: null };

  return {
    ...state,
    habits: state.habits.map((candidate) =>
      candidate.id === habitId
        ? { ...candidate, archivePeriods: [...candidate.archivePeriods, period] }
        : candidate,
    ),
  };
}

/**
 * Unarchive a habit today, closing the open period at yesterday, and move it to
 * the end of the active list (RF-05, RF-07).
 *
 * @param {object} state App state.
 * @param {{ habitId: string, today: string }} input Unarchive data.
 * @returns {object} New state with the habit active at the end.
 */
export function unarchiveHabit(state, { habitId, today }) {
  requireState(state);
  requireHabitId(habitId);
  requireCivilDate(today);

  const habit = findHabit(state, habitId);
  const openIndex = habit.archivePeriods.findIndex((period) => period.to === null);
  if (openIndex === -1) {
    throw habitError(HABIT_ERROR.HABIT_NOT_ARCHIVED, 'El hábito no está archivado.');
  }

  const openPeriod = habit.archivePeriods[openIndex];
  const lastArchivedDay = addDays(today, -1);
  const archivePeriods = [...habit.archivePeriods];

  // Same day or next day closes with `to` before `from`: no archived days.
  if (lastArchivedDay < openPeriod.from) {
    archivePeriods.splice(openIndex, 1);
  } else {
    archivePeriods[openIndex] = { ...openPeriod, to: lastArchivedDay };
  }

  const updatedHabit = { ...habit, archivePeriods };
  const otherHabits = state.habits.filter((candidate) => candidate.id !== habitId);

  return { ...state, habits: [...otherHabits, updatedHabit] };
}

/**
 * Move an active habit one position up or down, skipping archived habits
 * (RF-07). Extremes and archived targets stay unchanged.
 *
 * @param {object} state App state.
 * @param {{ habitId: string, direction: 'up' | 'down' }} input Move data.
 * @returns {object} New state with the swapped order.
 */
export function moveHabit(state, { habitId, direction }) {
  requireState(state);
  requireHabitId(habitId);

  if (direction !== 'up' && direction !== 'down') {
    throw new TypeError("direction must be 'up' or 'down'");
  }

  const habit = findHabit(state, habitId);
  if (isArchivedHabit(habit)) return state;

  const step = direction === 'up' ? -1 : 1;
  const index = state.habits.findIndex((candidate) => candidate.id === habitId);
  let neighborIndex = index + step;

  while (
    neighborIndex >= 0 &&
    neighborIndex < state.habits.length &&
    isArchivedHabit(state.habits[neighborIndex])
  ) {
    neighborIndex += step;
  }

  if (neighborIndex < 0 || neighborIndex >= state.habits.length) return state;

  const habits = [...state.habits];
  [habits[index], habits[neighborIndex]] = [habits[neighborIndex], habits[index]];

  return { ...state, habits };
}

/**
 * Delete a habit and its full history irreversibly (RF-06).
 *
 * @param {object} state App state.
 * @param {{ habitId: string }} input Delete data.
 * @returns {object} New state without the habit or its completions.
 */
export function deleteHabit(state, { habitId }) {
  requireState(state);
  requireHabitId(habitId);

  findHabit(state, habitId);

  const completions = { ...state.completions };
  delete completions[habitId];

  return {
    ...state,
    habits: state.habits.filter((habit) => habit.id !== habitId),
    completions,
  };
}
