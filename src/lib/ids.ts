import { db } from '@/lib/prisma';

export function slugify(input: string): string {
  const slug = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return slug || 'item';
}

async function makeUnique(base: string, exists: (slug: string) => Promise<boolean>): Promise<string> {
  const root = slugify(base);
  let candidate = root;
  let n = 1;
  while (await exists(candidate)) {
    n += 1;
    candidate = `${root}-${n}`;
  }
  return candidate;
}

export function uniqueVendorSlug(base: string): Promise<string> {
  return makeUnique(base, (s) => db.vendorProfile.findUnique({ where: { slug: s } }).then(Boolean));
}

export function uniqueShopSlug(base: string): Promise<string> {
  return makeUnique(base, (s) => db.shop.findUnique({ where: { slug: s } }).then(Boolean));
}

export function uniqueProductSlug(base: string): Promise<string> {
  return makeUnique(base, (s) => db.product.findUnique({ where: { slug: s } }).then(Boolean));
}

export function uniqueProfessionalSlug(base: string): Promise<string> {
  return makeUnique(base, (s) => db.professionalProfile.findUnique({ where: { slug: s } }).then(Boolean));
}

function withYear(seq: number, prefix: string): string {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${String(seq).padStart(5, '0')}`;
}

/** Order numbers look like IL-2026-00001. */
export async function nextOrderNumber(): Promise<string> {
  const count = await db.order.count();
  let n = count + 1;
  let candidate = withYear(n, 'IL');
  // Guard against collisions after deletions.
  while (await db.order.findUnique({ where: { orderNumber: candidate } }).then(Boolean)) {
    n += 1;
    candidate = withYear(n, 'IL');
  }
  return candidate;
}

/** Sub-order numbers look like IL-2026-00001-V1. */
export function subOrderNumber(orderNumber: string, index: number): string {
  return `${orderNumber}-V${index}`;
}

/** Booking numbers look like BL-2026-00001. */
export async function nextBookingNumber(): Promise<string> {
  const count = await db.booking.count();
  let n = count + 1;
  let candidate = withYear(n, 'BL');
  while (await db.booking.findUnique({ where: { bookingNumber: candidate } }).then(Boolean)) {
    n += 1;
    candidate = withYear(n, 'BL');
  }
  return candidate;
}

/** Mock gateway payment reference, e.g. ILP-L8X2KQ-4821. */
export function newPaymentReference(prefix = 'ILP'): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const stamp = Date.now().toString(36).toUpperCase();
  return `${prefix}-${stamp}-${rand}`;
}

/** Idempotency key for payment intents. */
export function newIdempotencyKey(scope: string): string {
  return `${scope}-${crypto.randomUUID()}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True when the value is a well-formed UUID (guards Prisma from 500s on malformed ids). */
export function isUuid(value: string | null | undefined): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}
