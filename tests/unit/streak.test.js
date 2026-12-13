import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates.js';
import {
  CALENDAR_STATUS,
  calculateBestStreak,
  calculateCurrentStreak,
  calculateTotalCompletions,
  getCalendarDays,
  getCutoffDate,
  getEligibleDates,
  getHabitMetrics,
  getTodayStatus,
  isDateEligible,
  isHabitArchived,
} from '../../src/domain/streak.js';

const TODAY = '2026-12-09';

const makeHabit = (createdAt, archivePeriods = []) => ({
  id: 'habit-1',
  name: 'Leer',
  createdAt,
  archivePeriods,
});

const range = (start, count) => Array.from({ length: count }, (_, index) => addDays(start, index));

describe('T12 · días elegibles y filtrado de archivos', () => {
  it('con creación hoy, solo hoy es elegible', () => {
    expect(getEligibleDates(makeHabit(TODAY), TODAY)).toEqual([TODAY]);
  });

  it('sin archivos, todos los días desde la creación hasta hoy son elegibles', () => {
    expect(getEligibleDates(makeHabit('2026-12-05'), TODAY)).toEqual(range('2026-12-05', 5));
  });

  it('con un periodo abierto, el corte es el día anterior al inicio', () => {
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-05', to: null }]);

    expect(isHabitArchived(habit)).toBe(true);
    expect(getCutoffDate(habit, TODAY)).toBe('2026-12-04');
    expect(getEligibleDates(habit, TODAY)).toEqual(range('2026-12-01', 4));
  });

  it('excluye los días de un periodo cerrado', () => {
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-03', to: '2026-12-05' }]);

    expect(isHabitArchived(habit)).toBe(false);
    expect(getEligibleDates(habit, TODAY)).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ]);
  });

  it('combina varios periodos cerrados con un periodo abierto', () => {
    const habit = makeHabit('2026-12-01', [
      { from: '2026-12-02', to: '2026-12-03' },
      { from: '2026-12-07', to: null },
    ]);

    expect(getCutoffDate(habit, TODAY)).toBe('2026-12-06');
    expect(getEligibleDates(habit, TODAY)).toEqual([
      '2026-12-01',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
  });

  it('el día de archivar sigue siendo elegible', () => {
    // Archivar en A abre el periodo en A+1.
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-06', to: null }]);

    expect(getCutoffDate(habit, TODAY)).toBe('2026-12-05');
    expect(isDateEligible(habit, '2026-12-05', TODAY)).toBe(true);
    expect(isDateEligible(habit, '2026-12-06', TODAY)).toBe(false);
  });

  it('el día de desarchivar vuelve a ser elegible', () => {
    // Desarchivar en U cierra el periodo en U-1.
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-05', to: '2026-12-06' }]);

    expect(isDateEligible(habit, '2026-12-06', TODAY)).toBe(false);
    expect(isDateEligible(habit, '2026-12-07', TODAY)).toBe(true);
  });

  it('un archivo de un solo día completo excluye exactamente ese día', () => {
    // Archivar en A y desarchivar en A+2: periodo mínimo real.
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-06', to: '2026-12-06' }]);

    expect(getEligibleDates(habit, TODAY)).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ]);
  });

  it('clasifica fechas como elegibles o fuera de seguimiento', () => {
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-03', to: '2026-12-05' }]);

    expect(isDateEligible(habit, '2026-11-30', TODAY)).toBe(false);
    expect(isDateEligible(habit, '2026-12-01', TODAY)).toBe(true);
    expect(isDateEligible(habit, '2026-12-02', TODAY)).toBe(true);
    expect(isDateEligible(habit, '2026-12-03', TODAY)).toBe(false);
    expect(isDateEligible(habit, '2026-12-05', TODAY)).toBe(false);
    expect(isDateEligible(habit, '2026-12-06', TODAY)).toBe(true);
    expect(isDateEligible(habit, TODAY, TODAY)).toBe(true);
    expect(isDateEligible(habit, '2026-12-10', TODAY)).toBe(false);
  });

  it('un hábito archivado no tiene días elegibles después del corte', () => {
    expect(
      isDateEligible(
        makeHabit('2026-12-01', [{ from: '2026-12-04', to: null }]),
        '2026-12-04',
        TODAY,
      ),
    ).toBe(false);
  });

  it('devuelve una secuencia vacía si el corte precede a la creación', () => {
    const habit = makeHabit(TODAY, [{ from: TODAY, to: null }]);

    expect(getCutoffDate(habit, TODAY)).toBe('2026-12-08');
    expect(getEligibleDates(habit, TODAY)).toEqual([]);
  });

  it('lanza errores con entradas inválidas', () => {
    expect(() => getEligibleDates(null, TODAY)).toThrow(TypeError);
    expect(() => getEligibleDates({ createdAt: TODAY }, TODAY)).toThrow(TypeError);
    expect(() => getEligibleDates('habit', TODAY)).toThrow(TypeError);
    expect(() => getEligibleDates(makeHabit('2026-02-29'), TODAY)).toThrow(RangeError);
    expect(() => getCutoffDate(makeHabit(TODAY), '2026-02-29')).toThrow(RangeError);
    expect(() => isDateEligible(makeHabit(TODAY), '2026-02-29', TODAY)).toThrow(RangeError);
    expect(() => isDateEligible(makeHabit(TODAY), TODAY, '2026-02-29')).toThrow(RangeError);
    expect(() => isHabitArchived(undefined)).toThrow(TypeError);
  });
});

