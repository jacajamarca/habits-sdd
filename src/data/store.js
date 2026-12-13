/**
 * Store: single source of truth for the app state. It wires domain actions to
 * persistence, tracks the persisted revision, keeps unsaved changes in memory
 * and exposes explicit recovery operations for corruption and conflicts.
 */

import { importBackup as importBackupData } from '../domain/backup.js';
import { todayLocal } from '../domain/dates.js';
import {
  archiveHabit as archiveHabitData,
  createHabit as createHabitData,
  deleteHabit as deleteHabitData,
  markHabit as markHabitData,
  moveHabit as moveHabitData,
  renameHabit as renameHabitData,
  unarchiveHabit as unarchiveHabitData,
  unmarkHabit as unmarkHabitData,
} from '../domain/habits.js';
import { getHabitMetrics as selectHabitMetrics } from '../domain/streak.js';
import { clearStoredState, createEmptyState, loadStoredState, saveStoredState } from './storage.js';

/** Store lifecycle states. */
export const STORE_STATUS = Object.freeze({
  READY: 'ready',
  EMPTY: 'empty',
  CORRUPT: 'corrupt',
  UNAVAILABLE: 'unavailable',
  CONFLICT: 'conflict',
});

/** Store error codes for blocked operations. */
export const STORE_ERROR = Object.freeze({
  CORRUPT: 'STORE_CORRUPT',
  CONFLICT: 'STORE_CONFLICT',
  NOT_WRITABLE: 'STORE_NOT_WRITABLE',
});

function storeError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

/**
 * Create the app store.
 *
 * @param {{
 *   storage?: Storage | null,
 *   clock?: () => Date,
 *   generateId?: () => string,
 * }} [options] Dependencies; all are injectable for deterministic tests.
 * @returns {object} Store API.
 */
