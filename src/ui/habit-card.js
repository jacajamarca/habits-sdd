/**
 * Habit card: today's state, metrics, actions and the 30-day calendar. Active
 * and archived cards share the presentation but expose different actions
 * (RF-08, RF-11, RF-12, RF-18, RF-19).
 */

import { CALENDAR_STATUS, getHabitMetrics } from '../domain/streak.js';
import { createCalendar, formatShortCivilDate } from './calendar.js';
import { createButton, createElement } from './dom.js';

const TODAY_TEXT = {
  [CALENDAR_STATUS.COMPLETED]: 'Completado hoy',
  [CALENDAR_STATUS.MISSED]: 'No completado hoy',
  [CALENDAR_STATUS.PENDING]: 'Pendiente hoy',
  [CALENDAR_STATUS.OUT_OF_RANGE]: 'Fuera de seguimiento hoy',
};

function formatDays(count) {
  return count === 1 ? '1 día' : `${count} días`;
}

function archiveStart(habit) {
  const openPeriod = habit.archivePeriods.find((period) => period.to === null);
  return openPeriod?.from ?? habit.archivePeriods.at(-1)?.from ?? null;
}

function createMetric(label, value) {
  return createElement('div', {
    className: 'habit-card__metric',
    children: [createElement('dt', { text: label }), createElement('dd', { text: value })],
  });
}

function createActions({ habit, metrics, archived, position, readOnly }) {
  const actions = createElement('div', { className: 'habit-card__actions' });

  if (!archived) {
    const completed = metrics.todayStatus === CALENDAR_STATUS.COMPLETED;
    const toggleLabel = completed ? 'Desmarcar hoy' : 'Marcar hoy';

    actions.append(
      createButton({
        label: toggleLabel,
        action: 'toggle-today',
        habitId: habit.id,
        focusKey: `toggle:${habit.id}`,
        ariaLabel: `${toggleLabel}: ${habit.name}`,
        pressed: completed,
        disabled: readOnly || metrics.todayStatus === CALENDAR_STATUS.OUT_OF_RANGE,
        className: completed ? 'button button--success' : 'button',
      }),
    );
  }

  actions.append(
    createButton({
      label: 'Renombrar',
      action: 'rename',
      habitId: habit.id,
      focusKey: `rename:${habit.id}`,
      ariaLabel: `Renombrar ${habit.name}`,
      disabled: readOnly,
      className: 'button button--secondary',
    }),
  );

  actions.append(
    archived
      ? createButton({
          label: 'Desarchivar',
          action: 'unarchive',
          habitId: habit.id,
          focusKey: `unarchive:${habit.id}`,
          ariaLabel: `Desarchivar ${habit.name}`,
          disabled: readOnly,
          className: 'button button--secondary',
        })
      : createButton({
          label: 'Archivar',
          action: 'archive',
          habitId: habit.id,
          focusKey: `archive:${habit.id}`,
          ariaLabel: `Archivar ${habit.name}`,
          disabled: readOnly,
          className: 'button button--secondary',
        }),
  );

  if (!archived) {
    actions.append(
      createButton({
        label: '↑',
        action: 'move-up',
        habitId: habit.id,
        focusKey: `move-up:${habit.id}`,
        focusFallback: `move-down:${habit.id}`,
        ariaLabel: `Subir ${habit.name}`,
        disabled: readOnly || position.first,
        className: 'button button--icon button--ghost',
      }),
      createButton({
        label: '↓',
        action: 'move-down',
        habitId: habit.id,
        focusKey: `move-down:${habit.id}`,
        focusFallback: `move-up:${habit.id}`,
        ariaLabel: `Bajar ${habit.name}`,
        disabled: readOnly || position.last,
        className: 'button button--icon button--ghost',
      }),
    );
  }

  actions.append(
    createButton({
      label: 'Eliminar',
      action: 'delete',
      habitId: habit.id,
      focusKey: `delete:${habit.id}`,
      ariaLabel: `Eliminar ${habit.name}`,
      disabled: readOnly,
      className: 'button button--ghost button--danger-text',
    }),
  );

  return actions;
}

/**
 * Build a habit card.
 *
 * @param {{
 *   habit: object,
 *   completions: string[],
 *   today: string,
 *   index: number,
 *   archived?: boolean,
 *   position?: { first: boolean, last: boolean },
 *   readOnly?: boolean,
 * }} options Card data.
 * @returns {HTMLElement} Card article.
 */
export function createHabitCard({
  habit,
  completions,
  today,
  index,
  archived = false,
  position = { first: true, last: true },
  readOnly = false,
}) {
  const metrics = getHabitMetrics(habit, completions, today);
  const titleId = `habit-title-${archived ? 'archived' : 'active'}-${index}`;
  const start = archived ? archiveStart(habit) : null;

  const statusText = archived
    ? start === null
      ? 'Archivado'
      : `Archivado desde el ${formatShortCivilDate(start)}`
    : (TODAY_TEXT[metrics.todayStatus] ?? 'Sin estado para hoy');

  const card = createElement('article', {
    className: `habit-card${archived ? ' habit-card--archived' : ''}`,
    dataset: { habitId: habit.id },
    attrs: { 'aria-labelledby': titleId },
  });

  const metricsList = createElement('dl', {
    className: 'habit-card__metrics',
    children: [
      createMetric('Racha actual', formatDays(metrics.currentStreak)),
      createMetric('Mejor racha', formatDays(metrics.bestStreak)),
      createMetric('Días completados', formatDays(metrics.totalCompletions)),
    ],
  });

  card.append(
    createElement('div', {
      className: 'habit-card__header',
      children: [
        createElement('h3', {
          className: 'habit-card__title',
          text: habit.name,
          attrs: { id: titleId },
        }),
        createElement('p', {
          className: `habit-card__today habit-card__today--${archived ? 'archived' : metrics.todayStatus}`,
          text: statusText,
          dataset: { status: archived ? 'archived' : metrics.todayStatus },
        }),
      ],
    }),
    metricsList,
    archived
      ? createElement('p', {
          className: 'habit-card__frozen',
          text: `Métricas congeladas a ${formatShortCivilDate(metrics.cutoff)}.`,
        })
      : null,
    createActions({ habit, metrics, archived, position, readOnly }),
    createCalendar(habit, completions, today),
  );

  return card;
}
