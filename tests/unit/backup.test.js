import { describe, expect, it } from 'vitest';
import {
  BACKUP_APP_ID,
  BACKUP_ERROR,
  BACKUP_FORMAT_VERSION,
  MAX_BACKUP_BYTES,
  MAX_BACKUP_COMPLETIONS,
  MAX_BACKUP_HABITS,
  createBackupEnvelope,
  importBackup,
  parseBackup,
  serializeBackup,
  validateBackupState,
} from '../../src/domain/backup.js';

const TODAY = '2026-12-09';
const UPDATED_AT = '2026-12-09T08:00:00.000Z';
const EXPORTED_AT = '2026-12-09T10:00:00.000Z';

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

const makeEnvelope = (state, overrides = {}) => ({
  app: BACKUP_APP_ID,
  version: BACKUP_FORMAT_VERSION,
  exportedAt: EXPORTED_AT,
  state,
  ...overrides,
});

const textOf = (envelope) => JSON.stringify(envelope);

const errorOf = (action) => {
  try {
    action();
  } catch (error) {
    return error;
  }
  return null;
};

const codeOf = (action) => errorOf(action)?.code ?? null;

const sampleState = () =>
  makeState(
    [
      makeHabit('a', 'Leer', {
        createdAt: '2026-12-01',
        archivePeriods: [{ from: '2026-12-03', to: '2026-12-04' }],
      }),
      makeHabit('b', 'Correr', {
        createdAt: '2026-12-02',
        archivePeriods: [{ from: '2026-12-06', to: null }],
      }),
    ],
    {
      a: ['2026-12-01', '2026-12-02', '2026-12-05'],
      b: ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'],
    },
  );

describe('T23 · sobre de exportación', () => {
  it('incluye app, versión, fecha y el estado completo', () => {
    const state = sampleState();

    const envelope = createBackupEnvelope(state, { exportedAt: EXPORTED_AT });

    expect(envelope).toEqual({
      app: 'habits-sdd',
      version: 1,
      exportedAt: EXPORTED_AT,
      state,
    });
    expect(envelope.state.revision).toBe(3);
    expect(envelope.state.updatedAt).toBe(UPDATED_AT);
    expect(envelope.state.habits[0].createdAt).toBe('2026-12-01');
    expect(envelope.state.habits[0].archivePeriods).toEqual([
      { from: '2026-12-03', to: '2026-12-04' },
    ]);
    expect(envelope.state.habits.map((habit) => habit.id)).toEqual(['a', 'b']);
  });

  it('serializa como JSON legible', () => {
    const envelope = createBackupEnvelope(sampleState(), { exportedAt: EXPORTED_AT });

    const serialized = serializeBackup(envelope);

    expect(serialized).toContain('\n');
    expect(JSON.parse(serialized)).toEqual(envelope);
  });

  it('valida la fecha de exportación y la forma del estado', () => {
    expect(() => createBackupEnvelope(sampleState(), { exportedAt: 'ayer' })).toThrow(TypeError);
    expect(codeOf(() => createBackupEnvelope({ habits: [] }))).toBe(BACKUP_ERROR.INVALID_STATE);
    expect(() => serializeBackup(null)).toThrow(TypeError);
  });
});