describe('T13 · racha actual', () => {
  it('cuenta los días consecutivos cuando hoy está marcado', () => {
    const habit = makeHabit('2026-12-01');
    expect(calculateCurrentStreak(habit, range('2026-12-01', 9), TODAY)).toBe(9);
  });

  it('cuenta hasta ayer cuando hoy está sin marcar', () => {
    const habit = makeHabit('2026-12-01');
    expect(calculateCurrentStreak(habit, range('2026-12-01', 8), TODAY)).toBe(8);
  });

  it('devuelve 0 cuando hoy y ayer están sin marcar', () => {
    const habit = makeHabit('2026-12-01');
    expect(calculateCurrentStreak(habit, range('2026-12-01', 7), TODAY)).toBe(0);
  });

  it('se reinicia en el primer hueco pasado', () => {
    const habit = makeHabit('2026-12-01');
    const marks = [
      '2026-12-01',
      '2026-12-02',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ];

    expect(calculateCurrentStreak(habit, marks, TODAY)).toBe(6);
  });

  it('con creación hoy, vale 1 si hoy está marcado y 0 si no', () => {
    const habit = makeHabit(TODAY);

    expect(calculateCurrentStreak(habit, [TODAY], TODAY)).toBe(1);
    expect(calculateCurrentStreak(habit, [], TODAY)).toBe(0);
  });

  it('ignora los duplicados en las marcas', () => {
    const habit = makeHabit('2026-12-01');
    const marks = [...range('2026-12-01', 9), TODAY, '2026-12-08'];

    expect(calculateCurrentStreak(habit, marks, TODAY)).toBe(9);
  });

  it('queda congelada hasta el corte cuando el hábito está archivado', () => {
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-04', to: null }]);

    expect(calculateCurrentStreak(habit, range('2026-12-01', 3), TODAY)).toBe(3);
  });

  it('aplica el margen de ayer también al corte de un archivado', () => {
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-04', to: null }]);

    expect(calculateCurrentStreak(habit, range('2026-12-01', 2), TODAY)).toBe(2);
  });

  it('no cuenta marcas posteriores al corte', () => {
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-04', to: null }]);
    const marks = [...range('2026-12-01', 3), '2026-12-05'];

    expect(calculateCurrentStreak(habit, marks, TODAY)).toBe(3);
  });

  it('un periodo archivado no rompe la racha', () => {
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-05', to: '2026-12-06' }]);
    const marks = [...range('2026-12-01', 4), ...range('2026-12-07', 3)];

    expect(calculateCurrentStreak(habit, marks, TODAY)).toBe(7);
  });

  it('devuelve 0 si ayer está archivado y hoy sin marcar', () => {
    // Desarchivar hoy cierra el periodo en ayer.
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-08', to: '2026-12-08' }]);

    expect(calculateCurrentStreak(habit, range('2026-12-01', 7), TODAY)).toBe(0);
  });

  it('devuelve 0 si no hay días elegibles', () => {
    const habit = makeHabit(TODAY, [{ from: TODAY, to: null }]);

    expect(calculateCurrentStreak(habit, [TODAY], TODAY)).toBe(0);
  });

  it('lanza TypeError si las marcas no son un array', () => {
    expect(() => calculateCurrentStreak(makeHabit(TODAY), null, TODAY)).toThrow(TypeError);
  });
});

