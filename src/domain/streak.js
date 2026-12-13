/**
 * Streak domain: eligible-day sequence, current/best streaks, totals and
 * calendar states. Pure module: it never touches the DOM or storage and
 * receives the current civil date as an injected parameter.
 */

import { addDays, diffDays, isValidCivilDate, lastNDays } from './dates.js';

/** Calendar and today states (RF-18, RF-19). */
export const CALENDAR_STATUS = Object.freeze({
  COMPLETED: 'completed',
  MISSED: 'missed',
  PENDING: 'pending',
  OUT_OF_RANGE: 'out-of-range',
});

function requireCivilDate(value) {
  if (!isValidCivilDate(value)) {
    throw new RangeError(`Invalid civil date: ${String(value)}`);
  }
  return value;
}

function requireHabit(habit) {
  if (habit === null || typeof habit !== 'object') {
    throw new TypeError('habit must be an object');
  }
  if (!Array.isArray(habit.archivePeriods)) {
    throw new TypeError('habit.archivePeriods must be an array');
  }
  requireCivilDate(habit.createdAt);
  return habit;
}

function requireCompletions(completions) {
  if (!Array.isArray(completions)) {
    throw new TypeError('completions must be an array');
  }
  return new Set(completions);
}

function isDateInArchivePeriod(habit, date) {
  return habit.archivePeriods.some(
    (period) => date >= period.from && (period.to === null || date <= period.to),
  );
}

function countBackwards(eligibleDates, completionSet, startIndex) {
  let streak = 0;

  for (let index = startIndex; index >= 0; index -= 1) {
    if (!completionSet.has(eligibleDates[index])) break;
    streak += 1;
  }

  return streak;
}

/**
 * Whether the habit currently has an open archive period (RF-03, RF-04).
 *
 * @param {object} habit Habit with `createdAt` and `archivePeriods`.
 * @returns {boolean} `true` when the habit is archived.
 */
export function isHabitArchived(habit) {
  requireHabit(habit);
  return habit.archivePeriods.some((period) => period.to === null);
}

/**
 * Last eligible date for a habit (RF-04, RF-05, RF-19).
 *
 * @param {object} habit Habit with `createdAt` and `archivePeriods`.
 * @param {string} today Current civil date.
 * @returns {string} Today when active, or the day before the open archive starts.
 */
export function getCutoffDate(habit, today) {
  requireHabit(habit);
  requireCivilDate(today);

  const openPeriod = habit.archivePeriods.find((period) => period.to === null);
  return openPeriod ? addDays(openPeriod.from, -1) : today;
}

/**
 * Whether a date is eligible for tracking: between creation and the cutoff and
 * outside every archive period.
 *
 * @param {object} habit Habit with `createdAt` and `archivePeriods`.
 * @param {string} date Civil date to test.
 * @param {string} today Current civil date.
 * @returns {boolean} `true` when the date counts for streaks.
 */
export function isDateEligible(habit, date, today) {
  requireHabit(habit);
  requireCivilDate(date);

  const cutoff = getCutoffDate(habit, today);
  return date >= habit.createdAt && date <= cutoff && !isDateInArchivePeriod(habit, date);
}

/**
 * Eligible dates of a habit, oldest first, excluding archive periods and days
 * after the cutoff.
 *
 * @param {object} habit Habit with `createdAt` and `archivePeriods`.
 * @param {string} today Current civil date.
 * @returns {string[]} Consecutive eligible civil dates.
 */
export function getEligibleDates(habit, today) {
  requireHabit(habit);

  const cutoff = getCutoffDate(habit, today);
  if (cutoff < habit.createdAt) return [];

  const length = diffDays(habit.createdAt, cutoff) + 1;
  const dates = [];

  for (let index = 0; index < length; index += 1) {
    const date = addDays(habit.createdAt, index);
    if (!isDateInArchivePeriod(habit, date)) dates.push(date);
  }

  return dates;
}

/**
 * Current streak over the eligible sequence (RF-15). The run ends today or
 * yesterday; archived days are skipped, so they neither add nor break it.
 *
 * @param {object} habit Habit with `createdAt` and `archivePeriods`.
 * @param {string[]} completions Completed civil dates for this habit.
 * @param {string} today Current civil date.
 * @returns {number} Length of the current streak, or 0 when it is broken.
 */
