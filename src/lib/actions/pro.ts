'use server';

import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/prisma';
import { requireApprovedProfessional } from '@/lib/auth';
import { notify, audit } from '@/lib/notify';
import { toDecimalString, parseAmountOrNull } from '@/lib/money';
import { BOOKING_STATUS, QUOTATION_STATUS, PROJECT_REQUEST_STATUS, SERVICE_STATUS, PRICING_METHODS, LOCATION_TYPES } from '@/lib/constants';
import { professionalAvailableBalance } from '@/lib/ledger';
import { isRedirectError } from '@/lib/utils';

export type ProState = { error?: string; success?: string };

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? '').trim();
}

// ---------------------------------------------------------------------------
// SERVICES
// ---------------------------------------------------------------------------

export async function saveServiceAction(_prev: ProState, formData: FormData): Promise<ProState> {
  const pro = await requireApprovedProfessional();
  const serviceId = str(formData, 'serviceId');
  const title = str(formData, 'title');
  const categoryId = str(formData, 'categoryId');
  const description = str(formData, 'description').slice(0, 4000);
  const pricingMethod = str(formData, 'pricingMethod') || 'FIXED';
  const basePriceRaw = parseAmountOrNull(formData.get('basePrice'));
  const estimatedDuration = str(formData, 'estimatedDuration');
  const locationType = str(formData, 'locationType') || 'ONSITE';

  if (title.length < 3) return { error: 'Enter a service title.' };
  if (!categoryId) return { error: 'Choose a category.' };
  if (!PRICING_METHODS.includes(pricingMethod as (typeof PRICING_METHODS)[number])) return { error: 'Choose a valid pricing method.' };
  if (!LOCATION_TYPES.includes(locationType as (typeof LOCATION_TYPES)[number])) return { error: 'Choose a valid location type.' };
  if (pricingMethod !== 'CUSTOM_QUOTATION' && (!basePriceRaw || Number(basePriceRaw) <= 0)) {
    return { error: 'Enter a base price greater than zero, or switch to custom quotation.' };
  }

  const category = await db.professionalCategory.findUnique({ where: { id: categoryId } });
  if (!category) return { error: 'Choose a valid category.' };

  const data = {
    title,
    categoryId,
    description: description || null,
    pricingMethod,
    basePrice: pricingMethod === 'CUSTOM_QUOTATION' ? null : toDecimalString(basePriceRaw),
    estimatedDuration: estimatedDuration || null,
    locationType,
    status: SERVICE_STATUS.PUBLISHED,
  };

  try {
    if (serviceId) {
      const existing = await db.professionalService.findUnique({ where: { id: serviceId } });
      if (!existing || existing.professionalProfileId !== pro.id) return { error: 'Service not found.' };
      await db.professionalService.update({ where: { id: serviceId }, data });
    } else {
      await db.professionalService.create({
        data: { ...data, professionalProfileId: pro.id },
      });
    }
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: 'Could not save the service. Please try again.' };
  }

  revalidatePath('/pro/services');
  revalidatePath(`/pro/${pro.slug}`);
  redirect('/pro/services?saved=1');
}

export async function archiveServiceAction(formData: FormData): Promise<void> {
  const pro = await requireApprovedProfessional();
  const serviceId = str(formData, 'serviceId');
  const service = await db.professionalService.findUnique({ where: { id: serviceId } });
  if (!service || service.professionalProfileId !== pro.id) redirect('/pro/services');
  await db.professionalService.update({ where: { id: serviceId }, data: { status: SERVICE_STATUS.ARCHIVED } });
  revalidatePath('/pro/services');
  redirect('/pro/services?archived=1');
}

// ---------------------------------------------------------------------------
// BOOKING ACTIONS (professional side)
// ---------------------------------------------------------------------------

