import { describe, expect, it } from 'vitest';
import {
  STORAGE_KEY,
  clearStoredState,
  createEmptyState,
  loadStoredState,
  saveStoredState,
} from '../../src/data/storage.js';
import { createBlockedStorage, createFakeStorage, quotaError } from './support/fake-storage.js';

const UPDATED_AT = '2026-12-09T10:00:00.000Z';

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

const validState = () =>
  makeState(
    [makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-12-03', to: '2026-12-04' }] })],
    { a: ['2026-12-01', '2026-12-02'] },
  );

describe('T27 · carga, guardado y borrado', () => {
  it('usa la clave habits-sdd:v1', () => {
    expect(STORAGE_KEY).toBe('habits-sdd:v1');
  });

  it('devuelve vacío cuando no hay datos', () => {
    expect(loadStoredState(createFakeStorage())).toEqual({ status: 'empty' });
  });

  it('guarda y vuelve a cargar el estado', () => {
    const storage = createFakeStorage();
    const state = validState();

    expect(saveStoredState(state, storage)).toEqual({ ok: true });
    expect(storage.data.has(STORAGE_KEY)).toBe(true);

    const loaded = loadStoredState(storage);
    expect(loaded.status).toBe('ready');
    expect(loaded.state).toEqual(state);
    expect(loaded.raw).toBe(JSON.stringify(state));
  });

  it('sobrescribe el documento anterior', () => {
    const storage = createFakeStorage();
    saveStoredState(validState(), storage);
    const next = { ...validState(), revision: 4 };

    saveStoredState(next, storage);

    expect(loadStoredState(storage).state).toEqual(next);
  });

  it('borra el documento', () => {
    const storage = createFakeStorage();
    saveStoredState(validState(), storage);

    expect(clearStoredState(storage)).toEqual({ ok: true });
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
    expect(loadStoredState(storage)).toEqual({ status: 'empty' });
  });

  it('crea un estado vacío con la revisión 0', () => {
    expect(createEmptyState(UPDATED_AT)).toEqual({
      schemaVersion: 1,
      revision: 0,
      updatedAt: UPDATED_AT,
      habits: [],
      completions: {},
    });
  });

  it('trata un storage ausente como no disponible', () => {
    expect(loadStoredState(null)).toEqual({ status: 'unavailable' });
    expect(saveStoredState(validState(), null)).toEqual({ ok: false, reason: 'unavailable' });
    expect(clearStoredState(null)).toEqual({ ok: false, reason: 'unavailable' });
  });
});

describe('T28 · corrupción, indisponibilidad y cuota', () => {
  it('detecta JSON corrupto y conserva el contenido crudo', () => {
    const storage = createFakeStorage();
    storage.data.set(STORAGE_KEY, '{');

    expect(loadStoredState(storage)).toEqual({
      status: 'corrupt',
      raw: '{',
      reason: 'INVALID_JSON',
    });
    expect(storage.data.get(STORAGE_KEY)).toBe('{');
  });

  it('detecta un estado válido como JSON pero inválido como documento', () => {
    const storage = createFakeStorage();
    storage.data.set(STORAGE_KEY, JSON.stringify({ habits: [] }));

    const loaded = loadStoredState(storage);

    expect(loaded.status).toBe('corrupt');
    expect(loaded.raw).toBe(JSON.stringify({ habits: [] }));
    expect(loaded.reason).toBe('INVALID_STATE');
  });

  it('acepta marcas posteriores a hoy por un retroceso de reloj', () => {
    const storage = createFakeStorage();
    const state = makeState([makeHabit('a', 'Leer')], { a: ['2026-12-20'] });
    storage.data.set(STORAGE_KEY, JSON.stringify(state));

    expect(loadStoredState(storage)).toEqual({
      status: 'ready',
      state,
      raw: JSON.stringify(state),
    });
  });

  it('distingue cuota de indisponibilidad al guardar', () => {
    const storage = createFakeStorage();
    storage.failNextWrite(quotaError());

    expect(saveStoredState(validState(), storage)).toEqual({ ok: false, reason: 'quota' });

    storage.failNextWrite(new Error('blocked'));
    expect(saveStoredState(validState(), storage)).toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });

  it('trata un storage bloqueado como no disponible', () => {
    const storage = createBlockedStorage();

    expect(loadStoredState(storage)).toEqual({ status: 'unavailable' });
    expect(saveStoredState(validState(), storage)).toEqual({
      ok: false,
      reason: 'unavailable',
    });
    expect(clearStoredState(storage)).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('no borra ni reescribe los datos ilegibles al cargarlos', () => {
    const storage = createFakeStorage();
    storage.data.set(STORAGE_KEY, 'no-json');

    loadStoredState(storage);

    expect(storage.data.get(STORAGE_KEY)).toBe('no-json');
  });
});