export function createStore({
  storage,
  clock = () => new Date(),
  generateId = () => crypto.randomUUID(),
} = {}) {
  let storedRevision = 0;
  let appState = null;
  let status = STORE_STATUS.EMPTY;
  let dirty = false;
  let rawBackup = null;
  let storageError = null;
  let today = todayLocal(clock());

  const startupNow = clock();
  const initial = loadStoredState(storage);

  if (initial.status === 'ready') {
    appState = initial.state;
    storedRevision = initial.state.revision;
    status = STORE_STATUS.READY;
  } else if (initial.status === 'empty') {
    appState = createEmptyState(startupNow.toISOString());
    status = STORE_STATUS.EMPTY;
  } else if (initial.status === 'corrupt') {
    status = STORE_STATUS.CORRUPT;
    rawBackup = initial.raw;
  } else {
    appState = createEmptyState(startupNow.toISOString());
    status = STORE_STATUS.UNAVAILABLE;
    storageError = 'unavailable';
  }

  const listeners = new Set();

  const snapshot = () => ({
    status,
    state: appState,
    dirty,
    today,
    rawBackup,
    storageError,
  });

  function emit() {
    const current = snapshot();
    for (const listener of listeners) listener(current);
  }

  function assertWritable() {
    if (status === STORE_STATUS.CORRUPT) {
      throw storeError(
        STORE_ERROR.CORRUPT,
        'Los datos guardados no se pueden leer. Importa un backup o reinicia los datos.',
      );
    }
    if (status === STORE_STATUS.CONFLICT) {
      throw storeError(
        STORE_ERROR.CONFLICT,
        'Otra pestaña ha cambiado los datos. Recarga o exporta antes de continuar.',
      );
    }
    if (appState === null) {
      throw storeError(STORE_ERROR.NOT_WRITABLE, 'El estado no está disponible.');
    }
  }

  function assertNotConflict() {
    if (status === STORE_STATUS.CONFLICT) {
      throw storeError(
        STORE_ERROR.CONFLICT,
        'Otra pestaña ha cambiado los datos. Recarga o exporta antes de continuar.',
      );
    }
  }

  function persist(nextState, { overwriteCorrupt = false } = {}) {
    const check = loadStoredState(storage);

    if (check.status === 'corrupt' && !overwriteCorrupt) {
      status = STORE_STATUS.CORRUPT;
      rawBackup = check.raw;
      dirty = false;
      storageError = null;
      return 'corrupt';
    }

    if (check.status === 'unavailable') {
      appState = nextState;
      dirty = true;
      storageError = 'unavailable';
      status = STORE_STATUS.UNAVAILABLE;
      return 'failed';
    }

    const storedStateRevision = check.status === 'ready' ? check.state.revision : 0;
    if (storedStateRevision !== storedRevision) {
      status = STORE_STATUS.CONFLICT;
      dirty = false;
      storageError = null;
      return 'conflict';
    }

    const result = saveStoredState(nextState, storage);
    if (result.ok) {
      appState = nextState;
      storedRevision = nextState.revision;
      status = STORE_STATUS.READY;
      dirty = false;
      rawBackup = null;
      storageError = null;
      return 'saved';
    }

    appState = nextState;
    dirty = true;
    storageError = result.reason;
    if (result.reason === 'unavailable') status = STORE_STATUS.UNAVAILABLE;
    return 'failed';
  }

  function commit(transform) {
    assertWritable();

    const now = clock();
    const currentToday = todayLocal(now);
    today = currentToday;

    const draft = transform(appState, currentToday);
    const nextState = {
      ...draft,
      revision: appState.revision + 1,
      updatedAt: now.toISOString(),
    };

    persist(nextState);
    emit();
    return snapshot();
  }

  function createHabit(name) {
    const id = generateId();
    return commit((state, currentToday) =>
      createHabitData(state, { id, name, today: currentToday }),
    );
  }

  function renameHabit(habitId, name) {
    return commit((state) => renameHabitData(state, { habitId, name }));
  }

  function markHabit(habitId) {
    return commit((state, currentToday) => markHabitData(state, { habitId, today: currentToday }));
  }

  function unmarkHabit(habitId) {
    return commit((state, currentToday) =>
      unmarkHabitData(state, { habitId, today: currentToday }),
    );
  }

  function archiveHabit(habitId) {
    return commit((state, currentToday) =>
      archiveHabitData(state, { habitId, today: currentToday }),
    );
  }

  function unarchiveHabit(habitId) {
    return commit((state, currentToday) =>
      unarchiveHabitData(state, { habitId, today: currentToday }),
    );
  }

  function moveHabit(habitId, direction) {
    return commit((state) => moveHabitData(state, { habitId, direction }));
  }

  function deleteHabit(habitId) {
    return commit((state) => deleteHabitData(state, { habitId }));
  }

  function retrySave() {
    assertWritable();
    if (!dirty || appState === null) return snapshot();

    today = todayLocal(clock());
    persist(appState);
    emit();
    return snapshot();
  }

  function refreshDay() {
    today = todayLocal(clock());

    if (dirty && status !== STORE_STATUS.CORRUPT && status !== STORE_STATUS.CONFLICT) {
      persist(appState);
    }

    emit();
    return snapshot();
  }

  function reload() {
    const loaded = loadStoredState(storage);
    const now = clock();
    today = todayLocal(now);
    rawBackup = null;
    storageError = null;
    dirty = false;

    if (loaded.status === 'ready') {
      appState = loaded.state;
      storedRevision = loaded.state.revision;
      status = STORE_STATUS.READY;
    } else if (loaded.status === 'empty') {
      appState = createEmptyState(now.toISOString());
      storedRevision = 0;
      status = STORE_STATUS.EMPTY;
    } else if (loaded.status === 'corrupt') {
      appState = null;
      storedRevision = 0;
      status = STORE_STATUS.CORRUPT;
      rawBackup = loaded.raw;
    } else {
      appState = createEmptyState(now.toISOString());
      storedRevision = 0;
      status = STORE_STATUS.UNAVAILABLE;
      storageError = 'unavailable';
    }

    emit();
    return snapshot();
  }

  function handleExternalChange() {
    if (dirty) {
      status = STORE_STATUS.CONFLICT;
      emit();
      return snapshot();
    }
    return reload();
  }

  function importData(text) {
    assertNotConflict();

    const now = clock();
    const currentToday = todayLocal(now);
    const imported = importBackupData(text, { today: currentToday });
    const nextRevision = Math.max(storedRevision, imported.revision) + 1;

    today = currentToday;
    persist(
      { ...imported, revision: nextRevision, updatedAt: now.toISOString() },
      { overwriteCorrupt: true },
    );
    emit();
    return snapshot();
  }

  function resetData() {
    assertNotConflict();

    const now = clock();
    today = todayLocal(now);
    const result = clearStoredState(storage);

    appState = createEmptyState(now.toISOString());
    storedRevision = 0;
    rawBackup = null;

    if (result.ok) {
      status = STORE_STATUS.EMPTY;
      dirty = false;
      storageError = null;
    } else {
      status = STORE_STATUS.UNAVAILABLE;
      dirty = true;
      storageError = result.reason;
    }

    emit();
    return snapshot();
  }

  function getHabitMetrics(habitId) {
    if (appState === null) {
      throw storeError(STORE_ERROR.NOT_WRITABLE, 'El estado no está disponible.');
    }

    const habit = appState.habits.find((candidate) => candidate.id === habitId);
    if (habit === undefined) {
      throw storeError(STORE_ERROR.NOT_WRITABLE, 'El hábito no existe.');
    }

    return selectHabitMetrics(habit, appState.completions[habitId] ?? [], today);
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    getSnapshot: snapshot,
    subscribe,
    createHabit,
    renameHabit,
    markHabit,
    unmarkHabit,
    archiveHabit,
    unarchiveHabit,
    moveHabit,
    deleteHabit,
    retrySave,
    refreshDay,
    reload,
    handleExternalChange,
    importData,
    resetData,
    getHabitMetrics,
  };
}
