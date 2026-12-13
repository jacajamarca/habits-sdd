import { describe, expect, it } from 'vitest';
import {
  HABIT_ERROR,
  MAX_HABIT_NAME_LENGTH,
  archiveHabit,
  createHabit,
  deleteHabit,
  markHabit,
  moveHabit,
  normalizeHabitName,
  renameHabit,
  unarchiveHabit,
  unmarkHabit,
  validateHabitName,
} from '../../src/domain/habits.js';
import { getCutoffDate, getEligibleDates, isHabitArchived } from '../../src/domain/streak.js';

const TODAY = '2026-12-09';
const CREATED_AT = '2026-12-01';

const makeHabit = (id, name, extras = {}) => ({
  id,
  name,
  createdAt: CREATED_AT,
  archivePeriods: [],
  ...extras,
});

const makeState = (habits = [], completions = {}) => ({ habits, completions });

const errorCode = (action) => {
  try {
    action();
  } catch (error) {
    return error.code;
  }
  return null;
};

const ids = (state) => state.habits.map((habit) => habit.id);

describe('T17 · normalización y validación de nombres', () => {
  it('normaliza en NFC, recorta y colapsa espacios internos', () => {
    expect(normalizeHabitName('  Leer   un libro  ')).toBe('Leer un libro');
    expect(normalizeHabitName('Cafe\u0301')).toBe('Café');
    expect(normalizeHabitName('   ')).toBe('');
  });

  it('rechaza nombres que no son texto', () => {
    expect(() => normalizeHabitName(null)).toThrow(TypeError);
    expect(errorCode(() => validateHabitName(null, []))).toBe(HABIT_ERROR.INVALID_NAME);
    expect(errorCode(() => validateHabitName(42, []))).toBe(HABIT_ERROR.INVALID_NAME);
  });

  it('acepta nombres válidos y devuelve la forma normalizada', () => {
    expect(validateHabitName('  Leer   un libro ', [])).toBe('Leer un libro');
  });

  it('rechaza vacío y solo espacios', () => {
    expect(errorCode(() => validateHabitName('', []))).toBe(HABIT_ERROR.EMPTY_NAME);
    expect(errorCode(() => validateHabitName('    ', []))).toBe(HABIT_ERROR.EMPTY_NAME);
  });

  it('acepta hasta 60 puntos de código y rechaza 61', () => {
    expect(MAX_HABIT_NAME_LENGTH).toBe(60);
    expect(validateHabitName('a'.repeat(60), [])).toBe('a'.repeat(60));
    expect(errorCode(() => validateHabitName('a'.repeat(61), []))).toBe(HABIT_ERROR.NAME_TOO_LONG);

    // Los emojis cuentan por puntos de código, no por unidades UTF-16.
    expect(validateHabitName('😀'.repeat(60), [])).toBe('😀'.repeat(60));
    expect(errorCode(() => validateHabitName('😀'.repeat(61), []))).toBe(HABIT_ERROR.NAME_TOO_LONG);
  });

  it('cuenta los puntos de código después de normalizar en NFC', () => {
    expect(validateHabitName('e\u0301'.repeat(60), [])).toBe('é'.repeat(60));
    expect(errorCode(() => validateHabitName('e\u0301'.repeat(61), []))).toBe(
      HABIT_ERROR.NAME_TOO_LONG,
    );
  });

  it('rechaza caracteres de control', () => {
    for (const name of ['Leer\u0000', 'Leer\nlibro', 'Leer\tlibro', 'Leer\u007f', 'Leer\u0085']) {
      expect(
        errorCode(() => validateHabitName(name, [])),
        JSON.stringify(name),
      ).toBe(HABIT_ERROR.CONTROL_CHARACTERS);
    }
  });

  it('rechaza duplicados exactos, por mayúsculas y por espacios', () => {
    const habits = [makeHabit('a', 'Leer')];

    expect(errorCode(() => validateHabitName('Leer', habits))).toBe(HABIT_ERROR.DUPLICATE_NAME);
    expect(errorCode(() => validateHabitName('leer', habits))).toBe(HABIT_ERROR.DUPLICATE_NAME);
    expect(errorCode(() => validateHabitName('  LEER  ', habits))).toBe(HABIT_ERROR.DUPLICATE_NAME);
    expect(validateHabitName('Correr', habits)).toBe('Correr');
  });

  it('incluye los hábitos archivados al comprobar duplicados', () => {
    const habits = [makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-12-02', to: null }] })];

    expect(errorCode(() => validateHabitName('leer', habits))).toBe(HABIT_ERROR.DUPLICATE_NAME);
  });

  it('permite renombrar un hábito a sí mismo, incluso cambiando mayúsculas', () => {
    const habits = [makeHabit('a', 'Leer'), makeHabit('b', 'Correr')];

    expect(validateHabitName('  LEER  ', habits, { excludeHabitId: 'a' })).toBe('LEER');
    expect(errorCode(() => validateHabitName('correr', habits, { excludeHabitId: 'a' }))).toBe(
      HABIT_ERROR.DUPLICATE_NAME,
    );
  });

  it('lanza TypeError si la lista de hábitos no es un array', () => {
    expect(() => validateHabitName('Leer', null)).toThrow(TypeError);
  });
});

describe('T18 · crear y renombrar hábitos', () => {
  it('crea un hábito al principio, con fecha de hoy y periodos vacíos', () => {
    const habitA = makeHabit('a', 'Leer');
    const state = {
      ...makeState([habitA], { a: ['2026-12-02'] }),
      schemaVersion: 1,
      revision: 4,
    };

    const next = createHabit(state, { id: 'b', name: '  Correr  5 km ', today: TODAY });

    expect(next.habits).toHaveLength(2);
    expect(next.habits[0]).toEqual({
      id: 'b',
      name: 'Correr 5 km',
      createdAt: TODAY,
      archivePeriods: [],
    });
    expect(next.habits[1]).toBe(habitA);
    expect(next.completions).toEqual({ a: ['2026-12-02'], b: [] });
    expect(next.schemaVersion).toBe(1);
    expect(next.revision).toBe(4);
    expect(state.habits).toHaveLength(1);
  });

  it('rechaza nombres duplicados al crear, incluidos archivados', () => {
    const state = makeState([
      makeHabit('a', 'Leer'),
      makeHabit('b', 'Dormir', { archivePeriods: [{ from: '2026-12-02', to: null }] }),
    ]);

    expect(errorCode(() => createHabit(state, { id: 'c', name: 'leer', today: TODAY }))).toBe(
      HABIT_ERROR.DUPLICATE_NAME,
    );
    expect(errorCode(() => createHabit(state, { id: 'c', name: 'dormir', today: TODAY }))).toBe(
      HABIT_ERROR.DUPLICATE_NAME,
    );
  });

  it('rechaza identificadores vacíos, inválidos o duplicados', () => {
    const state = makeState([makeHabit('a', 'Leer')]);

    expect(errorCode(() => createHabit(state, { id: '', name: 'Correr', today: TODAY }))).toBe(
      HABIT_ERROR.INVALID_ID,
    );
    expect(errorCode(() => createHabit(state, { id: '   ', name: 'Correr', today: TODAY }))).toBe(
      HABIT_ERROR.INVALID_ID,
    );
    expect(errorCode(() => createHabit(state, { id: 7, name: 'Correr', today: TODAY }))).toBe(
      HABIT_ERROR.INVALID_ID,
    );
    expect(errorCode(() => createHabit(state, { id: 'a', name: 'Correr', today: TODAY }))).toBe(
      HABIT_ERROR.DUPLICATE_ID,
    );
  });

  it('valida nombres y fechas al crear', () => {
    const state = makeState();

    expect(errorCode(() => createHabit(state, { id: 'a', name: '   ', today: TODAY }))).toBe(
      HABIT_ERROR.EMPTY_NAME,
    );
    expect(() => createHabit(state, { id: 'a', name: 'Leer', today: '2026-02-29' })).toThrow(
      RangeError,
    );
  });

  it('valida la forma del estado al crear', () => {
    expect(() => createHabit(null, { id: 'a', name: 'Leer', today: TODAY })).toThrow(TypeError);
    expect(() => createHabit({ habits: [] }, { id: 'a', name: 'Leer', today: TODAY })).toThrow(
      TypeError,
    );
    expect(() =>
      createHabit({ habits: [], completions: [] }, { id: 'a', name: 'Leer', today: TODAY }),
    ).toThrow(TypeError);
    expect(() =>
      createHabit({ habits: [], completions: null }, { id: 'a', name: 'Leer', today: TODAY }),
    ).toThrow(TypeError);
  });

  it('renombra conservando fecha, archivos e historial', () => {
    const habitA = makeHabit('a', 'Leer', {
      archivePeriods: [{ from: '2026-12-03', to: '2026-12-04' }],
    });
    const habitB = makeHabit('b', 'Correr');
    const state = makeState([habitA, habitB], {
      a: ['2026-12-01', '2026-12-05'],
      b: ['2026-12-02'],
    });

    const next = renameHabit(state, { habitId: 'a', name: '  Leer   mejor ' });

    expect(next.habits[0]).toEqual({
      ...habitA,
      name: 'Leer mejor',
    });
    expect(next.habits[0].createdAt).toBe(CREATED_AT);
    expect(next.habits[0].archivePeriods).toEqual([{ from: '2026-12-03', to: '2026-12-04' }]);
    expect(next.completions).toEqual(state.completions);
    expect(state.habits[0].name).toBe('Leer');
  });

  it('permite cambiar solo mayúsculas o espacios al renombrar', () => {
    const state = makeState([makeHabit('a', 'Leer'), makeHabit('b', 'Correr')]);

    const next = renameHabit(state, { habitId: 'a', name: '  LEER  ' });

    expect(next.habits[0].name).toBe('LEER');
  });

  it('rechaza el nombre de otro hábito al renombrar', () => {
    const state = makeState([makeHabit('a', 'Leer'), makeHabit('b', 'Correr')]);

    expect(errorCode(() => renameHabit(state, { habitId: 'a', name: 'correr' }))).toBe(
      HABIT_ERROR.DUPLICATE_NAME,
    );
  });

  it('valida nombre y existencia al renombrar', () => {
    const state = makeState([makeHabit('a', 'Leer')]);

    expect(errorCode(() => renameHabit(state, { habitId: 'a', name: '  ' }))).toBe(
      HABIT_ERROR.EMPTY_NAME,
    );
    expect(errorCode(() => renameHabit(state, { habitId: 'zzz', name: 'Correr' }))).toBe(
      HABIT_ERROR.HABIT_NOT_FOUND,
    );
    expect(errorCode(() => renameHabit(state, { habitId: '', name: 'Correr' }))).toBe(
      HABIT_ERROR.INVALID_ID,
    );
  });
});

describe('T19 · marcar y desmarcar el día actual', () => {
  it('marca hoy una sola vez y mantiene las marcas ordenadas', () => {
    const state = makeState([makeHabit('a', 'Leer')], { a: ['2026-12-08'] });

    const once = markHabit(state, { habitId: 'a', today: TODAY });
    const twice = markHabit(once, { habitId: 'a', today: TODAY });

    expect(once.completions.a).toEqual(['2026-12-08', TODAY]);
    expect(twice.completions.a).toEqual(['2026-12-08', TODAY]);
    expect(state.completions.a).toEqual(['2026-12-08']);
  });

  it('inicia el historial si el hábito no tenía clave de marcas', () => {
    const state = makeState([makeHabit('a', 'Leer')]);

    expect(markHabit(state, { habitId: 'a', today: TODAY }).completions).toEqual({
      a: [TODAY],
    });
  });

  it('desmarca hoy y no falla si no había marca', () => {
    const state = makeState([makeHabit('a', 'Leer')], { a: ['2026-12-08', TODAY] });

    const next = unmarkHabit(state, { habitId: 'a', today: TODAY });
    const absent = unmarkHabit(state, { habitId: 'a', today: '2026-12-07' });

    expect(next.completions.a).toEqual(['2026-12-08']);
    expect(absent.completions.a).toEqual(['2026-12-08', TODAY]);
  });

  it('no afecta a las marcas de otros hábitos', () => {
    const state = makeState([makeHabit('a', 'Leer'), makeHabit('b', 'Correr')], {
      a: [],
      b: ['2026-12-08'],
    });

    const next = markHabit(state, { habitId: 'a', today: TODAY });

    expect(next.completions.b).toEqual(['2026-12-08']);
  });

  it('rechaza marcar o desmarcar una fecha distinta de hoy', () => {
    const state = makeState([makeHabit('a', 'Leer')]);

    for (const date of ['2026-12-08', '2026-12-10']) {
      expect(errorCode(() => markHabit(state, { habitId: 'a', today: TODAY, date }))).toBe(
        HABIT_ERROR.NOT_TODAY,
      );
      expect(errorCode(() => unmarkHabit(state, { habitId: 'a', today: TODAY, date }))).toBe(
        HABIT_ERROR.NOT_TODAY,
      );
    }
  });

  it('rechaza marcar un día anterior a la creación', () => {
    const state = makeState([makeHabit('a', 'Leer', { createdAt: '2026-12-10' })]);

    expect(errorCode(() => markHabit(state, { habitId: 'a', today: TODAY }))).toBe(
      HABIT_ERROR.BEFORE_CREATION,
    );
    expect(errorCode(() => unmarkHabit(state, { habitId: 'a', today: TODAY }))).toBe(
      HABIT_ERROR.BEFORE_CREATION,
    );
  });

  it('rechaza marcar o desmarcar un hábito archivado', () => {
    const state = makeState([
      makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-12-05', to: null }] }),
    ]);

    expect(errorCode(() => markHabit(state, { habitId: 'a', today: TODAY }))).toBe(
      HABIT_ERROR.HABIT_ARCHIVED,
    );
    expect(errorCode(() => unmarkHabit(state, { habitId: 'a', today: TODAY }))).toBe(
      HABIT_ERROR.HABIT_ARCHIVED,
    );
  });

  it('valida existencia, identificador y fechas', () => {
    const state = makeState([makeHabit('a', 'Leer')]);

    expect(errorCode(() => markHabit(state, { habitId: 'zzz', today: TODAY }))).toBe(
      HABIT_ERROR.HABIT_NOT_FOUND,
    );
    expect(errorCode(() => unmarkHabit(state, { habitId: 'zzz', today: TODAY }))).toBe(
      HABIT_ERROR.HABIT_NOT_FOUND,
    );
    expect(errorCode(() => markHabit(state, { habitId: '', today: TODAY }))).toBe(
      HABIT_ERROR.INVALID_ID,
    );
    expect(() => markHabit(state, { habitId: 'a', today: '2026-02-29' })).toThrow(RangeError);
    expect(() => markHabit(state, { habitId: 'a', today: TODAY, date: '2026-02-29' })).toThrow(
      RangeError,
    );
    expect(() => unmarkHabit(state, { habitId: 'a', today: '2026-02-29' })).toThrow(RangeError);
    expect(() => unmarkHabit(state, { habitId: 'a', today: TODAY, date: '2026-02-29' })).toThrow(
      RangeError,
    );
  });
});

describe('T20 · archivar y desarchivar', () => {
  it('archiva desde el día siguiente y conserva el día de la acción', () => {
    const state = makeState([makeHabit('a', 'Leer')], { a: [TODAY] });

    const next = archiveHabit(state, { habitId: 'a', today: TODAY });
    const archived = next.habits[0];

    expect(archived.archivePeriods).toEqual([{ from: '2026-12-10', to: null }]);
    expect(isHabitArchived(archived)).toBe(true);
    expect(getCutoffDate(archived, TODAY)).toBe(TODAY);
    expect(getEligibleDates(archived, TODAY).at(-1)).toBe(TODAY);
    expect(next.completions.a).toEqual([TODAY]);
  });

  it('conserva los periodos cerrados al archivar de nuevo', () => {
    const state = makeState([
      makeHabit('a', 'Leer', {
        archivePeriods: [{ from: '2026-12-03', to: '2026-12-04' }],
      }),
    ]);

    const next = archiveHabit(state, { habitId: 'a', today: TODAY });

    expect(next.habits[0].archivePeriods).toEqual([
      { from: '2026-12-03', to: '2026-12-04' },
      { from: '2026-12-10', to: null },
    ]);
  });

  it('rechaza archivar dos veces, antes de la creación o un hábito inexistente', () => {
    const archivedState = makeState([
      makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-12-05', to: null }] }),
    ]);
    const futureState = makeState([makeHabit('a', 'Leer', { createdAt: '2026-12-10' })]);
    const state = makeState([makeHabit('a', 'Leer')]);

    expect(errorCode(() => archiveHabit(archivedState, { habitId: 'a', today: TODAY }))).toBe(
      HABIT_ERROR.HABIT_ALREADY_ARCHIVED,
    );
    expect(errorCode(() => archiveHabit(futureState, { habitId: 'a', today: TODAY }))).toBe(
      HABIT_ERROR.BEFORE_CREATION,
    );
    expect(errorCode(() => archiveHabit(state, { habitId: 'zzz', today: TODAY }))).toBe(
      HABIT_ERROR.HABIT_NOT_FOUND,
    );
    expect(() => archiveHabit(state, { habitId: 'a', today: '2026-02-29' })).toThrow(RangeError);
  });

  it('desarchiva hoy cerrando el periodo en ayer', () => {
    const state = makeState([
      makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-12-06', to: null }] }),
    ]);

    const next = unarchiveHabit(state, { habitId: 'a', today: TODAY });
    const habit = next.habits[0];

    expect(habit.archivePeriods).toEqual([{ from: '2026-12-06', to: '2026-12-08' }]);
    expect(isHabitArchived(habit)).toBe(false);
    expect(getEligibleDates(habit, TODAY).at(-1)).toBe(TODAY);
  });

  it('archivar y desarchivar el mismo día no genera días archivados', () => {
    const state = makeState([makeHabit('a', 'Leer')]);

    const archived = archiveHabit(state, { habitId: 'a', today: TODAY });
    const next = unarchiveHabit(archived, { habitId: 'a', today: TODAY });

    expect(next.habits[0].archivePeriods).toEqual([]);
  });

  it('archivar y desarchivar al día siguiente no genera días archivados', () => {
    const state = makeState([makeHabit('a', 'Leer')]);

    const archived = archiveHabit(state, { habitId: 'a', today: '2026-12-08' });
    const next = unarchiveHabit(archived, { habitId: 'a', today: TODAY });

    expect(next.habits[0].archivePeriods).toEqual([]);
  });

  it('deja exactamente un día archivado en el periodo mínimo real', () => {
    const state = makeState([makeHabit('a', 'Leer')]);

    const archived = archiveHabit(state, { habitId: 'a', today: '2026-12-07' });
    const next = unarchiveHabit(archived, { habitId: 'a', today: TODAY });

    expect(next.habits[0].archivePeriods).toEqual([{ from: '2026-12-08', to: '2026-12-08' }]);
  });

  it('conserva los periodos cerrados anteriores al desarchivar', () => {
    const state = makeState([
      makeHabit('a', 'Leer', {
        archivePeriods: [
          { from: '2026-12-02', to: '2026-12-03' },
          { from: '2026-12-06', to: null },
        ],
      }),
    ]);

    const next = unarchiveHabit(state, { habitId: 'a', today: TODAY });

    expect(next.habits[0].archivePeriods).toEqual([
      { from: '2026-12-02', to: '2026-12-03' },
      { from: '2026-12-06', to: '2026-12-08' },
    ]);
  });

  it('coloca el desarchivado al final de los activos', () => {
    const state = makeState([
      makeHabit('a', 'Leer'),
      makeHabit('b', 'Dormir', { archivePeriods: [{ from: '2026-12-05', to: null }] }),
      makeHabit('c', 'Correr'),
    ]);

    const next = unarchiveHabit(state, { habitId: 'b', today: TODAY });

    expect(ids(next)).toEqual(['a', 'c', 'b']);
    expect(isHabitArchived(next.habits[2])).toBe(false);
  });

  it('rechaza desarchivar un hábito activo o inexistente', () => {
    const state = makeState([makeHabit('a', 'Leer')]);

    expect(errorCode(() => unarchiveHabit(state, { habitId: 'a', today: TODAY }))).toBe(
      HABIT_ERROR.HABIT_NOT_ARCHIVED,
    );
    expect(errorCode(() => unarchiveHabit(state, { habitId: 'zzz', today: TODAY }))).toBe(
      HABIT_ERROR.HABIT_NOT_FOUND,
    );
    expect(() => unarchiveHabit(state, { habitId: 'a', today: '2026-02-29' })).toThrow(RangeError);
  });
});

describe('T21 · reordenar hábitos activos', () => {
  const baseState = () =>
    makeState([makeHabit('a', 'Leer'), makeHabit('b', 'Dormir'), makeHabit('c', 'Correr')]);

  it('intercambia con el vecino activo al subir y bajar', () => {
    expect(ids(moveHabit(baseState(), { habitId: 'a', direction: 'down' }))).toEqual([
      'b',
      'a',
      'c',
    ]);
    expect(ids(moveHabit(baseState(), { habitId: 'c', direction: 'up' }))).toEqual(['a', 'c', 'b']);
  });

  it('no mueve los extremos', () => {
    const state = baseState();

    expect(moveHabit(state, { habitId: 'a', direction: 'up' })).toBe(state);
    expect(moveHabit(state, { habitId: 'c', direction: 'down' })).toBe(state);
  });

  it('salta los hábitos archivados al buscar vecino', () => {
    const state = makeState([
      makeHabit('a', 'Leer'),
      makeHabit('b', 'Dormir', { archivePeriods: [{ from: '2026-12-05', to: null }] }),
      makeHabit('c', 'Correr'),
    ]);

    expect(ids(moveHabit(state, { habitId: 'a', direction: 'down' }))).toEqual(['c', 'b', 'a']);
    expect(ids(moveHabit(state, { habitId: 'c', direction: 'up' }))).toEqual(['c', 'b', 'a']);
  });

  it('no mueve si no hay otro activo en esa dirección', () => {
    const state = makeState([
      makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-12-05', to: null }] }),
      makeHabit('b', 'Dormir'),
      makeHabit('c', 'Correr'),
    ]);

    expect(moveHabit(state, { habitId: 'b', direction: 'up' })).toBe(state);
  });

  it('ignora un hábito archivado como objetivo', () => {
    const state = makeState([
      makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-12-05', to: null }] }),
      makeHabit('b', 'Dormir'),
    ]);

    expect(moveHabit(state, { habitId: 'a', direction: 'down' })).toBe(state);
  });

  it('valida dirección, identificador y existencia', () => {
    const state = baseState();

    expect(() => moveHabit(state, { habitId: 'a', direction: 'left' })).toThrow(TypeError);
    expect(errorCode(() => moveHabit(state, { habitId: '', direction: 'up' }))).toBe(
      HABIT_ERROR.INVALID_ID,
    );
    expect(errorCode(() => moveHabit(state, { habitId: 'zzz', direction: 'up' }))).toBe(
      HABIT_ERROR.HABIT_NOT_FOUND,
    );
  });
});

describe('T22 · eliminar hábitos', () => {
  it('elimina el hábito, sus marcas y no afecta a los demás', () => {
    const state = {
      habits: [makeHabit('a', 'Leer'), makeHabit('b', 'Correr')],
      completions: { a: ['2026-12-01'], b: ['2026-12-02'] },
      revision: 3,
    };

    const next = deleteHabit(state, { habitId: 'a' });

    expect(ids(next)).toEqual(['b']);
    expect(next.completions).toEqual({ b: ['2026-12-02'] });
    expect(next.revision).toBe(3);
    expect(state.habits).toHaveLength(2);
    expect(state.completions.a).toEqual(['2026-12-01']);
  });

  it('elimina también un hábito archivado', () => {
    const state = makeState([
      makeHabit('a', 'Leer', { archivePeriods: [{ from: '2026-12-05', to: null }] }),
    ]);

    const next = deleteHabit(state, { habitId: 'a' });

    expect(next.habits).toEqual([]);
    expect(next.completions).toEqual({});
  });

  it('rechaza un hábito inexistente o un identificador inválido', () => {
    const state = makeState([makeHabit('a', 'Leer')]);

    expect(errorCode(() => deleteHabit(state, { habitId: 'zzz' }))).toBe(
      HABIT_ERROR.HABIT_NOT_FOUND,
    );
    expect(errorCode(() => deleteHabit(state, { habitId: '   ' }))).toBe(HABIT_ERROR.INVALID_ID);
  });
});