export async function proBookingAction(formData: FormData): Promise<void> {
  const pro = await requireApprovedProfessional();
  const bookingId = str(formData, 'bookingId');
  const action = str(formData, 'action');
  const note = str(formData, 'note').slice(0, 500) || null;

  const booking = await db.booking.findUnique({ where: { id: bookingId }, include: { service: true } });
  if (!booking || booking.professionalProfileId !== pro.id) redirect('/pro/jobs');

  let nextStatus: string | null = null;
  let notifyTitle = '';
  let notifyBody = '';

  if (action === 'accept' && booking.status === BOOKING_STATUS.PENDING) {
    nextStatus = BOOKING_STATUS.ACCEPTED;
    notifyTitle = `Booking ${booking.bookingNumber} accepted`;
    notifyBody = `${pro.displayName} accepted your booking. Complete the payment to confirm it.`;
  } else if (action === 'reject' && ([BOOKING_STATUS.PENDING, BOOKING_STATUS.ACCEPTED] as string[]).includes(booking.status)) {
    nextStatus = BOOKING_STATUS.CANCELLED;
    notifyTitle = `Booking ${booking.bookingNumber} declined`;
    notifyBody = 'The professional could not take this booking. You can book another professional or request quotes.';
  } else if (action === 'start' && booking.status === BOOKING_STATUS.CONFIRMED) {
    nextStatus = BOOKING_STATUS.IN_PROGRESS;
    notifyTitle = `Job started for ${booking.bookingNumber}`;
    notifyBody = 'The professional has started working on your booking.';
  } else if (action === 'complete' && booking.status === BOOKING_STATUS.IN_PROGRESS) {
    nextStatus = BOOKING_STATUS.COMPLETED;
    notifyTitle = `Job completed for ${booking.bookingNumber}`;
    notifyBody = 'The professional marked the job as completed. Please review and confirm.';
  }

  if (!nextStatus) redirect('/pro/jobs?error=state');

  await db.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: booking.id }, data: { status: nextStatus as string } });
    await tx.jobUpdate.create({
      data: { bookingId: booking.id, status: nextStatus as string, note },
    });
    await notify(tx, {
      userId: booking.customerId,
      type: 'BOOKING_STATUS',
      title: notifyTitle,
      body: notifyBody,
      link: '/account',
    });
  });

  revalidatePath('/pro/jobs');
  redirect('/pro/jobs');
}

// ---------------------------------------------------------------------------
// QUOTATIONS
// ---------------------------------------------------------------------------

export async function sendQuotationAction(_prev: ProState, formData: FormData): Promise<ProState> {
  const pro = await requireApprovedProfessional();
  const projectRequestId = str(formData, 'projectRequestId');
  const amountRaw = parseAmountOrNull(formData.get('amount'));
  const timeline = str(formData, 'timeline').slice(0, 200);
  const message = str(formData, 'message').slice(0, 2000);

  if (!amountRaw || Number(amountRaw) <= 0) return { error: 'Enter your quotation amount.' };
  if (message.length < 10) return { error: 'Write a short message describing your offer.' };

  const request = await db.projectRequest.findUnique({ where: { id: projectRequestId } });
  if (!request || request.status === PROJECT_REQUEST_STATUS.AWARDED || request.status === PROJECT_REQUEST_STATUS.CANCELLED) {
    return { error: 'This request is no longer open for quotations.' };
  }

  const existing = await db.quotation.findUnique({
    where: { projectRequestId_professionalProfileId: { projectRequestId, professionalProfileId: pro.id } },
  });
  if (existing && existing.status !== QUOTATION_STATUS.WITHDRAWN) {
    return { error: 'You already sent a quotation for this request.' };
  }

  try {
    await db.$transaction(async (tx) => {
      if (existing) {
        await tx.quotation.update({
          where: { id: existing.id },
          data: { amount: toDecimalString(amountRaw), timeline: timeline || null, message, status: QUOTATION_STATUS.SENT },
        });
      } else {
        await tx.quotation.create({
          data: {
            projectRequestId,
            professionalProfileId: pro.id,
            amount: toDecimalString(amountRaw),
            timeline: timeline || null,
            message,
            status: QUOTATION_STATUS.SENT,
          },
        });
      }
      await tx.projectRequest.update({
        where: { id: projectRequestId },
        data: { status: PROJECT_REQUEST_STATUS.QUOTATIONS_RECEIVED },
      });
      await notify(tx, {
        userId: request.customerId,
        type: 'QUOTATION_RECEIVED',
        title: `New quotation for "${request.title}"`,
        body: `${pro.displayName} quoted TZS ${Number(amountRaw).toLocaleString('en-US')}${timeline ? ` - ${timeline}` : ''}. Compare offers in your dashboard.`,
        link: '/account',
      });
    });
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: 'Could not send the quotation. Please try again.' };
  }

  revalidatePath('/pro/quotations');
  return { success: 'Quotation sent to the customer.' };
}

