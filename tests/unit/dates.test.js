import { describe, expect, it } from 'vitest';
import {
  CALENDAR_WINDOW_DAYS,
  addDays,
  diffDays,
  formatCivilDate,
  isValidCivilDate,
  lastNDays,
  parseCivilDate,
  todayLocal,
} from '../../src/domain/dates.js';

describe('parseCivilDate', () => {
  it('parsea fechas civiles válidas', () => {
    expect(parseCivilDate('2026-12-09')).toEqual({ year: 2026, month: 12, day: 9 });
    expect(parseCivilDate('0001-01-01')).toEqual({ year: 1, month: 1, day: 1 });
    expect(parseCivilDate('9999-12-31')).toEqual({ year: 9999, month: 12, day: 31 });
  });

  it('acepta el 29 de febrero solo en años bisiestos', () => {
    expect(parseCivilDate('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseCivilDate('2000-02-29')).toEqual({ year: 2000, month: 2, day: 29 });
    expect(parseCivilDate('2026-02-29')).toBeNull();
    expect(parseCivilDate('1900-02-29')).toBeNull();
  });

  it('rechaza meses y días fuera de rango', () => {
    for (const value of [
      '2026-00-10',
      '2026-13-01',
      '2026-12-00',
      '2026-12-32',
      '2026-04-31',
      '2024-02-30',
      '2026-11-31',
    ]) {
      expect(parseCivilDate(value), value).toBeNull();
    }
  });

  it('rechaza formatos distintos de YYYY-MM-DD', () => {
    for (const value of [
      '',
      ' ',
      '2026-1-1',
      ' 2026-12-09',
      '2026-12-09 ',
      '2026/12/09',
      '09-12-2026',
      '2026-12-09T00:00:00',
      '2026-12-09T00:00:00.000Z',
      '20261209',
      'abcdefgh',
    ]) {
      expect(parseCivilDate(value), value).toBeNull();
    }
  });

  it('rechaza años fuera de 0001–9999', () => {
    expect(parseCivilDate('0000-01-01')).toBeNull();
    expect(parseCivilDate('10000-01-01')).toBeNull();
    expect(parseCivilDate('-001-01-01')).toBeNull();
  });

  it('rechaza valores que no son cadenas', () => {
    for (const value of [null, undefined, 20261209, true, {}, [], new Date()]) {
      expect(parseCivilDate(value)).toBeNull();
    }
  });
});

describe('formatCivilDate', () => {
  it('formatea con ceros a la izquierda', () => {
    expect(formatCivilDate({ year: 2026, month: 12, day: 9 })).toBe('2026-12-09');
    expect(formatCivilDate({ year: 1, month: 1, day: 1 })).toBe('0001-01-01');
    expect(formatCivilDate({ year: 9999, month: 12, day: 31 })).toBe('9999-12-31');
  });

  it('hace ida y vuelta con parseCivilDate', () => {
    for (const value of ['2026-12-09', '2024-02-29', '0001-01-01', '9999-12-31']) {
      expect(formatCivilDate(parseCivilDate(value))).toBe(value);
    }
  });

  it('lanza RangeError si las partes no son una fecha real', () => {
    for (const parts of [
      null,
      undefined,
      '2026-12-09',
      { year: 2026, month: 13, day: 1 },
      { year: 2026, month: 0, day: 1 },
      { year: 2026, month: 2, day: 29 },
      { year: 2026, month: 12, day: 0 },
      { year: 0, month: 1, day: 1 },
      { year: 2026, month: 1, day: 1.5 },
      { year: 2026, month: '12', day: 9 },
    ]) {
      expect(() => formatCivilDate(parts)).toThrow(RangeError);
    }
  });
});

describe('isValidCivilDate', () => {
  it('resume la validez del parseo', () => {
    expect(isValidCivilDate('2026-12-09')).toBe(true);
    expect(isValidCivilDate('2024-02-29')).toBe(true);
    expect(isValidCivilDate('2026-02-29')).toBe(false);
    expect(isValidCivilDate('2026-1-1')).toBe(false);
    expect(isValidCivilDate(null)).toBe(false);
  });
});

describe('todayLocal', () => {
  it('usa la fecha local de un reloj fijo', () => {
    expect(todayLocal(new Date(2026, 11, 9, 23, 59, 59, 999))).toBe('2026-12-09');
    expect(todayLocal(new Date(2026, 11, 10, 0, 0, 0, 0))).toBe('2026-12-10');
  });

  it('no se desplaza por la zona horaria en los bordes del día y del año', () => {
    expect(todayLocal(new Date(2026, 0, 1, 0, 30))).toBe('2026-01-01');
    expect(todayLocal(new Date(2026, 11, 31, 23, 30))).toBe('2026-12-31');
  });

  it('respeta el 29 de febrero', () => {
    expect(todayLocal(new Date(2024, 1, 29, 12, 0))).toBe('2024-02-29');
  });

  it('lanza TypeError con un reloj inválido', () => {
    expect(() => todayLocal(new Date(Number.NaN))).toThrow(TypeError);
    expect(() => todayLocal(null)).toThrow(TypeError);
    expect(() => todayLocal('2026-12-09')).toThrow(TypeError);
  });
});

describe('addDays', () => {
  it('suma y resta días dentro del mes', () => {
    expect(addDays('2026-12-09', 0)).toBe('2026-12-09');
    expect(addDays('2026-12-09', 1)).toBe('2026-12-10');
    expect(addDays('2026-12-09', -1)).toBe('2026-12-08');
    expect(addDays('2026-12-09', -10)).toBe('2026-11-29');
  });

  it('cruza cambios de mes', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-04-30', 1)).toBe('2026-05-01');
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
  });

  it('cruza cambios de año', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('respeta los años bisiestos', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2024-02-28', 2)).toBe('2024-03-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(addDays('2024-01-01', 365)).toBe('2024-12-31');
    expect(addDays('2025-02-28', 1)).toBe('2025-03-01');
    expect(addDays('2025-03-01', -1)).toBe('2025-02-28');
  });

  it('admite saltos de varios años', () => {
    expect(addDays('2024-02-29', 1461)).toBe('2028-02-29');
    expect(addDays('2028-02-29', -1461)).toBe('2024-02-29');
  });

  it('lanza RangeError si la fecha de partida no es válida', () => {
    for (const value of ['2026-02-29', '2026-12-09T00:00:00', '2026-1-1', null]) {
      expect(() => addDays(value, 1)).toThrow(RangeError);
    }
  });

  it('lanza TypeError si el desplazamiento no es entero', () => {
    for (const amount of [1.5, Number.NaN, '1', null, undefined]) {
      expect(() => addDays('2026-12-09', amount)).toThrow(TypeError);
    }
  });

  it('lanza RangeError si el resultado sale de 0001–9999', () => {
    expect(() => addDays('9999-12-31', 1)).toThrow(RangeError);
    expect(() => addDays('0001-01-01', -1)).toThrow(RangeError);
  });
});

describe('diffDays', () => {
  it('calcula diferencias dentro del mes', () => {
    expect(diffDays('2026-12-09', '2026-12-09')).toBe(0);
    expect(diffDays('2026-12-09', '2026-12-10')).toBe(1);
    expect(diffDays('2026-12-10', '2026-12-09')).toBe(-1);
  });

  it('calcula diferencias entre meses y años', () => {
    expect(diffDays('2026-01-31', '2026-02-01')).toBe(1);
    expect(diffDays('2026-12-31', '2027-01-01')).toBe(1);
    expect(diffDays('2025-12-31', '2026-01-01')).toBe(1);
    expect(diffDays('2026-01-01', '2027-01-01')).toBe(365);
  });

  it('respeta los años bisiestos', () => {
    expect(diffDays('2024-01-01', '2025-01-01')).toBe(366);
    expect(diffDays('2024-02-28', '2024-03-01')).toBe(2);
    expect(diffDays('2024-02-29', '2024-03-01')).toBe(1);
    expect(diffDays('2026-02-28', '2026-03-01')).toBe(1);
  });

  it('es inversa de addDays', () => {
    for (const amount of [-400, -31, -1, 0, 1, 29, 365, 800]) {
      const from = '2024-02-28';
      const to = addDays(from, amount);
      expect(diffDays(from, to)).toBe(amount);
      expect(diffDays(to, from)).toBe(amount === 0 ? 0 : -amount);
    }
  });

  it('lanza RangeError si alguna fecha no es válida', () => {
    expect(() => diffDays('2026-12-09', '2026-02-29')).toThrow(RangeError);
    expect(() => diffDays('2026-1-1', '2026-12-09')).toThrow(RangeError);
    expect(() => diffDays(null, '2026-12-09')).toThrow(RangeError);
  });
});

describe('lastNDays', () => {
  it('expone la ventana de calendario de 30 días', () => {
    expect(CALENDAR_WINDOW_DAYS).toBe(30);
  });

  it('devuelve 30 días consecutivos que incluyen hoy', () => {
    const days = lastNDays('2026-12-09');

    expect(days).toHaveLength(30);
    expect(days[0]).toBe('2026-11-10');
    expect(days.at(-1)).toBe('2026-12-09');
    expect(days).toContain('2026-12-09');

    for (let index = 1; index < days.length; index += 1) {
      expect(diffDays(days[index - 1], days[index])).toBe(1);
    }
  });

  it('cruza el fin de mes', () => {
    const days = lastNDays('2026-03-01');
    expect(days).toHaveLength(30);
    expect(days[0]).toBe('2026-01-31');
    expect(days.at(-1)).toBe('2026-03-01');
  });

  it('cruza el cambio de año', () => {
    const days = lastNDays('2026-01-01');
    expect(days).toHaveLength(30);
    expect(days[0]).toBe('2025-12-03');
    expect(days.at(-1)).toBe('2026-01-01');
  });

  it('cruza un 29 de febrero', () => {
    const days = lastNDays('2024-03-01');
    expect(days).toHaveLength(30);
    expect(days[0]).toBe('2024-02-01');
    expect(days).toContain('2024-02-29');
    expect(days.at(-1)).toBe('2024-03-01');
  });

  it('admite ventanas de otro tamaño', () => {
    expect(lastNDays('2026-12-09', 7)).toEqual([
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ]);
    expect(lastNDays('2026-12-09', 1)).toEqual(['2026-12-09']);
    expect(lastNDays('2026-12-09', 0)).toEqual([]);
  });

  it('lanza RangeError si la fecha final no es válida', () => {
    expect(() => lastNDays('2026-02-29')).toThrow(RangeError);
    expect(() => lastNDays(20261209)).toThrow(RangeError);
  });

  it('lanza TypeError si el tamaño no es un entero no negativo', () => {
    for (const count of [-1, 1.5, Number.NaN, '30', null]) {
      expect(() => lastNDays('2026-12-09', count)).toThrow(TypeError);
    }
  });
});
