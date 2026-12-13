/**
 * Calendar strip: the last 30 civil dates for one habit. State is conveyed by
 * a symbol and an accessible label, never by color alone (RF-18, RF-19, RF-26).
 */

import { parseCivilDate } from '../domain/dates.js';
import { CALENDAR_STATUS, getCalendarDays } from '../domain/streak.js';
import { createElement } from './dom.js';

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const MONTHS_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

const STATUS_LABELS = {
  [CALENDAR_STATUS.COMPLETED]: 'completado',
  [CALENDAR_STATUS.MISSED]: 'no completado',
  [CALENDAR_STATUS.PENDING]: 'pendiente',
  [CALENDAR_STATUS.OUT_OF_RANGE]: 'fuera de seguimiento',
};

const STATUS_SYMBOLS = {
  [CALENDAR_STATUS.COMPLETED]: '✓',
  [CALENDAR_STATUS.MISSED]: '×',
  [CALENDAR_STATUS.PENDING]: '○',
  [CALENDAR_STATUS.OUT_OF_RANGE]: '–',
};

const LEGEND = [
  { status: CALENDAR_STATUS.COMPLETED, label: 'Completado' },
  { status: CALENDAR_STATUS.MISSED, label: 'No completado' },
  { status: CALENDAR_STATUS.PENDING, label: 'Pendiente' },
  { status: CALENDAR_STATUS.OUT_OF_RANGE, label: 'Fuera de seguimiento' },
];

function weekdayFor(parts) {
  // setUTCFullYear avoids the 0-99 year mapping of Date.UTC.
  const date = new Date(Date.UTC(0, 0, 1));
  date.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  return WEEKDAYS[date.getUTCDay()];
}

/**
 * Full Spanish label for a civil date, e.g. "jueves, 9 de diciembre de 2026".
 *
 * @param {string} date Civil date in `YYYY-MM-DD` format.
 * @returns {string} Human-readable label, or the original value when invalid.
 */
export function formatCivilDateLabel(date) {
  const parts = parseCivilDate(date);
  if (parts === null) return date;

  return `${weekdayFor(parts)}, ${parts.day} de ${MONTHS[parts.month - 1]} de ${parts.year}`;
}

/**
 * Compact Spanish label for a civil date, e.g. "9 dic 2026".
 *
 * @param {string} date Civil date in `YYYY-MM-DD` format.
 * @returns {string} Short human-readable label, or the original value.
 */
export function formatShortCivilDate(date) {
  const parts = parseCivilDate(date);
  if (parts === null) return date;

  return `${parts.day} ${MONTHS_SHORT[parts.month - 1]} ${parts.year}`;
}

function createDayCell({ date, status }, today) {
  const parts = parseCivilDate(date);
  const label = parts === null ? date : formatCivilDateLabel(date);
  const cell = createElement('li', {
    className: `calendar__day calendar__day--${status}`,
    dataset: { date, status },
    attrs: {
      'aria-label': `${label}: ${STATUS_LABELS[status] ?? status}`,
      'aria-current': date === today ? 'date' : undefined,
      title: `${label}: ${STATUS_LABELS[status] ?? status}`,
    },
  });

  cell.append(
    createElement('span', {
      className: 'calendar__number',
      text: parts === null ? date : String(parts.day),
      attrs: { 'aria-hidden': 'true' },
    }),
    createElement('span', {
      className: 'calendar__symbol',
      text: STATUS_SYMBOLS[status] ?? '',
      attrs: { 'aria-hidden': 'true' },
    }),
  );

  return cell;
}

function createLegend() {
  const legend = createElement('ul', {
    className: 'calendar__legend',
    attrs: { 'aria-label': 'Leyenda de estados del calendario' },
  });

  for (const { status, label } of LEGEND) {
    legend.append(
      createElement('li', {
        className: 'calendar__legend-item',
        children: [
          createElement('span', {
            className: 'calendar__legend-symbol',
            text: STATUS_SYMBOLS[status],
            attrs: { 'aria-hidden': 'true' },
          }),
          createElement('span', { text: label }),
        ],
      }),
    );
  }

  return legend;
}

/**
 * Build the 30-day calendar strip for a habit.
 *
 * @param {object} habit Habit with `name`, `createdAt` and `archivePeriods`.
 * @param {string[]} completions Completed civil dates for the habit.
 * @param {string} today Current civil date.
 * @returns {HTMLElement} Calendar section.
 */
export function createCalendar(habit, completions, today) {
  const days = getCalendarDays(habit, completions, today);
  const first = days[0]?.date;
  const last = days.at(-1)?.date;
  const range =
    first === undefined || last === undefined
      ? ''
      : `Del ${formatShortCivilDate(first)} al ${formatShortCivilDate(last)}`;

  const list = createElement('ol', { className: 'calendar__days' });
  for (const day of days) list.append(createDayCell(day, today));

  return createElement('section', {
    className: 'calendar',
    attrs: { 'aria-label': `Calendario de los últimos 30 días de ${habit.name}` },
    children: [
      createElement('p', {
        className: 'calendar__caption',
        children: [
          createElement('span', { text: 'Últimos 30 días' }),
          range === '' ? null : createElement('span', { text: range }),
        ],
      }),
      list,
      createLegend(),
    ],
  });
}
