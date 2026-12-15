import { cn } from '@/lib/utils';
import { Badge, type BadgeTone } from '@/components/ui/form';
import { humanizeStatus } from '@/lib/utils';

const TONE_MAP: Record<string, BadgeTone> = {
  APPROVED: 'green',
  ACTIVE: 'green',
  PUBLISHED: 'green',
  PAID: 'green',
  COMPLETED: 'green',
  CUSTOMER_CONFIRMED: 'green',
  DELIVERED: 'green',
  CONFIRMED: 'green',
  SCHEDULED: 'green',
  PROCESSED: 'green',
  ACCEPTED: 'green',
  POSTED: 'green',
  FULFILLED: 'green',
  PENDING: 'amber',
  PENDING_APPROVAL: 'amber',
  PENDING_REVIEW: 'amber',
  PENDING_PAYMENT: 'amber',
  PENDING_PAYMENT_ORDER: 'amber',
  CREATED: 'amber',
  REQUESTED: 'amber',
  REQUEST_RECEIVED: 'amber',
  UNPAID: 'amber',
  AWAITING_ASSIGNMENT: 'amber',
  QUOTATIONS_RECEIVED: 'amber',
  OPEN: 'amber',
  SENT: 'amber',
  PARTIALLY_FULFILLED: 'amber',
  UNFULFILLED: 'amber',
  PROCESSING: 'blue',
  SHIPPED: 'blue',
  IN_PROGRESS: 'blue',
  UNDER_REVIEW: 'blue',
  QUOTATION_SENT: 'blue',
  PAYMENT_PENDING: 'blue',
  APPROVED_PAYOUT: 'blue',
  REJECTED: 'red',
  SUSPENDED: 'red',
  CANCELLED: 'red',
  FAILED: 'red',
  EXPIRED: 'red',
  DISPUTED: 'red',
  REFUNDED: 'red',
  REVERSED: 'red',
  OUT_OF_STOCK: 'red',
  ARCHIVED: 'slate',
  DRAFT: 'slate',
  WITHDRAWN: 'slate',
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = TONE_MAP[status] ?? 'slate';
  return (
    <Badge tone={tone} className={className}>
      {humanizeStatus(status)}
    </Badge>
  );
}
