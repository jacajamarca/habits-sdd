import { describe, expect, it, vi } from 'vitest';
import { createBackupEnvelope, serializeBackup } from '../../src/domain/backup.js';
import { STORE_ERROR, STORE_STATUS, createStore } from '../../src/data/store.js';
import { STORAGE_KEY } from '../../src/data/storage.js';
import { createBlockedStorage, createFakeStorage, quotaError } from './support/fake-storage.js';

const TODAY = '2026-12-09';
const UPDATED_AT = '2026-12-09T10:00:00.000Z';

const clockAt =
  (day = 9) =>
  () =>
    new Date(2026, 11, day, 12, 0, 0);

const idSequence = (prefix = 'h') => {
  let index = 0;
  return () => {
    index += 1;
    return `${prefix}-${index}`;
  };
};

const makeHabit = (id, name, extras = {}) => ({
  id,
  name,
  createdAt: '2026-12-01',
  archivePeriods: [],
  ...extras,
});

const makeState = (habits = [], completions = {}) => ({
  schemaVersion: 1,
  revision: 3,
  updatedAt: UPDATED_AT,
  habits,
  completions,
});

const createTestStore = ({
  storage = createFakeStorage(),
  clock = clockAt(9),
  generateId = idSequence(),
} = {}) => createStore({ storage, clock, generateId });

const storedRaw = (storage) => storage.data.get(STORAGE_KEY);

describe('T30 · store: carga, estado y acciones básicas', () => {
  it('arranca vacío sin escribir en almacenamiento', () => {
    const storage = createFakeStorage();
    const store = createTestStore({ storage });
    const snapshot = store.getSnapshot();

    expect(snapshot.status).toBe(STORE_STATUS.EMPTY);
    expect(snapshot.state).toEqual({
      schemaVersion: 1,
      revision: 0,
      updatedAt: new Date(2026, 11, 9, 12, 0, 0).toISOString(),
      habits: [],
      completions: {},
    });
    expect(snapshot.dirty).toBe(false);
    expect(snapshot.today).toBe(TODAY);
    expect(snapshot.rawBackup).toBeNull();
    expect(snapshot.storageError).toBeNull();
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
  });

  it('arranca listo con datos válidos', () => {
    const storage = createFakeStorage();
    const state = makeState([makeHabit('a', 'Leer')], { a: ['2026-12-01'] });
    storage.data.set(STORAGE_KEY, JSON.stringify(state));

    const snapshot = createTestStore({ storage }).getSnapshot();

    expect(snapshot.status).toBe(STORE_STATUS.READY);
    expect(snapshot.state).toEqual(state);
    expect(snapshot.dirty).toBe(false);
  });

  it('arranca en corrupción conservando el contenido crudo', () => {
    const storage = createFakeStorage();
    storage.data.set(STORAGE_KEY, '{');

    const snapshot = createTestStore({ storage }).getSnapshot();

    expect(snapshot.status).toBe(STORE_STATUS.CORRUPT);
    expect(snapshot.state).toBeNull();
    expect(snapshot.rawBackup).toBe('{');
    expect(snapshot.dirty).toBe(false);
  });

  it('arranca no disponible y permite operar en memoria', () => {
    const storage = createBlockedStorage();
    const store = createTestStore({ storage });

    expect(store.getSnapshot().status).toBe(STORE_STATUS.UNAVAILABLE);
    expect(store.getSnapshot().state.habits).toEqual([]);
    expect(store.getSnapshot().storageError).toBe('unavailable');

    const created = store.createHabit('Leer');

    expect(created.status).toBe(STORE_STATUS.UNAVAILABLE);
    expect(created.dirty).toBe(true);
    expect(created.state.habits[0].name).toBe('Leer');
  });

  it('crea y persiste con revisión incremental', () => {
    const storage = createFakeStorage();
    const store = createTestStore({ storage, generateId: idSequence('habit') });

    const snapshot = store.createHabit('  Leer  ');

    expect(snapshot.status).toBe(STORE_STATUS.READY);
    expect(snapshot.dirty).toBe(false);
    expect(snapshot.state.habits).toEqual([
      { id: 'habit-1', name: 'Leer', createdAt: TODAY, archivePeriods: [] },
    ]);
    expect(snapshot.state.completions).toEqual({ 'habit-1': [] });
    expect(snapshot.state.revision).toBe(1);
    expect(storage.readState()).toEqual(snapshot.state);
  });

  it('marca, desmarca y persiste; una recarga recupera el estado', () => {
    const storage = createFakeStorage();
    const store = createTestStore({ storage });
    const id = store.createHabit('Leer').state.habits[0].id;

    const marked = store.markHabit(id);

    expect(marked.state.completions[id]).toEqual([TODAY]);
    expect(storage.readState()).toEqual(marked.state);

    const reloaded = createTestStore({ storage });
    expect(reloaded.getSnapshot().status).toBe(STORE_STATUS.READY);
    expect(reloaded.getSnapshot().state.completions[id]).toEqual([TODAY]);

    const unmarked = reloaded.unmarkHabit(id);
    expect(unmarked.state.completions[id]).toEqual([]);
    expect(storage.readState()).toEqual(unmarked.state);
  });

  it('aplica renombrar, archivar, desarchivar, reordenar y eliminar', () => {
    const storage = createFakeStorage();
    const store = createTestStore({ storage, generateId: idSequence('h') });
    const first = store.createHabit('Leer').state.habits[0].id;
    const second = store.createHabit('Correr').state.habits[0].id;

    expect(store.getSnapshot().state.habits.map((habit) => habit.id)).toEqual([second, first]);

    const renamed = store.renameHabit(first, 'Leer mejor');
    expect(renamed.state.habits.find((habit) => habit.id === first).name).toBe('Leer mejor');

    const archived = store.archiveHabit(first);
    expect(archived.state.habits.find((habit) => habit.id === first).archivePeriods).toEqual([
      { from: '2026-12-10', to: null },
    ]);

    const unarchived = store.unarchiveHabit(first);
    expect(unarchived.state.habits.map((habit) => habit.id)).toEqual([second, first]);

    const moved = store.moveHabit(first, 'up');
    expect(moved.state.habits.map((habit) => habit.id)).toEqual([first, second]);

    const deleted = store.deleteHabit(second);
    expect(deleted.state.habits.map((habit) => habit.id)).toEqual([first]);
    expect(deleted.state.completions[second]).toBeUndefined();
    expect(storage.readState()).toEqual(deleted.state);
  });

  it('notifica a los suscriptores y permite darse de baja', () => {
    const store = createTestStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.createHabit('Leer');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].status).toBe(STORE_STATUS.READY);

    unsubscribe();
    store.createHabit('Correr');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('expone las métricas del hábito para la fecha actual', () => {
    const store = createTestStore();
    const id = store.createHabit('Leer').state.habits[0].id;

    expect(store.getHabitMetrics(id)).toMatchObject({
      isArchived: false,
      currentStreak: 0,
      bestStreak: 0,
      totalCompletions: 0,
      todayStatus: 'pending',
    });

    store.markHabit(id);
    expect(store.getHabitMetrics(id)).toMatchObject({
      currentStreak: 1,
      bestStreak: 1,
      totalCompletions: 1,
      todayStatus: 'completed',
    });
  });
});