export async function withdrawQuotationAction(formData: FormData): Promise<void> {
  const pro = await requireApprovedProfessional();
  const quotationId = str(formData, 'quotationId');
  const quotation = await db.quotation.findUnique({ where: { id: quotationId } });
  if (!quotation || quotation.professionalProfileId !== pro.id) redirect('/pro/quotations');
  if (quotation.status !== QUOTATION_STATUS.SENT) redirect('/pro/quotations?error=state');

  await db.quotation.update({ where: { id: quotationId }, data: { status: QUOTATION_STATUS.WITHDRAWN } });
  revalidatePath('/pro/quotations');
  redirect('/pro/quotations?withdrawn=1');
}

// ---------------------------------------------------------------------------
// PAYOUTS
// ---------------------------------------------------------------------------

export async function requestProPayoutAction(_prev: ProState, formData: FormData): Promise<ProState> {
  const pro = await requireApprovedProfessional();
  const amountRaw = parseAmountOrNull(formData.get('amount'));
  const method = str(formData, 'method') || 'MOBILE_MONEY';
  const destination = str(formData, 'destination');

  if (!amountRaw || Number(amountRaw) < 10000) return { error: 'Minimum withdrawal is TZS 10,000.' };
  if (destination.length < 6) return { error: 'Enter the mobile number or account number to pay to.' };

  const available = await professionalAvailableBalance(pro.id);
  if (new Prisma.Decimal(amountRaw).gt(available)) {
    return { error: `Amount exceeds your available balance of TZS ${Number(available).toLocaleString('en-US')}.` };
  }

  await db.payout.create({
    data: {
      profileType: 'PROFESSIONAL',
      profileId: pro.id,
      amount: toDecimalString(amountRaw),
      status: 'REQUESTED',
      method: method === 'BANK' ? 'BANK' : 'MOBILE_MONEY',
      destination: { destination },
      notes: `Requested by ${pro.displayName}`,
    },
  });

  const financeAdmins = await db.user.findMany({
    where: { roles: { some: { role: { name: { in: ['SUPER_ADMIN', 'FINANCE_ADMIN'] } } } } },
    select: { id: true },
  });
  for (const admin of financeAdmins) {
    await notify(db, {
      userId: admin.id,
      type: 'PAYOUT_REQUEST',
      title: 'Professional withdrawal request',
      body: `${pro.displayName} requested TZS ${Number(amountRaw).toLocaleString('en-US')} via ${method === 'BANK' ? 'bank transfer' : 'mobile money'}.`,
      link: '/admin/finance',
    });
  }
  await audit(db, {
    actorId: pro.userId,
    action: 'PAYOUT_REQUESTED',
    entity: 'Payout',
    entityId: pro.id,
    metadata: { amount: amountRaw, method },
  });

  revalidatePath('/account');
  return { success: 'Withdrawal request submitted. The finance team will review it.' };
}

/** Professional replies to a customer review on their profile. */
export async function respondToProReviewAction(_prev: ProState, formData: FormData): Promise<ProState> {
  const pro = await requireApprovedProfessional();
  const reviewId = str(formData, 'reviewId');
  const body = str(formData, 'body').slice(0, 1000);
  if (body.length < 2) return { error: 'Write a short response.' };

  const review = await db.review.findUnique({ where: { id: reviewId } });
  if (!review || review.targetType !== 'PROFESSIONAL' || review.targetId !== pro.id) {
    return { error: 'Review not found.' };
  }
  await db.reviewResponse.create({ data: { reviewId, responderId: pro.userId, body } });
  revalidatePath('/pro');
  return { success: 'Response published.' };
}
