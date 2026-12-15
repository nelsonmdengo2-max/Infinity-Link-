// Central business constants. Status fields are plain strings in the database;
// these const objects are the single source of truth for valid values.

export const ROLES = [
  'CUSTOMER',
  'VENDOR',
  'PROFESSIONAL',
  'SUPER_ADMIN',
  'FINANCE_ADMIN',
  'SUPPORT_ADMIN',
  'MODERATOR',
] as const;
export type Role = (typeof ROLES)[number];

export const ADMIN_ROLES: Role[] = ['SUPER_ADMIN', 'FINANCE_ADMIN', 'SUPPORT_ADMIN', 'MODERATOR'];
export const FINANCE_ROLES: Role[] = ['SUPER_ADMIN', 'FINANCE_ADMIN'];

export const USER_STATUS = { ACTIVE: 'ACTIVE', SUSPENDED: 'SUSPENDED' } as const;
export const VENDOR_STATUS = {
  PENDING_APPROVAL: 'PENDING_APPROVAL',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  SUSPENDED: 'SUSPENDED',
} as const;
export const PRODUCT_STATUS = {
  DRAFT: 'DRAFT',
  PENDING_REVIEW: 'PENDING_REVIEW',
  PUBLISHED: 'PUBLISHED',
  OUT_OF_STOCK: 'OUT_OF_STOCK',
  SUSPENDED: 'SUSPENDED',
  ARCHIVED: 'ARCHIVED',
} as const;
export const ORDER_STATUS = {
  PENDING_PAYMENT: 'PENDING_PAYMENT',
  PAID: 'PAID',
  PROCESSING: 'PROCESSING',
  PARTIALLY_FULFILLED: 'PARTIALLY_FULFILLED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  REFUNDED: 'REFUNDED',
} as const;
export const VENDOR_ORDER_STATUS = {
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  SHIPPED: 'SHIPPED',
  DELIVERED: 'DELIVERED',
  CANCELLED: 'CANCELLED',
} as const;
export const BOOKING_STATUS = {
  PENDING: 'PENDING',
  REQUEST_RECEIVED: 'REQUEST_RECEIVED',
  QUOTATION_SENT: 'QUOTATION_SENT',
  ACCEPTED: 'ACCEPTED',
  PAYMENT_PENDING: 'PAYMENT_PENDING',
  CONFIRMED: 'CONFIRMED',
  SCHEDULED: 'SCHEDULED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CUSTOMER_CONFIRMED: 'CUSTOMER_CONFIRMED',
  CANCELLED: 'CANCELLED',
  DISPUTED: 'DISPUTED',
} as const;
export const SERVICE_STATUS = {
  PENDING_REVIEW: 'PENDING_REVIEW',
  PUBLISHED: 'PUBLISHED',
  SUSPENDED: 'SUSPENDED',
  ARCHIVED: 'ARCHIVED',
} as const;
export const PRICING_METHODS = ['FIXED', 'STARTING_FROM', 'HOURLY', 'PER_SQM', 'CUSTOM_QUOTATION'] as const;
export const LOCATION_TYPES = ['ONSITE', 'REMOTE', 'BOTH'] as const;
export const PROJECT_REQUEST_STATUS = {
  OPEN: 'OPEN',
  QUOTATIONS_RECEIVED: 'QUOTATIONS_RECEIVED',
  AWARDED: 'AWARDED',
  CANCELLED: 'CANCELLED',
} as const;
export const QUOTATION_STATUS = { SENT: 'SENT', ACCEPTED: 'ACCEPTED', REJECTED: 'REJECTED', WITHDRAWN: 'WITHDRAWN' } as const;
export const PAYMENT_INTENT_STATUS = {
  CREATED: 'CREATED',
  SENT: 'SENT',
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  FAILED: 'FAILED',
  EXPIRED: 'EXPIRED',
} as const;
export const PAYOUT_STATUS = {
  REQUESTED: 'REQUESTED',
  UNDER_REVIEW: 'UNDER_REVIEW',
  APPROVED: 'APPROVED',
  PROCESSING: 'PROCESSING',
  PAID: 'PAID',
  REJECTED: 'REJECTED',
  FAILED: 'FAILED',
  REVERSED: 'REVERSED',
} as const;
export const REFUND_STATUS = { REQUESTED: 'REQUESTED', APPROVED: 'APPROVED', REJECTED: 'REJECTED', PROCESSED: 'PROCESSED' } as const;
export const DISPUTE_STATUS = { OPEN: 'OPEN', UNDER_REVIEW: 'UNDER_REVIEW', RESOLVED: 'RESOLVED', CLOSED: 'CLOSED' } as const;
export const DELIVERY_STATUS = {
  AWAITING_ASSIGNMENT: 'AWAITING_ASSIGNMENT',
  ASSIGNED: 'ASSIGNED',
  PICKED_UP: 'PICKED_UP',
  IN_TRANSIT: 'IN_TRANSIT',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  DELIVERED: 'DELIVERED',
  FAILED: 'FAILED',
  RETURNED: 'RETURNED',
} as const;
export const FINANCIAL_ACCOUNTS = [
  { code: 'PLATFORM_COMMISSION', name: 'Platform Commission' },
  { code: 'VENDOR_PAYABLE', name: 'Vendor Payable' },
  { code: 'PROFESSIONAL_PAYABLE', name: 'Professional Payable' },
  { code: 'PAYMENT_CLEARING', name: 'Payment Clearing' },
  { code: 'REFUND_CLEARING', name: 'Refund Clearing' },
  { code: 'PAYMENT_FEES', name: 'Payment Fees' },
] as const;
export const PRO_CATEGORY_GROUPS = ['GLASS_AND_ALUMINIUM', 'CONSTRUCTION', 'GENERAL_SERVICES'] as const;
export const REVIEW_TARGETS = ['SHOP', 'PRODUCT', 'PROFESSIONAL'] as const;