describe('T14 · mejor racha y total', () => {
  it('devuelve 0 sin marcas', () => {
    const habit = makeHabit('2026-12-01');

    expect(calculateBestStreak(habit, [], TODAY)).toBe(0);
    expect(calculateTotalCompletions(habit, [], TODAY)).toBe(0);
  });

  it('cuenta una racha única', () => {
    const habit = makeHabit('2026-12-01');
    const marks = [TODAY];

    expect(calculateBestStreak(habit, marks, TODAY)).toBe(1);
    expect(calculateTotalCompletions(habit, marks, TODAY)).toBe(1);
  });

  it('elige la racha más larga entre varias', () => {
    const habit = makeHabit('2026-11-20');
    const marks = [...range('2026-11-20', 4), ...range('2026-11-25', 5), ...range('2026-12-01', 2)];

    expect(calculateBestStreak(habit, marks, TODAY)).toBe(5);
    expect(calculateTotalCompletions(habit, marks, TODAY)).toBe(11);
  });

  it('mantiene el mejor valor en un empate', () => {
    const habit = makeHabit('2026-11-20');
    const marks = [...range('2026-11-20', 4), ...range('2026-11-25', 4)];

    expect(calculateBestStreak(habit, marks, TODAY)).toBe(4);
  });

  it('une rachas separadas por un periodo archivado', () => {
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-05', to: '2026-12-06' }]);
    const marks = [...range('2026-12-01', 4), ...range('2026-12-07', 2)];

    expect(calculateBestStreak(habit, marks, TODAY)).toBe(6);
    expect(calculateTotalCompletions(habit, marks, TODAY)).toBe(6);
  });

  it('congela la mejor racha y el total en el corte del archivado', () => {
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-04', to: null }]);
    const marks = [...range('2026-12-01', 3), '2026-12-05'];

    expect(calculateBestStreak(habit, marks, TODAY)).toBe(3);
    expect(calculateTotalCompletions(habit, marks, TODAY)).toBe(3);
  });

  it('el total no cuenta duplicados', () => {
    const habit = makeHabit('2026-12-01');
    const marks = ['2026-12-01', '2026-12-01', '2026-12-02', '2026-12-02', '2026-12-02'];

    expect(calculateTotalCompletions(habit, marks, TODAY)).toBe(2);
  });

  it('el total ignora marcas anteriores a la creación', () => {
    const habit = makeHabit('2026-12-02');
    const marks = ['2026-11-30', '2026-12-01', '2026-12-02', TODAY];

    expect(calculateTotalCompletions(habit, marks, TODAY)).toBe(2);
  });

  it('la mejor racha ignora marcas dentro de un periodo archivado', () => {
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-02', to: '2026-12-03' }]);
    const marks = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];

    // El hueco archivado no rompe: 01 y 04 son consecutivos en días elegibles.
    expect(calculateBestStreak(habit, marks, TODAY)).toBe(2);
  });

  it('lanza TypeError si las marcas no son un array', () => {
    expect(() => calculateBestStreak(makeHabit(TODAY), 'marks', TODAY)).toThrow(TypeError);
    expect(() => calculateTotalCompletions(makeHabit(TODAY), {}, TODAY)).toThrow(TypeError);
  });
});