export function calculateCurrentStreak(habit, completions, today) {
  requireHabit(habit);

  const completionSet = requireCompletions(completions);
  const eligibleDates = getEligibleDates(habit, today);
  if (eligibleDates.length === 0) return 0;

  const lastIndex = eligibleDates.length - 1;
  if (completionSet.has(eligibleDates[lastIndex])) {
    return countBackwards(eligibleDates, completionSet, lastIndex);
  }

  const previousDate = addDays(getCutoffDate(habit, today), -1);
  const previousIndex = eligibleDates.lastIndexOf(previousDate);
  if (previousIndex === -1 || !completionSet.has(previousDate)) return 0;

  return countBackwards(eligibleDates, completionSet, previousIndex);
}

/**
 * Longest run of completed eligible days, including the current streak (RF-16).
 *
 * @param {object} habit Habit with `createdAt` and `archivePeriods`.
 * @param {string[]} completions Completed civil dates for this habit.
 * @param {string} today Current civil date.
 * @returns {number} Best streak length, or 0 when there are no marks.
 */
export function calculateBestStreak(habit, completions, today) {
  const completionSet = requireCompletions(completions);
  const eligibleDates = getEligibleDates(habit, today);

  let best = 0;
  let run = 0;

  for (const date of eligibleDates) {
    if (completionSet.has(date)) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }

  return best;
}

/**
 * Number of distinct completed days between creation and the cutoff (RF-17).
 *
 * @param {object} habit Habit with `createdAt` and `archivePeriods`.
 * @param {string[]} completions Completed civil dates for this habit.
 * @param {string} today Current civil date.
 * @returns {number} Total completed days without duplicates.
 */
export function calculateTotalCompletions(habit, completions, today) {
  requireHabit(habit);

  const completionSet = requireCompletions(completions);
  const cutoff = getCutoffDate(habit, today);

  let total = 0;
  for (const date of completionSet) {
    if (date >= habit.createdAt && date <= cutoff) total += 1;
  }

  return total;
}

/**
 * State of today for a habit card (RF-18).
 *
 * @param {object} habit Habit with `createdAt` and `archivePeriods`.
 * @param {string[]} completions Completed civil dates for this habit.
 * @param {string} today Current civil date.
 * @returns {'completed' | 'pending' | 'out-of-range'} Today's status.
 */
export function getTodayStatus(habit, completions, today) {
  requireHabit(habit);

  const completionSet = requireCompletions(completions);
  if (!isDateEligible(habit, today, today)) return CALENDAR_STATUS.OUT_OF_RANGE;

  return completionSet.has(today) ? CALENDAR_STATUS.COMPLETED : CALENDAR_STATUS.PENDING;
}

/**
 * Calendar strip for the last 30 civil dates, oldest first (RF-18, RF-19).
 *
 * @param {object} habit Habit with `createdAt` and `archivePeriods`.
 * @param {string[]} completions Completed civil dates for this habit.
 * @param {string} today Current civil date.
 * @returns {{ date: string, status: string }[]} Dates with their status.
 */
export function getCalendarDays(habit, completions, today) {
  requireHabit(habit);

  const completionSet = requireCompletions(completions);
  const cutoff = getCutoffDate(habit, today);

  return lastNDays(today).map((date) => {
    if (date < habit.createdAt || date > cutoff || isDateInArchivePeriod(habit, date)) {
      return { date, status: CALENDAR_STATUS.OUT_OF_RANGE };
    }
    if (completionSet.has(date)) {
      return { date, status: CALENDAR_STATUS.COMPLETED };
    }
    if (date === today) {
      return { date, status: CALENDAR_STATUS.PENDING };
    }
    return { date, status: CALENDAR_STATUS.MISSED };
  });
}

/**
 * Single metrics selector for a habit card (RF-15, RF-16, RF-17, RF-18).
 *
 * @param {object} habit Habit with `createdAt` and `archivePeriods`.
 * @param {string[]} completions Completed civil dates for this habit.
 * @param {string} today Current civil date.
 * @returns {{
 *   isArchived: boolean,
 *   cutoff: string,
 *   currentStreak: number,
 *   bestStreak: number,
 *   totalCompletions: number,
 *   todayStatus: string,
 * }} Metrics calculated from the current date and history.
 */
export function getHabitMetrics(habit, completions, today) {
  requireHabit(habit);

  return {
    isArchived: isHabitArchived(habit),
    cutoff: getCutoffDate(habit, today),
    currentStreak: calculateCurrentStreak(habit, completions, today),
    bestStreak: calculateBestStreak(habit, completions, today),
    totalCompletions: calculateTotalCompletions(habit, completions, today),
    todayStatus: getTodayStatus(habit, completions, today),
  };
}
