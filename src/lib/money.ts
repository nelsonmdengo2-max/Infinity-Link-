import { Prisma } from '@prisma/client';

export type MoneyInput = string | number | Prisma.Decimal | null | undefined;

/** Formats a decimal amount as "TZS 100,000" (no decimals, thousands separators). */
export function formatTZS(value: MoneyInput): string {
  if (value === null || value === undefined || value === '') return 'TZS 0';
  let n: number;
  try {
    n = Number(value);
  } catch {
    return 'TZS 0';
  }
  if (!Number.isFinite(n)) return 'TZS 0';
  return `TZS ${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

/** Converts user input into a safe fixed 2-decimal string for Prisma Decimal fields. */
export function toDecimalString(value: MoneyInput): string {
  if (value === null || value === undefined || value === '') return '0.00';
  try {
    return new Prisma.Decimal(value.toString()).toFixed(2);
  } catch {
    return '0.00';
  }
}

export function moneyNum(value: MoneyInput): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Parses a form field into a non-negative decimal string ("45,000" -> "45000.00"). */
export function parseAmount(input: FormDataEntryValue | null | undefined): string {
  const raw = String(input ?? '').replace(/[^0-9.]/g, '');
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return '0.00';
  return new Prisma.Decimal(n).toFixed(2);
}

export function parseAmountOrNull(input: FormDataEntryValue | null | undefined): string | null {
  const raw = String(input ?? '').replace(/[^0-9.]/g, '');
  if (raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return new Prisma.Decimal(n).toFixed(2);
}