describe('T15 · estados del calendario', () => {
  it('devuelve 30 días y distingue completado, no completado, pendiente y fuera de seguimiento', () => {
    const habit = makeHabit('2026-12-01');
    const days = getCalendarDays(habit, ['2026-12-01', '2026-12-02', '2026-12-04'], TODAY);

    expect(days).toHaveLength(30);
    expect(days[0]).toEqual({ date: '2026-11-10', status: CALENDAR_STATUS.OUT_OF_RANGE });
    expect(days.find((day) => day.date === '2026-11-30').status).toBe(CALENDAR_STATUS.OUT_OF_RANGE);
    expect(days.find((day) => day.date === '2026-12-01').status).toBe(CALENDAR_STATUS.COMPLETED);
    expect(days.find((day) => day.date === '2026-12-02').status).toBe(CALENDAR_STATUS.COMPLETED);
    expect(days.find((day) => day.date === '2026-12-03').status).toBe(CALENDAR_STATUS.MISSED);
    expect(days.find((day) => day.date === '2026-12-04').status).toBe(CALENDAR_STATUS.COMPLETED);
    expect(days.find((day) => day.date === '2026-12-05').status).toBe(CALENDAR_STATUS.MISSED);
    expect(days.at(-1)).toEqual({ date: TODAY, status: CALENDAR_STATUS.PENDING });
  });

  it('marca hoy como completado cuando está marcado', () => {
    const habit = makeHabit('2026-12-01');
    const days = getCalendarDays(habit, [TODAY], TODAY);

    expect(days.at(-1)).toEqual({ date: TODAY, status: CALENDAR_STATUS.COMPLETED });
  });

  it('marca como no completados los días pasados sin marca', () => {
    const habit = makeHabit('2026-11-01');
    const days = getCalendarDays(habit, [], TODAY);

    expect(days.filter((day) => day.status === CALENDAR_STATUS.MISSED)).toHaveLength(29);
    expect(days.at(-1)).toEqual({ date: TODAY, status: CALENDAR_STATUS.PENDING });
  });

  it('marca fuera de seguimiento los días anteriores a la creación', () => {
    const habit = makeHabit('2026-12-05');
    const days = getCalendarDays(habit, [], TODAY);

    expect(days.filter((day) => day.status === CALENDAR_STATUS.OUT_OF_RANGE)).toHaveLength(25);
    expect(days.find((day) => day.date === '2026-12-04').status).toBe(CALENDAR_STATUS.OUT_OF_RANGE);
    expect(days.find((day) => day.date === '2026-12-05').status).toBe(CALENDAR_STATUS.MISSED);
  });

  it('marca fuera de seguimiento los días de un periodo cerrado', () => {
    const habit = makeHabit('2026-11-20', [{ from: '2026-12-05', to: '2026-12-06' }]);
    const days = getCalendarDays(habit, ['2026-12-04', '2026-12-07'], TODAY);

    expect(days.find((day) => day.date === '2026-12-04').status).toBe(CALENDAR_STATUS.COMPLETED);
    expect(days.find((day) => day.date === '2026-12-05').status).toBe(CALENDAR_STATUS.OUT_OF_RANGE);
    expect(days.find((day) => day.date === '2026-12-06').status).toBe(CALENDAR_STATUS.OUT_OF_RANGE);
    expect(days.find((day) => day.date === '2026-12-07').status).toBe(CALENDAR_STATUS.COMPLETED);
    expect(days.find((day) => day.date === '2026-12-08').status).toBe(CALENDAR_STATUS.MISSED);
  });

  it('marca fuera de seguimiento los días posteriores al corte de un archivado', () => {
    const habit = makeHabit('2026-11-01', [{ from: '2026-12-08', to: null }]);
    const days = getCalendarDays(habit, ['2026-12-07'], TODAY);

    expect(days.find((day) => day.date === '2026-12-07').status).toBe(CALENDAR_STATUS.COMPLETED);
    expect(days.find((day) => day.date === '2026-12-08').status).toBe(CALENDAR_STATUS.OUT_OF_RANGE);
    expect(days.at(-1)).toEqual({ date: TODAY, status: CALENDAR_STATUS.OUT_OF_RANGE });
    expect(days.find((day) => day.date === '2026-11-10').status).toBe(CALENDAR_STATUS.MISSED);
  });

  it('un día archivado nunca se muestra como completado', () => {
    const habit = makeHabit('2026-11-20', [{ from: '2026-12-05', to: '2026-12-06' }]);
    const days = getCalendarDays(habit, ['2026-12-05', '2026-12-06'], TODAY);

    expect(days.find((day) => day.date === '2026-12-05').status).toBe(CALENDAR_STATUS.OUT_OF_RANGE);
    expect(days.find((day) => day.date === '2026-12-06').status).toBe(CALENDAR_STATUS.OUT_OF_RANGE);
  });

  it('lanza TypeError si las marcas no son un array', () => {
    expect(() => getCalendarDays(makeHabit(TODAY), 'marks', TODAY)).toThrow(TypeError);
  });
});