describe('T24 · parseo y estructura de importación', () => {
  it('parsea un sobre válido', () => {
    const envelope = makeEnvelope(sampleState());

    expect(parseBackup(textOf(envelope))).toEqual(envelope);
  });

  it('rechaza JSON inválido', () => {
    for (const text of ['', '{', 'no es json']) {
      expect(
        codeOf(() => parseBackup(text)),
        JSON.stringify(text),
      ).toBe(BACKUP_ERROR.INVALID_JSON);
    }
  });

  it('rechaza contenido que no es texto', () => {
    expect(() => parseBackup(null)).toThrow(TypeError);
    expect(() => parseBackup({})).toThrow(TypeError);
  });

  it('rechaza sobres que no son objetos', () => {
    for (const text of ['null', '[]', '"texto"', '4']) {
      expect(
        codeOf(() => parseBackup(text)),
        text,
      ).toBe(BACKUP_ERROR.INVALID_FORMAT);
    }
  });

  it('rechaza un archivo de más de 5 MB', () => {
    expect(MAX_BACKUP_BYTES).toBe(5 * 1024 * 1024);

    const tooLarge = 'x'.repeat(MAX_BACKUP_BYTES + 1);
    expect(codeOf(() => parseBackup(tooLarge))).toBe(BACKUP_ERROR.FILE_TOO_LARGE);
  });

  it('rechaza otra aplicación', () => {
    const text = textOf(makeEnvelope(sampleState(), { app: 'otra-app' }));

    expect(codeOf(() => parseBackup(text))).toBe(BACKUP_ERROR.WRONG_APP);
  });

  it('rechaza versiones desconocidas', () => {
    for (const version of [2, '1', 0]) {
      const text = textOf(makeEnvelope(sampleState(), { version }));
      expect(
        codeOf(() => parseBackup(text)),
        String(version),
      ).toBe(BACKUP_ERROR.UNKNOWN_VERSION);
    }
  });

  it('rechaza campos del sobre ausentes o con tipo erróneo', () => {
    const state = sampleState();
    const cases = [
      { app: undefined },
      { version: undefined },
      { exportedAt: undefined },
      { exportedAt: '2026-12-09' },
      { state: undefined },
    ];

    for (const overrides of cases) {
      const envelope = { ...makeEnvelope(state) };
      for (const [key, value] of Object.entries(overrides)) {
        if (value === undefined) delete envelope[key];
        else envelope[key] = value;
      }

      expect(
        codeOf(() => parseBackup(textOf(envelope))),
        JSON.stringify(overrides),
      ).toBe(BACKUP_ERROR.INVALID_FORMAT);
    }
  });

  it('rechaza estados con forma o tipos erróneos', () => {
    const invalidStates = [
      null,
      [],
      { ...sampleState(), schemaVersion: 2 },
      { ...sampleState(), revision: '3' },
      { ...sampleState(), revision: -1 },
      { ...sampleState(), updatedAt: 'ayer' },
      { ...sampleState(), habits: {} },
      { ...sampleState(), completions: [] },
    ];

    for (const state of invalidStates) {
      const envelope = makeEnvelope(sampleState(), { state });
      expect(codeOf(() => parseBackup(textOf(envelope)))).toBe(BACKUP_ERROR.INVALID_STATE);
    }
  });

  it('acepta campos extra en el sobre', () => {
    const envelope = { ...makeEnvelope(sampleState()), extra: true };

    expect(parseBackup(textOf(envelope)).extra).toBe(true);
  });

  it('importa un estado válido', () => {
    const state = sampleState();

    expect(importBackup(textOf(makeEnvelope(state)), { today: TODAY })).toEqual(state);
  });
});

