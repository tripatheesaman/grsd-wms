import type { PoolClient } from 'pg';
import type { Section } from '@/app/lib/sections';
import { getFiscalYearSuffixFromAd } from '@/app/lib/nepaliCalendar';

const WORKSHOP_NUMBER_PATTERN = /^(\d+)\/(\d{4})$/;

export function formatWorkshopWorkOrderNumber(sequence: number, fiscalYearSuffix: number): string {
  return `${sequence}/${fiscalYearSuffix}`;
}

export function parseWorkshopWorkOrderNumber(
  workOrderNo: string,
): { sequence: number; fiscalYearSuffix: number } | null {
  const match = WORKSHOP_NUMBER_PATTERN.exec(workOrderNo.trim());
  if (!match) return null;
  return {
    sequence: Number.parseInt(match[1], 10),
    fiscalYearSuffix: Number.parseInt(match[2], 10),
  };
}

export async function getNextWorkshopWorkOrderNumber(
  client: PoolClient,
  section: Section,
  workOrderDate: string,
): Promise<string> {
  const fiscalYearSuffix = getFiscalYearSuffixFromAd(workOrderDate);
  const pattern = `^\\d+/${fiscalYearSuffix}$`;

  const result = await client.query<{ work_order_no: string }>(
    `SELECT work_order_no
     FROM work_orders
     WHERE section = $1
       AND work_order_no ~ $2`,
    [section, pattern],
  );

  let maxSequence = 0;
  for (const row of result.rows) {
    const parsed = parseWorkshopWorkOrderNumber(row.work_order_no);
    if (parsed && parsed.fiscalYearSuffix === fiscalYearSuffix) {
      maxSequence = Math.max(maxSequence, parsed.sequence);
    }
  }

  return formatWorkshopWorkOrderNumber(maxSequence + 1, fiscalYearSuffix);
}

export function isWorkshopAutoNumberSection(section: Section): boolean {
  return section === 'workshops';
}