describe('T16 · selector de métricas', () => {
  it('resume un hábito activo con hoy marcado', () => {
    const habit = makeHabit('2026-12-01');

    expect(getHabitMetrics(habit, [...range('2026-12-01', 3), TODAY], TODAY)).toEqual({
      isArchived: false,
      cutoff: TODAY,
      currentStreak: 1,
      bestStreak: 3,
      totalCompletions: 4,
      todayStatus: CALENDAR_STATUS.COMPLETED,
    });
  });

  it('resume un hábito nuevo sin marcas', () => {
    expect(getHabitMetrics(makeHabit(TODAY), [], TODAY)).toEqual({
      isArchived: false,
      cutoff: TODAY,
      currentStreak: 0,
      bestStreak: 0,
      totalCompletions: 0,
      todayStatus: CALENDAR_STATUS.PENDING,
    });
  });

  it('resume un hábito archivado con métricas congeladas', () => {
    const habit = makeHabit('2026-12-01', [{ from: '2026-12-04', to: null }]);

    expect(getHabitMetrics(habit, range('2026-12-01', 3), TODAY)).toEqual({
      isArchived: true,
      cutoff: '2026-12-03',
      currentStreak: 3,
      bestStreak: 3,
      totalCompletions: 3,
      todayStatus: CALENDAR_STATUS.OUT_OF_RANGE,
    });
  });

  it('resume un hábito activo con hoy pendiente y ayer marcado', () => {
    const habit = makeHabit('2026-12-01');

    expect(getHabitMetrics(habit, range('2026-12-01', 8), TODAY)).toEqual({
      isArchived: false,
      cutoff: TODAY,
      currentStreak: 8,
      bestStreak: 8,
      totalCompletions: 8,
      todayStatus: CALENDAR_STATUS.PENDING,
    });
  });

  it('coincide con las funciones individuales', () => {
    const habit = makeHabit('2026-11-20', [{ from: '2026-12-05', to: '2026-12-06' }]);
    const marks = [...range('2026-11-20', 10), ...range('2026-12-07', 2)];

    expect(getHabitMetrics(habit, marks, TODAY)).toEqual({
      isArchived: isHabitArchived(habit),
      cutoff: getCutoffDate(habit, TODAY),
      currentStreak: calculateCurrentStreak(habit, marks, TODAY),
      bestStreak: calculateBestStreak(habit, marks, TODAY),
      totalCompletions: calculateTotalCompletions(habit, marks, TODAY),
      todayStatus: getTodayStatus(habit, marks, TODAY),
    });
  });

  it('lanza errores con entradas inválidas', () => {
    expect(() => getHabitMetrics(null, [], TODAY)).toThrow(TypeError);
    expect(() => getHabitMetrics(makeHabit(TODAY), null, TODAY)).toThrow(TypeError);
    expect(() => getHabitMetrics(makeHabit(TODAY), [], '2026-02-29')).toThrow(RangeError);
  });
});
