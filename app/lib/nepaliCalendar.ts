import { BS_CALENDAR_DATA } from '@/app/lib/nepaliCalendarData';

export const BS_MONTH_NAMES = [
  'Baisakh',
  'Jestha',
  'Ashar',
  'Shrawan',
  'Bhadra',
  'Asoj',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chait',
] as const;

/** Nepali fiscal year starts on Shrawan 1 (month 4, day 1). */
export const FISCAL_YEAR_START_MONTH = 4;

export interface BsDate {
  year: number;
  month: number;
  day: number;
}

const MIN_BS_YEAR = 1975;
const MAX_BS_YEAR = 2100;

/** BS 2082-01-01 (Baisakh 1) = AD 2025-04-13 */
const REF_BS: BsDate = { year: 2082, month: 1, day: 1 };
const REF_AD = { year: 2025, month: 4, day: 13 };

function daysInBsMonth(year: number, month: number): number {
  const yearData = BS_CALENDAR_DATA[year];
  if (!yearData) {
    throw new RangeError(`BS year ${year} is outside supported calendar range (${MIN_BS_YEAR}-${MAX_BS_YEAR})`);
  }
  const days = yearData[month - 1];
  if (!days) {
    throw new RangeError(`Invalid BS month ${month}`);
  }
  return days;
}

function isValidBsDate(bs: BsDate): boolean {
  if (bs.year < MIN_BS_YEAR || bs.year > MAX_BS_YEAR) return false;
  if (bs.month < 1 || bs.month > 12) return false;
  if (bs.day < 1) return false;
  return bs.day <= daysInBsMonth(bs.year, bs.month);
}

function parseAdParts(isoDate: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    throw new Error(`Invalid AD date format "${isoDate}". Expected YYYY-MM-DD`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function adToUtcDayNumber(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function utcDayNumberToAd(dayNumber: number): { year: number; month: number; day: number } {
  const date = new Date(dayNumber * 86_400_000);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function compareBs(a: BsDate, b: BsDate): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function addBsDays(bs: BsDate, days: number): BsDate {
  let year = bs.year;
  let month = bs.month;
  let day = bs.day + days;

  while (day > daysInBsMonth(year, month)) {
    day -= daysInBsMonth(year, month);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    if (year > MAX_BS_YEAR) {
      throw new RangeError('BS date exceeds supported calendar range');
    }
  }

  while (day < 1) {
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
    if (year < MIN_BS_YEAR) {
      throw new RangeError('BS date is before supported calendar range');
    }
    day += daysInBsMonth(year, month);
  }

  return { year, month, day };
}

function diffBsDays(from: BsDate, to: BsDate): number {
  if (compareBs(from, to) === 0) return 0;

  let sign = 1;
  let start = from;
  let end = to;
  if (compareBs(from, to) > 0) {
    sign = -1;
    start = to;
    end = from;
  }

  let days = 0;
  let cursor = { ...start };
  while (compareBs(cursor, end) < 0) {
    const monthDays = daysInBsMonth(cursor.year, cursor.month);
    const remainingInMonth = monthDays - cursor.day + 1;
    const endOfMonth: BsDate = { year: cursor.year, month: cursor.month, day: monthDays };

    if (compareBs(end, endOfMonth) <= 0) {
      days += end.day - cursor.day;
      break;
    }

    days += remainingInMonth;
    cursor = addBsDays(endOfMonth, 1);
  }

  return days * sign;
}

export function adToBs(adDate: string | Date): BsDate {
  const parts =
    typeof adDate === 'string'
      ? parseAdParts(adDate)
      : {
          year: adDate.getFullYear(),
          month: adDate.getMonth() + 1,
          day: adDate.getDate(),
        };

  const adDay = adToUtcDayNumber(parts.year, parts.month, parts.day);
  const refDay = adToUtcDayNumber(REF_AD.year, REF_AD.month, REF_AD.day);
  const delta = adDay - refDay;
  return addBsDays(REF_BS, delta);
}

export function bsToAd(bs: BsDate): string {
  if (!isValidBsDate(bs)) {
    throw new Error(`Invalid BS date ${bs.year}-${bs.month}-${bs.day}`);
  }
  const delta = diffBsDays(REF_BS, bs);
  const adDay = adToUtcDayNumber(REF_AD.year, REF_AD.month, REF_AD.day) + delta;
  const ad = utcDayNumberToAd(adDay);
  return `${String(ad.year).padStart(4, '0')}-${String(ad.month).padStart(2, '0')}-${String(ad.day).padStart(2, '0')}`;
}

export function getFiscalYearSuffix(bs: BsDate): number {
  return bs.month >= FISCAL_YEAR_START_MONTH ? bs.year + 1 : bs.year;
}

export function getFiscalYearSuffixFromAd(adDate: string | Date): number {
  return getFiscalYearSuffix(adToBs(adDate));
}

export function getFiscalYearLabelFromSuffix(suffix: number): string {
  return `${suffix - 1}/${suffix}`;
}

export function getFiscalYearLabelFromAd(adDate: string | Date): string {
  return getFiscalYearLabelFromSuffix(getFiscalYearSuffixFromAd(adDate));
}

export function formatBsDate(bs: BsDate, style: 'numeric' | 'long' = 'numeric'): string {
  if (style === 'long') {
    return `${BS_MONTH_NAMES[bs.month - 1]} ${bs.day}, ${bs.year}`;
  }
  return `${String(bs.year).padStart(4, '0')}-${String(bs.month).padStart(2, '0')}-${String(bs.day).padStart(2, '0')}`;
}

export function formatBsDateFromAd(adDate: string | Date, style: 'numeric' | 'long' = 'numeric'): string {
  return formatBsDate(adToBs(adDate), style);
}

export function isFiscalYearStart(bs: BsDate): boolean {
  return bs.month === FISCAL_YEAR_START_MONTH && bs.day === 1;
}