describe('T31 · persistencia, dirty y reintento', () => {
  it('mantiene el cambio en memoria y reintenta guardar', () => {
    const storage = createFakeStorage();
    const store = createTestStore({ storage });
    const id = store.createHabit('Leer').state.habits[0].id;

    storage.failNextWrite(quotaError());
    const failed = store.markHabit(id);

    expect(failed.status).toBe(STORE_STATUS.READY);
    expect(failed.dirty).toBe(true);
    expect(failed.storageError).toBe('quota');
    expect(failed.state.completions[id]).toEqual([TODAY]);
    expect(storage.readState().completions[id]).toEqual([]);

    const retried = store.retrySave();

    expect(retried.dirty).toBe(false);
    expect(retried.storageError).toBeNull();
    expect(storage.readState().completions[id]).toEqual([TODAY]);
    expect(storage.readState()).toEqual(retried.state);
  });

  it('acumula varios cambios sin guardar y guarda el último al reintentar', () => {
    const storage = createFakeStorage();
    const store = createTestStore({ storage });
    const id = store.createHabit('Leer').state.habits[0].id;

    storage.failNextWrite(quotaError());
    store.markHabit(id);
    storage.failNextWrite(quotaError());
    const failed = store.unmarkHabit(id);

    expect(failed.dirty).toBe(true);
    expect(failed.state.completions[id]).toEqual([]);
    expect(failed.state.revision).toBe(3);

    const retried = store.retrySave();

    expect(retried.dirty).toBe(false);
    expect(storage.readState().revision).toBe(3);
    expect(storage.readState().completions[id]).toEqual([]);
  });

  it('marca no disponible si el fallo no es de cuota y se recupera al reintentar', () => {
    const storage = createFakeStorage();
    const store = createTestStore({ storage });
    const id = store.createHabit('Leer').state.habits[0].id;

    storage.failNextWrite(new Error('blocked'));
    const failed = store.markHabit(id);

    expect(failed.status).toBe(STORE_STATUS.UNAVAILABLE);
    expect(failed.dirty).toBe(true);
    expect(failed.storageError).toBe('unavailable');

    const retried = store.retrySave();

    expect(retried.status).toBe(STORE_STATUS.READY);
    expect(retried.dirty).toBe(false);
    expect(retried.state.completions[id]).toEqual([TODAY]);
  });

  it('reintenta al refrescar el día si hay cambios sin guardar', () => {
    const storage = createFakeStorage();
    const store = createTestStore({ storage });
    const id = store.createHabit('Leer').state.habits[0].id;

    storage.failNextWrite(quotaError());
    store.markHabit(id);
    expect(store.getSnapshot().dirty).toBe(true);

    const refreshed = store.refreshDay();

    expect(refreshed.dirty).toBe(false);
    expect(storage.readState().completions[id]).toEqual([TODAY]);
  });

  it('no hace nada al reintentar sin cambios pendientes', () => {
    const store = createTestStore();

    expect(store.retrySave()).toEqual(store.getSnapshot());
  });
});