// ----- Business model: free registration for everyone, commission-only revenue -----
export const COMMISSION = {
  PRODUCT_DEFAULT_RATE: '0.1000',
  SERVICE_DEFAULT_RATE: '0.1500',
} as const;
export const DELIVERY = {
  DEFAULT_FEE: 15000,
  ZONES: { 'Dar es Salaam': 5000, Arusha: 8000, Mwanza: 8000, Dodoma: 9000 } as Record<string, number>,
} as const;

export function deliveryFeeForRegion(region: string | null | undefined): number {
  if (!region) return DELIVERY.DEFAULT_FEE;
  return DELIVERY.ZONES[region] ?? DELIVERY.DEFAULT_FEE;
}

// Vendor order status transitions a vendor is allowed to perform.
export const VENDOR_ORDER_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export const ALLOWED_REVIEW_RATINGS = [1, 2, 3, 4, 5] as const;

export const CURRENCY = { CODE: 'TZS', SYMBOL: 'TZS' } as const;

// ----- Display helpers shared by dashboards and public pages -----
export { formatTZS as formatMoney } from './money';

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending', PENDING_APPROVAL: 'Pending approval', PENDING_REVIEW: 'Pending review',
  PENDING_PAYMENT: 'Pending payment', PAYMENT_PENDING: 'Payment pending', AWAITING_ASSIGNMENT: 'Awaiting assignment',
  REQUESTED: 'Requested', REQUEST_RECEIVED: 'Request received', QUOTATION_SENT: 'Quotation sent', SENT: 'Sent',
  UNDER_REVIEW: 'Under review', OPEN: 'Open', PROCESSING: 'Processing', CONFIRMED: 'Confirmed', SCHEDULED: 'Scheduled',
  ASSIGNED: 'Assigned', PICKED_UP: 'Picked up', IN_TRANSIT: 'In transit', OUT_FOR_DELIVERY: 'Out for delivery',
  APPROVED: 'Approved', ACCEPTED: 'Accepted', PAID: 'Paid', IN_PROGRESS: 'In progress', SHIPPED: 'Shipped',
  PUBLISHED: 'Published', COMPLETED: 'Completed', CUSTOMER_CONFIRMED: 'Customer confirmed', DELIVERED: 'Delivered',
  SETTLED: 'Settled', EARNED: 'Earned', ACTIVE: 'Active', PAID_OUT: 'Paid out', SUCCESS: 'Successful',
  REJECTED: 'Rejected', SUSPENDED: 'Suspended', CANCELLED: 'Cancelled', FAILED: 'Failed', DISPUTED: 'Disputed',
  DISPUTE: 'Dispute', DRAFT: 'Draft', ARCHIVED: 'Archived', OUT_OF_STOCK: 'Out of stock', CLOSED: 'Closed',
  CREATED: 'Created', EXPIRED: 'Expired', REVERSED: 'Reversed', PROCESSED: 'Processed', FULFILLED: 'Fulfilled',
  PARTIALLY_FULFILLED: 'Partially fulfilled', UNFULFILLED: 'Unfulfilled', AWARDED: 'Awarded',
  QUOTATIONS_RECEIVED: 'Quotations received', WITHDRAWN: 'Withdrawn', UNPAID: 'Unpaid', REFUNDED: 'Refunded',
};

export function statusLabel(status: string): string {
  const known = STATUS_LABELS[status];
  if (known) return known;
  const text = status.replaceAll('_', ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
