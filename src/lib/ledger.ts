import { Prisma } from '@prisma/client';
import { db } from '@/lib/prisma';
import { COMMISSION } from '@/lib/constants';

type Client = Prisma.TransactionClient | typeof db;

export type CommissionKind = 'PRODUCT' | 'SERVICE';

/**
 * Resolves the active commission rate for a sale.
 * Precedence: vendor/professional-specific rule > category rule > global rule > platform default.
 */
export async function resolveCommissionRate(
  kind: CommissionKind,
  opts: { vendorProfileId?: string | null; professionalProfileId?: string | null; categoryId?: string | null } = {},
): Promise<Prisma.Decimal> {
  // Vendor / professional specific
  if (kind === 'PRODUCT' && opts.vendorProfileId) {
    const rule = await db.commissionRule.findFirst({
      where: { active: true, scope: 'VENDOR', refId: opts.vendorProfileId },
      orderBy: { effectiveFrom: 'desc' },
    });
    if (rule) return rule.rate;
  }
  if (kind === 'SERVICE' && opts.professionalProfileId) {
    const rule = await db.commissionRule.findFirst({
      where: { active: true, scope: 'PROFESSIONAL', refId: opts.professionalProfileId },
      orderBy: { effectiveFrom: 'desc' },
    });
    if (rule) return rule.rate;
  }
  // Category specific
  if (opts.categoryId) {
    const scope = kind === 'PRODUCT' ? 'PRODUCT_CATEGORY' : 'SERVICE_CATEGORY';
    const rule = await db.commissionRule.findFirst({
      where: { active: true, scope, refId: opts.categoryId },
      orderBy: { effectiveFrom: 'desc' },
    });
    if (rule) return rule.rate;
  }
  // Global rule (refId marker PRODUCT / SERVICE)
  const refMarker = kind === 'PRODUCT' ? 'PRODUCT' : 'SERVICE';
  const global = await db.commissionRule.findFirst({
    where: { active: true, scope: 'GLOBAL', refId: refMarker },
    orderBy: { effectiveFrom: 'desc' },
  });
  if (global) return global.rate;
  // Platform defaults: 10% products, 15% services.
  return new Prisma.Decimal(kind === 'PRODUCT' ? COMMISSION.PRODUCT_DEFAULT_RATE : COMMISSION.SERVICE_DEFAULT_RATE);
}

export type LedgerEntryInput = { accountCode: string; side: 'DEBIT' | 'CREDIT'; amount: Prisma.Decimal | string | number };

/**
 * Posts a balanced double-entry ledger transaction.
 * Throws when debits and credits do not match.
 */
export async function postLedgerEntries(
  client: Client,
  data: {
    reference: string;
    description: string;
    relatedOrderId?: string | null;
    relatedBookingId?: string | null;
    entries: LedgerEntryInput[];
  },
): Promise<void> {
  const debits = data.entries
    .filter((e) => e.side === 'DEBIT')
    .reduce((acc, e) => acc.add(new Prisma.Decimal(e.amount)), new Prisma.Decimal(0));
  const credits = data.entries
    .filter((e) => e.side === 'CREDIT')
    .reduce((acc, e) => acc.add(new Prisma.Decimal(e.amount)), new Prisma.Decimal(0));
  if (!debits.eq(credits)) {
    throw new Error(`Unbalanced ledger transaction ${data.reference}: debits ${debits.toFixed(2)} vs credits ${credits.toFixed(2)}`);
  }
  await client.ledgerTransaction.create({
    data: {
      reference: data.reference,
      description: data.description,
      relatedOrderId: data.relatedOrderId,
      relatedBookingId: data.relatedBookingId,
      status: 'POSTED',
      entries: {
        create: data.entries.map((e) => ({
          accountCode: e.accountCode,
          side: e.side,
          amount: new Prisma.Decimal(e.amount).toFixed(2),
          currency: 'TZS',
        })),
      },
    },
  });
}

/** Total net amount earned by a profile (vendor or professional) across snapshots. */
export async function totalNetForVendor(vendorProfileId: string): Promise<Prisma.Decimal> {
  const agg = await db.commissionSnapshot.aggregate({
    _sum: { netAmount: true },
    where: { vendorProfileId },
  });
  return agg._sum.netAmount ?? new Prisma.Decimal(0);
}

export async function totalNetForProfessional(professionalProfileId: string): Promise<Prisma.Decimal> {
  const agg = await db.commissionSnapshot.aggregate({
    _sum: { netAmount: true },
    where: { professionalProfileId },
  });
  return agg._sum.netAmount ?? new Prisma.Decimal(0);
}

/** Amount already requested/paid out (every payout status except REJECTED blocks funds). */
export async function totalPayoutsFor(profileType: 'VENDOR' | 'PROFESSIONAL', profileId: string): Promise<Prisma.Decimal> {
  const agg = await db.payout.aggregate({
    _sum: { amount: true },
    where: { profileType, profileId, status: { notIn: ['REJECTED', 'FAILED'] } },
  });
  return agg._sum.amount ?? new Prisma.Decimal(0);
}

export async function vendorAvailableBalance(vendorProfileId: string): Promise<Prisma.Decimal> {
  const total = await totalNetForVendor(vendorProfileId);
  const paidOut = await totalPayoutsFor('VENDOR', vendorProfileId);
  return total.minus(paidOut);
}

export async function professionalAvailableBalance(professionalProfileId: string): Promise<Prisma.Decimal> {
  const total = await totalNetForProfessional(professionalProfileId);
  const paidOut = await totalPayoutsFor('PROFESSIONAL', professionalProfileId);
  return total.minus(paidOut);
}