describe('T32 · conflicto entre pestañas', () => {
  const setupTwoStores = () => {
    const storage = createFakeStorage();
    const storeA = createTestStore({ storage, generateId: idSequence('a') });
    const created = storeA.createHabit('Leer');
    const id = created.state.habits[0].id;
    const storeB = createTestStore({ storage, generateId: idSequence('b') });

    return { storage, storeA, storeB, id };
  };

  it('aborta la escritura si la revisión almacenada cambió', () => {
    const { storage, storeA, storeB, id } = setupTwoStores();

    storeB.renameHabit(id, 'Leer más');
    const conflict = storeA.markHabit(id);

    expect(conflict.status).toBe(STORE_STATUS.CONFLICT);
    expect(conflict.dirty).toBe(false);
    expect(conflict.state.habits[0].name).toBe('Leer');
    expect(storage.readState().revision).toBe(2);
    expect(storage.readState().completions[id]).toEqual([]);
  });

  it('bloquea escrituras mientras hay conflicto', () => {
    const { storeA, storeB, id } = setupTwoStores();
    storeB.renameHabit(id, 'Leer más');
    storeA.markHabit(id);

    let error = null;
    try {
      storeA.createHabit('Otro');
    } catch (caught) {
      error = caught;
    }

    expect(error.code).toBe(STORE_ERROR.CONFLICT);
  });

  it('recargar restaura la versión almacenada', () => {
    const { storeA, storeB, id } = setupTwoStores();
    storeB.renameHabit(id, 'Leer más');
    storeA.markHabit(id);

    const reloaded = storeA.reload();

    expect(reloaded.status).toBe(STORE_STATUS.READY);
    expect(reloaded.dirty).toBe(false);
    expect(reloaded.state.habits[0].name).toBe('Leer más');
    expect(reloaded.state.completions[id]).toEqual([]);
  });

  it('el evento externo recarga si no hay cambios locales', () => {
    const { storeA, storeB, id } = setupTwoStores();
    storeB.renameHabit(id, 'Leer más');

    const snapshot = storeA.handleExternalChange();

    expect(snapshot.status).toBe(STORE_STATUS.READY);
    expect(snapshot.state.habits[0].name).toBe('Leer más');
  });

  it('el evento externo pasa a conflicto si hay cambios locales', () => {
    const { storage, storeA, id } = setupTwoStores();

    storage.failNextWrite(quotaError());
    storeA.markHabit(id);
    expect(storeA.getSnapshot().dirty).toBe(true);

    const snapshot = storeA.handleExternalChange();

    expect(snapshot.status).toBe(STORE_STATUS.CONFLICT);
    expect(snapshot.dirty).toBe(true);
  });
});

