/**
 * Civil date helpers: dates are plain `YYYY-MM-DD` strings on the local
 * calendar, without hours, time zones or DST. The module is pure: it never
 * reads the system clock unless the caller omits the injectable `now`.
 */

const CIVIL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MIN_YEAR = 1;
const MAX_YEAR = 9999;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

/** Number of civil dates shown by the calendar window (RF-18). */
export const CALENDAR_WINDOW_DAYS = 30;

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  return 31;
}

function isValidParts({ year, month, day }) {
  return (
    Number.isInteger(year) &&
    year >= MIN_YEAR &&
    year <= MAX_YEAR &&
    Number.isInteger(month) &&
    month >= 1 &&
    month <= 12 &&
    Number.isInteger(day) &&
    day >= 1 &&
    day <= daysInMonth(year, month)
  );
}

function toUtcTime({ year, month, day }) {
  // Build the instant from the civil components in UTC so month/year
  // arithmetic never depends on the host time zone.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return date.getTime();
}

function fromUtcTime(time) {
  const date = new Date(time);
  const parts = {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };

  if (!isValidParts(parts)) {
    throw new RangeError(`Civil date out of range: ${parts.year}-${parts.month}-${parts.day}`);
  }

  return parts;
}

function requireCivilDate(value) {
  const parts = parseCivilDate(value);
  if (parts === null) {
    throw new RangeError(`Invalid civil date: ${String(value)}`);
  }
  return parts;
}

function pad(value, length) {
  return String(value).padStart(length, '0');
}

/**
 * Parse a strict civil date string.
 *
 * @param {unknown} value Candidate in `YYYY-MM-DD` format.
 * @returns {{ year: number, month: number, day: number } | null} Parts of a
 *   real calendar date, or `null` when the value is not one.
 */
export function parseCivilDate(value) {
  if (typeof value !== 'string') return null;

  const match = CIVIL_DATE_PATTERN.exec(value);
  if (match === null) return null;

  const parts = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };

  return isValidParts(parts) ? parts : null;
}

/**
 * Format civil date parts as `YYYY-MM-DD`.
 *
 * @param {{ year: number, month: number, day: number }} parts Date components.
 * @returns {string} The zero-padded civil date.
 * @throws {RangeError} When the parts do not describe a real calendar date.
 */
export function formatCivilDate(parts) {
  if (parts === null || typeof parts !== 'object' || !isValidParts(parts)) {
    throw new RangeError('Invalid civil date parts');
  }

  return `${pad(parts.year, 4)}-${pad(parts.month, 2)}-${pad(parts.day, 2)}`;
}

/**
 * Check whether a value is a strict, real civil date string.
 *
 * @param {unknown} value Candidate value.
 * @returns {boolean} `true` when the value parses as a civil date.
 */
export function isValidCivilDate(value) {
  return parseCivilDate(value) !== null;
}

/**
 * Local civil date for an injectable clock.
 *
 * @param {Date} [now] Clock instant; defaults to the current time.
 * @returns {string} Today's local date in `YYYY-MM-DD` format.
 * @throws {TypeError} When `now` is not a valid `Date`.
 */
export function todayLocal(now = new Date()) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new TypeError('now must be a valid Date');
  }

  return formatCivilDate({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  });
}

/**
 * Add (or subtract) whole days to a civil date.
 *
 * @param {string} date Civil date in `YYYY-MM-DD` format.
 * @param {number} amount Days to add; negative values subtract.
 * @returns {string} The resulting civil date.
 * @throws {RangeError} When `date` is invalid or the result leaves years 1–9999.
 * @throws {TypeError} When `amount` is not an integer.
 */
export function addDays(date, amount) {
  if (!Number.isInteger(amount)) {
    throw new TypeError('amount must be an integer');
  }

  const parts = requireCivilDate(date);
  const shifted = toUtcTime(parts) + amount * MILLISECONDS_PER_DAY;
  return formatCivilDate(fromUtcTime(shifted));
}

/**
 * Difference in whole days between two civil dates.
 *
 * @param {string} from Earlier civil date.
 * @param {string} to Later civil date.
 * @returns {number} `to - from`, positive when `to` is later.
 * @throws {RangeError} When either date is invalid.
 */
export function diffDays(from, to) {
  const fromParts = requireCivilDate(from);
  const toParts = requireCivilDate(to);
  return (toUtcTime(toParts) - toUtcTime(fromParts)) / MILLISECONDS_PER_DAY;
}

/**
 * Build the last `count` civil dates ending today, oldest first.
 *
 * @param {string} today Civil date in `YYYY-MM-DD` format.
 * @param {number} [count] Number of days in the window; defaults to 30.
 * @returns {string[]} Consecutive civil dates ending at `today`.
 * @throws {RangeError} When `today` is invalid.
 * @throws {TypeError} When `count` is not a non-negative integer.
 */
export function lastNDays(today, count = CALENDAR_WINDOW_DAYS) {
  requireCivilDate(today);

  if (!Number.isInteger(count) || count < 0) {
    throw new TypeError('count must be a non-negative integer');
  }

  return Array.from({ length: count }, (_, index) => addDays(today, index - count + 1));
}
