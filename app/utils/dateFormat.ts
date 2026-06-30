import { formatBsDateFromAd, getFiscalYearLabelFromAd } from '@/app/lib/nepaliCalendar';

export function formatAdDate(date: string | Date): string {
  const value = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(value.getTime())) return String(date);
  return value.toLocaleDateString('en-GB');
}

export function formatNepaliDate(date: string | Date, style: 'numeric' | 'long' = 'long'): string {
  try {
    return formatBsDateFromAd(date, style);
  } catch {
    return '';
  }
}

/** AD date with Nepali (BS) equivalent for display across the app. */
export function formatDisplayDate(date: string | Date): string {
  const ad = formatAdDate(date);
  const bs = formatNepaliDate(date);
  if (!bs) return ad;
  return `${ad} (${bs})`;
}

export function formatDisplayDateWithFiscalYear(date: string | Date): string {
  try {
    const fiscalYear = getFiscalYearLabelFromAd(date);
    return `${formatDisplayDate(date)} · FY ${fiscalYear}`;
  } catch {
    return formatDisplayDate(date);
  }
}