describe('T33 · importación, reinicio y recuperación', () => {
  const importText = () => {
    const state = makeState([makeHabit('imported', 'Importado')], {
      imported: ['2026-12-01'],
    });
    return {
      state,
      text: serializeBackup(createBackupEnvelope(state, { exportedAt: UPDATED_AT })),
    };
  };

  it('bloquea mutaciones normales con datos corruptos y no los sobrescribe', () => {
    const storage = createFakeStorage();
    storage.data.set(STORAGE_KEY, '{');
    const store = createTestStore({ storage });

    let error = null;
    try {
      store.createHabit('Leer');
    } catch (caught) {
      error = caught;
    }

    expect(error.code).toBe(STORE_ERROR.CORRUPT);
    expect(store.getSnapshot().status).toBe(STORE_STATUS.CORRUPT);
    expect(storedRaw(storage)).toBe('{');
  });

  it('importa un backup válido desde corrupción', () => {
    const storage = createFakeStorage();
    storage.data.set(STORAGE_KEY, '{');
    const store = createTestStore({ storage });
    const { state, text } = importText();

    const snapshot = store.importData(text);

    expect(snapshot.status).toBe(STORE_STATUS.READY);
    expect(snapshot.state.habits).toEqual(state.habits);
    expect(snapshot.state.completions).toEqual(state.completions);
    expect(snapshot.state.revision).toBe(state.revision + 1);
    expect(snapshot.rawBackup).toBeNull();
    expect(storage.readState()).toEqual(snapshot.state);
  });

  it('mantiene la corrupción si el backup importado no es válido', () => {
    const storage = createFakeStorage();
    storage.data.set(STORAGE_KEY, '{');
    const store = createTestStore({ storage });

    expect(() => store.importData('{')).toThrow();

    expect(store.getSnapshot().status).toBe(STORE_STATUS.CORRUPT);
    expect(storedRaw(storage)).toBe('{');
  });

  it('reinicia los datos desde corrupción', () => {
    const storage = createFakeStorage();
    storage.data.set(STORAGE_KEY, '{');
    const store = createTestStore({ storage });

    const snapshot = store.resetData();

    expect(snapshot.status).toBe(STORE_STATUS.EMPTY);
    expect(snapshot.state.habits).toEqual([]);
    expect(snapshot.state.completions).toEqual({});
    expect(snapshot.rawBackup).toBeNull();
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
  });

  it('reinicia los datos desde un estado válido', () => {
    const storage = createFakeStorage();
    const store = createTestStore({ storage });
    store.createHabit('Leer');

    const snapshot = store.resetData();

    expect(snapshot.status).toBe(STORE_STATUS.EMPTY);
    expect(snapshot.state.habits).toEqual([]);
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
  });
});

describe('T34 · refrescar el día en el store', () => {
  it('recalcula la fecha y las métricas sin recargar', () => {
    let now = new Date(2026, 11, 9, 12, 0, 0);
    const storage = createFakeStorage();
    const store = createStore({ storage, clock: () => now, generateId: idSequence() });
    const id = store.createHabit('Leer').state.habits[0].id;
    store.markHabit(id);

    expect(store.getSnapshot().today).toBe(TODAY);
    expect(store.getHabitMetrics(id)).toMatchObject({
      currentStreak: 1,
      todayStatus: 'completed',
      totalCompletions: 1,
    });

    now = new Date(2026, 11, 10, 12, 0, 0);
    const nextDay = store.refreshDay();

    expect(nextDay.today).toBe('2026-12-10');
    expect(store.getHabitMetrics(id)).toMatchObject({
      currentStreak: 1,
      todayStatus: 'pending',
    });

    now = new Date(2026, 11, 11, 12, 0, 0);
    store.refreshDay();

    expect(store.getHabitMetrics(id)).toMatchObject({
      currentStreak: 0,
      todayStatus: 'pending',
    });
  });

  it('permite marcar el nuevo día tras refrescar', () => {
    let now = new Date(2026, 11, 9, 12, 0, 0);
    const store = createStore({
      storage: createFakeStorage(),
      clock: () => now,
      generateId: idSequence(),
    });
    const id = store.createHabit('Leer').state.habits[0].id;
    store.markHabit(id);

    now = new Date(2026, 11, 10, 12, 0, 0);
    store.refreshDay();
    const snapshot = store.markHabit(id);

    expect(snapshot.state.completions[id]).toEqual(['2026-12-09', '2026-12-10']);
    expect(store.getHabitMetrics(id)).toMatchObject({
      currentStreak: 2,
      todayStatus: 'completed',
    });
  });
});
