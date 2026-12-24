import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { ru } from "date-fns/locale";

export type DateRange = {
  from: Date;
  to: Date;
};

function zonedMidnight(day: string, timeZone: string): Date {
  return fromZonedTime(`${day}T00:00:00`, timeZone);
}

function parseYearMonth(value: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/u.exec(value);
  if (!match?.[1] || !match[2]) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null;
  return { year, month };
}

function parseYearMonthDay(
  value: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
  if (!match?.[1] || !match[2] || !match[3]) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (
    year < 2000 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function startOfZonedDay(date: Date, timeZone: string): Date {
  return zonedMidnight(
    formatInTimeZone(date, timeZone, "yyyy-MM-dd"),
    timeZone,
  );
}

export function addZonedDays(date: Date, days: number, timeZone: string): Date {
  const day = formatInTimeZone(date, timeZone, "yyyy-MM-dd");
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(day);
  if (!match?.[1] || !match[2] || !match[3]) {
    throw new Error(`Unable to read calendar day: ${day}`);
  }
  const shifted = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days),
  );
  const yyyy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(shifted.getUTCDate()).padStart(2, "0");
  return zonedMidnight(`${yyyy}-${mm}-${dd}`, timeZone);
}

export function todayRange(timeZone: string, now = new Date()): DateRange {
  const from = startOfZonedDay(now, timeZone);
  return { from, to: addZonedDays(from, 1, timeZone) };
}

export function dayRange(
  year: number,
  month: number,
  day: number,
  timeZone: string,
): DateRange {
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  const from = zonedMidnight(`${year}-${mm}-${dd}`, timeZone);
  return { from, to: addZonedDays(from, 1, timeZone) };
}

export function monthRange(
  year: number,
  month: number,
  timeZone: string,
): DateRange {
  const mm = String(month).padStart(2, "0");
  const from = zonedMidnight(`${year}-${mm}-01`, timeZone);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMm = String(nextMonth).padStart(2, "0");
  return { from, to: zonedMidnight(`${nextYear}-${nextMm}-01`, timeZone) };
}

export function currentMonthParts(
  timeZone: string,
  now = new Date(),
): { year: number; month: number } {
  const parsed = parseYearMonth(formatInTimeZone(now, timeZone, "yyyy-MM"));
  if (!parsed) {
    throw new Error("Unable to read the current month");
  }
  return parsed;
}

export function currentMonthRange(
  timeZone: string,
  now = new Date(),
): DateRange {
  const { year, month } = currentMonthParts(timeZone, now);
  return monthRange(year, month, timeZone);
}

export function parseMonthKey(
  key: string,
): { year: number; month: number } | null {
  return parseYearMonth(key);
}

export function parseDayKey(
  key: string,
): { year: number; month: number; day: number } | null {
  return parseYearMonthDay(key);
}

export function zonedMonthKey(date: Date, timeZone: string): string {
  return formatInTimeZone(date, timeZone, "yyyy-MM");
}

export function zonedDayKey(date: Date, timeZone: string): string {
  return formatInTimeZone(date, timeZone, "yyyy-MM-dd");
}

function capitalize(value: string): string {
  return value.charAt(0).toLocaleUpperCase("ru-RU") + value.slice(1);
}

export function formatDayTitle(date: Date, timeZone: string): string {
  return formatInTimeZone(date, timeZone, "d MMMM", { locale: ru });
}

/** Day button label, e.g. «1 декабря, вторник». */
export function formatDayWithWeekday(date: Date, timeZone: string): string {
  const weekday = formatInTimeZone(date, timeZone, "EEEE", { locale: ru });
  return `${formatDayTitle(date, timeZone)}, ${weekday}`;
}

export function formatMonthTitle(
  year: number,
  month: number,
  timeZone: string,
): string {
  const mm = String(month).padStart(2, "0");
  const anchor = fromZonedTime(`${year}-${mm}-15T12:00:00`, timeZone);
  return capitalize(
    formatInTimeZone(anchor, timeZone, "LLLL yyyy", { locale: ru }),
  );
}

/** Month name without year, e.g. «Октябрь» — for calendar nav buttons. */
export function formatMonthName(
  year: number,
  month: number,
  timeZone: string,
): string {
  const mm = String(month).padStart(2, "0");
  const anchor = fromZonedTime(`${year}-${mm}-15T12:00:00`, timeZone);
  return capitalize(formatInTimeZone(anchor, timeZone, "LLLL", { locale: ru }));
}

export function formatClock(date: Date, timeZone: string): string {
  return formatInTimeZone(date, timeZone, "HH:mm");
}

export function formatShortStamp(date: Date, timeZone: string): string {
  return formatInTimeZone(date, timeZone, "dd.MM HH:mm");
}

export function formatLongStamp(date: Date, timeZone: string): string {
  return formatInTimeZone(date, timeZone, "d MMMM yyyy, HH:mm", { locale: ru });
}

/** Keep the clock from `now`, but place it on the chosen calendar day. */
export function combineZonedDayAndClock(
  dayKey: string,
  timeZone: string,
  now = new Date(),
): Date {
  const parts = parseYearMonthDay(dayKey);
  if (!parts) {
    throw new Error(`Invalid calendar day: ${dayKey}`);
  }
  const clock = formatInTimeZone(now, timeZone, "HH:mm:ss.SSS");
  return fromZonedTime(`${dayKey}T${clock}`, timeZone);
}

export function shiftMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}