describe('T25 · invariantes y límites de importación', () => {
  const importState = (state, today = TODAY) =>
    importBackup(textOf(makeEnvelope(state)), { today });

  it('rechaza identificadores de hábito duplicados o vacíos', () => {
    const duplicated = makeState([makeHabit('a', 'Leer'), makeHabit('a', 'Correr')]);
    const empty = makeState([makeHabit('', 'Leer')]);

    expect(codeOf(() => importState(duplicated))).toBe(BACKUP_ERROR.DUPLICATE_HABIT_ID);
    expect(codeOf(() => importState(empty))).toBe(BACKUP_ERROR.INVALID_HABIT);
  });

  it('rechaza nombres vacíos, largos, con control, sin normalizar o duplicados', () => {
    const names = ['', '   ', 'a'.repeat(61), 'Leer\nlibro', ' Leer '];
    for (const name of names) {
      const state = makeState([makeHabit('a', name)]);
      expect(
        codeOf(() => importState(state)),
        JSON.stringify(name),
      ).toBe(BACKUP_ERROR.INVALID_NAME);
    }

    const duplicated = makeState([makeHabit('a', 'Leer'), makeHabit('b', 'leer')]);
    expect(codeOf(() => importState(duplicated))).toBe(BACKUP_ERROR.DUPLICATE_NAME);
  });

  it('rechaza fechas de creación imposibles o futuras', () => {
    const impossible = makeState([makeHabit('a', 'Leer', { createdAt: '2026-02-30' })]);
    const future = makeState([makeHabit('a', 'Leer', { createdAt: '2026-12-10' })]);

    expect(codeOf(() => importState(impossible))).toBe(BACKUP_ERROR.INVALID_HABIT);
    expect(codeOf(() => importState(future))).toBe(BACKUP_ERROR.INVALID_HABIT);
  });

  it('rechaza periodos de archivo mal formados', () => {
    const cases = [
      makeState([makeHabit('a', 'Leer', { archivePeriods: 'none' })]),
      makeState([makeHabit('a', 'Leer', { archivePeriods: [null] })]),
      makeState([makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-02-30', to: null }] })]),
      makeState([makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-12-01', to: 'ayer' }] })]),
      makeState([
        makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-12-05', to: '2026-12-03' }] }),
      ]),
    ];

    expect(codeOf(() => importState(cases[0]))).toBe(BACKUP_ERROR.INVALID_HABIT);
    for (const state of cases.slice(1)) {
      expect(codeOf(() => importState(state))).toBe(BACKUP_ERROR.INVALID_PERIOD);
    }
  });

  it('rechaza periodos solapados, desordenados o con más de un periodo abierto', () => {
    const overlapping = makeState([
      makeHabit('a', 'Leer', {
        archivePeriods: [
          { from: '2026-12-03', to: '2026-12-04' },
          { from: '2026-12-04', to: '2026-12-05' },
        ],
      }),
    ]);
    const unsorted = makeState([
      makeHabit('a', 'Leer', {
        archivePeriods: [
          { from: '2026-12-05', to: '2026-12-06' },
          { from: '2026-12-02', to: '2026-12-03' },
        ],
      }),
    ]);
    const openNotLast = makeState([
      makeHabit('a', 'Leer', {
        archivePeriods: [
          { from: '2026-12-03', to: null },
          { from: '2026-12-05', to: '2026-12-06' },
        ],
      }),
    ]);
    const twoOpen = makeState([
      makeHabit('a', 'Leer', {
        archivePeriods: [
          { from: '2026-12-02', to: null },
          { from: '2026-12-05', to: null },
        ],
      }),
    ]);

    expect(codeOf(() => importState(overlapping))).toBe(BACKUP_ERROR.OVERLAPPING_PERIODS);
    expect(codeOf(() => importState(unsorted))).toBe(BACKUP_ERROR.OVERLAPPING_PERIODS);
    expect(codeOf(() => importState(openNotLast))).toBe(BACKUP_ERROR.INVALID_PERIOD);
    expect(codeOf(() => importState(twoOpen))).toBe(BACKUP_ERROR.INVALID_PERIOD);
  });

  it('rechaza marcas para hábitos inexistentes o que no son arrays', () => {
    const unknown = makeState([makeHabit('a', 'Leer')], { z: ['2026-12-01'] });
    const notArray = makeState([makeHabit('a', 'Leer')], { a: '2026-12-01' });

    expect(codeOf(() => importState(unknown))).toBe(BACKUP_ERROR.UNKNOWN_HABIT);
    expect(codeOf(() => importState(notArray))).toBe(BACKUP_ERROR.INVALID_COMPLETION);
  });

  it('rechaza marcas imposibles, futuras, anteriores a la creación o desordenadas', () => {
    const habit = makeHabit('a', 'Leer');
    const impossible = makeState([habit], { a: ['2026-02-30'] });
    const future = makeState([habit], { a: ['2026-12-10'] });
    const beforeCreation = makeState([makeHabit('a', 'Leer', { createdAt: '2026-12-05' })], {
      a: ['2026-12-04'],
    });
    const unsorted = makeState([habit], { a: ['2026-12-05', '2026-12-03'] });

    expect(codeOf(() => importState(impossible))).toBe(BACKUP_ERROR.INVALID_COMPLETION);
    expect(codeOf(() => importState(future))).toBe(BACKUP_ERROR.FUTURE_COMPLETION);
    expect(codeOf(() => importState(beforeCreation))).toBe(BACKUP_ERROR.INVALID_COMPLETION);
    expect(codeOf(() => importState(unsorted))).toBe(BACKUP_ERROR.INVALID_COMPLETION);
  });

  it('rechaza marcas duplicadas', () => {
    const state = makeState([makeHabit('a', 'Leer')], {
      a: ['2026-12-01', '2026-12-01'],
    });

    expect(codeOf(() => importState(state))).toBe(BACKUP_ERROR.DUPLICATE_COMPLETION);
  });

  it('rechaza marcas dentro de un periodo archivado', () => {
    const closed = makeState(
      [makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-12-03', to: '2026-12-04' }] })],
      { a: ['2026-12-03'] },
    );
    const open = makeState(
      [makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-12-05', to: null }] })],
      { a: ['2026-12-05'] },
    );

    expect(codeOf(() => importState(closed))).toBe(BACKUP_ERROR.COMPLETION_IN_ARCHIVE);
    expect(codeOf(() => importState(open))).toBe(BACKUP_ERROR.COMPLETION_IN_ARCHIVE);
  });

  it('rechaza más de 1.000 hábitos', () => {
    expect(MAX_BACKUP_HABITS).toBe(1000);

    const state = makeState(Array.from({ length: 1001 }, () => ({})));
    expect(codeOf(() => importState(state))).toBe(BACKUP_ERROR.TOO_MANY_HABITS);
  });

  it('rechaza más de 100.000 marcas', () => {
    expect(MAX_BACKUP_COMPLETIONS).toBe(100000);

    const state = makeState([makeHabit('a', 'Leer')], {
      a: Array.from({ length: 100001 }, () => '2026-12-01'),
    });
    expect(codeOf(() => importState(state))).toBe(BACKUP_ERROR.TOO_MANY_COMPLETIONS);
  });

  it('acepta invariantes límite válidas', () => {
    const state = makeState([makeHabit('a', 'Leer', { archivePeriods: [] })], {
      a: ['2026-12-01', '2026-12-02'],
    });
    const zeroRevision = { ...state, revision: 0 };

    expect(importState(state)).toEqual(state);
    expect(importState(zeroRevision)).toEqual(zeroRevision);
  });

  it('valida la fecha de referencia inyectada', () => {
    expect(() => validateBackupState(sampleState(), { today: '2026-02-29' })).toThrow(RangeError);
  });
});

describe('T26 · round-trip exportar e importar', () => {
  it('exportar y volver a importar produce el mismo estado', () => {
    const state = sampleState();
    const serialized = serializeBackup(createBackupEnvelope(state, { exportedAt: EXPORTED_AT }));

    expect(importBackup(serialized, { today: TODAY })).toEqual(state);
  });

  it('conserva el orden de los hábitos', () => {
    const state = sampleState();
    const imported = importBackup(
      serializeBackup(createBackupEnvelope(state, { exportedAt: EXPORTED_AT })),
      { today: TODAY },
    );

    expect(imported.habits.map((habit) => habit.id)).toEqual(['a', 'b']);
  });

  it('hace round-trip con un estado vacío', () => {
    const state = makeState([], {});
    const imported = importBackup(
      serializeBackup(createBackupEnvelope(state, { exportedAt: EXPORTED_AT })),
      { today: TODAY },
    );

    expect(imported).toEqual(state);
  });

  it('devuelve mensajes específicos para cada motivo', () => {
    const duplicateState = makeState([makeHabit('a', 'Leer')], {
      a: ['2026-12-01', '2026-12-01'],
    });
    const duplicateError = errorOf(() =>
      importBackup(textOf(makeEnvelope(duplicateState)), { today: TODAY }),
    );
    const wrongAppError = errorOf(() =>
      parseBackup(textOf(makeEnvelope(sampleState(), { app: 'otra-app' }))),
    );
    const invalidJsonError = errorOf(() => parseBackup('{'));

    expect(duplicateError.code).toBe(BACKUP_ERROR.DUPLICATE_COMPLETION);
    expect(duplicateError.message).toMatch(/duplicada/);
    expect(duplicateError.message).toContain('2026-12-01');
    expect(wrongAppError.message).toContain('habits-sdd');
    expect(invalidJsonError.message).toMatch(/JSON/);
  });
});
