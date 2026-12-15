'use server';

import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { resolveCommissionRate } from '@/lib/ledger';
import { nextBookingNumber } from '@/lib/ids';
import { notify } from '@/lib/notify';
import { createBookingPaymentIntent } from '@/lib/payments/settle';
import { BOOKING_STATUS, QUOTATION_STATUS, PROJECT_REQUEST_STATUS } from '@/lib/constants';
import { formatTZS } from '@/lib/money';
import { isRedirectError } from '@/lib/utils';

export type BookingState = { error?: string; success?: string };

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? '').trim();
}

/** Mode A: direct booking of a published professional service. */
export async function bookingAction(_prev: BookingState, formData: FormData): Promise<BookingState> {
  let session;
  try {
    session = await requireUser();
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: 'Please log in to book a service.' };
  }

  const serviceId = str(formData, 'serviceId');
  const dateRaw = str(formData, 'date');
  const notes = str(formData, 'notes').slice(0, 2000);

  const service = await db.professionalService.findUnique({
    where: { id: serviceId },
    include: { professionalProfile: true },
  });
  if (!service || service.status !== 'PUBLISHED' || service.professionalProfile.status !== 'APPROVED') {
    return { error: 'This service is not available for booking.' };
  }
  if (service.professionalProfile.userId === session.user.id) {
    return { error: 'You cannot book your own service.' };
  }
  if (service.pricingMethod === 'CUSTOM_QUOTATION' || !service.basePrice) {
    return { error: 'This service is priced by custom quotation. Please request a quotation instead.' };
  }

  const scheduledDate = dateRaw ? new Date(`${dateRaw}T09:00:00`) : null;
  if (scheduledDate && Number.isNaN(scheduledDate.getTime())) {
    return { error: 'Choose a valid preferred date.' };
  }

  const bookingNumber = await nextBookingNumber();
  const rate = await resolveCommissionRate('SERVICE', {
    professionalProfileId: service.professionalProfileId,
    categoryId: service.categoryId,
  });

  const booking = await db.booking.create({
    data: {
      bookingNumber,
      customerId: session.user.id,
      professionalProfileId: service.professionalProfileId,
      serviceId: service.id,
      mode: 'DIRECT_BOOKING',
      scheduledDate,
      status: BOOKING_STATUS.PENDING,
      agreedAmount: new Prisma.Decimal(service.basePrice).toFixed(2),
      commissionRate: rate.toFixed(4),
      notes: notes || null,
    },
  });

  await notify(db, {
    userId: service.professionalProfile.userId,
    type: 'BOOKING_REQUEST',
    title: `New booking request ${bookingNumber}`,
    body: `${session.user.name} booked "${service.title}" for ${formatTZS(service.basePrice)}. Accept it from your professional panel.`,
    link: `/pro-dashboard/bookings/${booking.id}`,
  });

  revalidatePath('/dashboard/bookings');
  redirect(`/dashboard/bookings/${booking.id}`);
}

/** Mode B: open project request, matched professionals are notified. */
export async function requestQuoteAction(_prev: BookingState, formData: FormData): Promise<BookingState> {
  let session;
  try {
    session = await requireUser('/request-quote');
  } catch (e) {
    if (isRedirectError(e)) throw e;
    return { error: 'Please log in to request a quotation.' };
  }

  const title = str(formData, 'title');
  const description = str(formData, 'description').slice(0, 4000);
  const categoryId = str(formData, 'categoryId');
  const region = str(formData, 'region');
  const city = str(formData, 'city');
  const width = str(formData, 'width');
  const height = str(formData, 'height');
  const unit = str(formData, 'unit') || 'm';

  if (title.length < 4) return { error: 'Give your project a short title.' };
  if (!categoryId) return { error: 'Choose the service category that fits your project.' };

  const category = await db.professionalCategory.findUnique({ where: { id: categoryId } });
  if (!category) return { error: 'Choose a valid service category.' };

  const dimensions: Record<string, string> = {};
  if (width) dimensions.width = width;
  if (height) dimensions.height = height;
  if (width || height) dimensions.unit = unit;

  const request = await db.projectRequest.create({
    data: {
      customerId: session.user.id,
      title,
      description: description || null,
      categoryId,
      region: region || null,
      city: city || null,
      dimensions: Object.keys(dimensions).length > 0 ? (dimensions as never) : undefined,
      status: PROJECT_REQUEST_STATUS.OPEN,
    },
  });

  const matchingPros = await db.professionalProfile.findMany({
    where: {
      status: 'APPROVED',
      services: { some: { categoryId } },
    },
    select: { userId: true },
    distinct: ['userId'],
  });
  for (const pro of matchingPros) {
    await notify(db, {
      userId: pro.userId,
      type: 'QUOTATION_INVITE',
      title: 'New quotation request',
      body: `"${title}" in ${category.name} matches your services. Send a quotation from your panel.`,
      link: `/pro-dashboard/quotations#${request.id}`,
    });
  }

  revalidatePath('/dashboard/quotations');
  redirect('/dashboard/quotations?submitted=1');
}

/** Customer accepts one quotation for their project request. */
export async function acceptQuotationAction(formData: FormData): Promise<void> {
  const session = await requireUser('/dashboard/quotations');
  const quotationId = str(formData, 'quotationId');

  const quotation = await db.quotation.findUnique({
    where: { id: quotationId },
    include: { projectRequest: true, professionalProfile: true },
  });
  if (!quotation || quotation.projectRequest.customerId !== session.user.id) redirect('/dashboard/quotations');
  if (quotation.status !== QUOTATION_STATUS.SENT) redirect('/dashboard/quotations?error=quotation');
  if (quotation.projectRequest.status === PROJECT_REQUEST_STATUS.AWARDED) redirect('/dashboard/quotations?error=awarded');

  const bookingNumber = await nextBookingNumber();
  const rate = await resolveCommissionRate('SERVICE', {
    professionalProfileId: quotation.professionalProfileId,
    categoryId: quotation.projectRequest.categoryId,
  });

  const booking = await db.$transaction(async (tx) => {
    await tx.quotation.update({ where: { id: quotation.id }, data: { status: QUOTATION_STATUS.ACCEPTED } });
    await tx.quotation.updateMany({
      where: { projectRequestId: quotation.projectRequestId, id: { not: quotation.id }, status: QUOTATION_STATUS.SENT },
      data: { status: QUOTATION_STATUS.REJECTED },
    });
    await tx.projectRequest.update({
      where: { id: quotation.projectRequestId },
      data: { status: PROJECT_REQUEST_STATUS.AWARDED },
    });
    return tx.booking.create({
      data: {
        bookingNumber,
        customerId: session.user.id,
        professionalProfileId: quotation.professionalProfileId,
        projectId: quotation.projectRequestId,
        mode: 'QUOTATION_AWARD',
        status: BOOKING_STATUS.PAYMENT_PENDING,
        agreedAmount: new Prisma.Decimal(quotation.amount).toFixed(2),
        commissionRate: rate.toFixed(4),
        notes: quotation.message,
      },
    });
  });

  await notify(db, {
    userId: quotation.professionalProfile.userId,
    type: 'QUOTATION_ACCEPTED',
    title: `Your quotation was accepted for ${quotation.projectRequest.title}`,
    body: `${session.user.name} accepted your quotation of ${formatTZS(quotation.amount)}. The booking ${bookingNumber} awaits customer payment.`,
    link: `/pro-dashboard/bookings/${booking.id}`,
  });

  revalidatePath('/dashboard/quotations');
  revalidatePath('/dashboard/bookings');
  redirect(`/dashboard/bookings/${booking.id}`);
}

/** Customer confirms completion of a booking. */
export async function confirmBookingCompletionAction(formData: FormData): Promise<void> {
  const session = await requireUser('/dashboard/bookings');
  const bookingId = str(formData, 'bookingId');
  const booking = await db.booking.findUnique({ where: { id: bookingId }, include: { professional: true } });
  if (!booking || booking.customerId !== session.user.id) redirect('/dashboard/bookings');
  if (booking.status !== BOOKING_STATUS.COMPLETED) redirect(`/dashboard/bookings/${bookingId}?error=state`);

  await db.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: booking.id }, data: { status: BOOKING_STATUS.CUSTOMER_CONFIRMED } });
    await tx.jobUpdate.create({
      data: { bookingId: booking.id, status: BOOKING_STATUS.CUSTOMER_CONFIRMED, note: 'Customer confirmed completion' },
    });
    await notify(tx, {
      userId: booking.professional.userId,
      type: 'BOOKING_CONFIRMED',
      title: `Booking ${booking.bookingNumber} confirmed by customer`,
      body: 'The customer confirmed the completed job. Funds from this booking are now settled on the platform.',
      link: '/pro-dashboard/jobs',
    });
  });

  revalidatePath(`/dashboard/bookings/${bookingId}`);
  redirect(`/dashboard/bookings/${bookingId}?confirmed=1`);
}

/** Customer cancels a booking that has not been accepted yet. */
export async function cancelBookingAction(formData: FormData): Promise<void> {
  const session = await requireUser('/dashboard/bookings');
  const bookingId = str(formData, 'bookingId');
  const booking = await db.booking.findUnique({ where: { id: bookingId }, include: { professional: true } });
  if (!booking || booking.customerId !== session.user.id) redirect('/dashboard/bookings');
  if (booking.status !== BOOKING_STATUS.PENDING && booking.status !== BOOKING_STATUS.PAYMENT_PENDING) {
    redirect(`/dashboard/bookings/${bookingId}?error=state`);
  }

  await db.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: booking.id }, data: { status: BOOKING_STATUS.CANCELLED } });
    await tx.jobUpdate.create({
      data: { bookingId: booking.id, status: BOOKING_STATUS.CANCELLED, note: 'Cancelled by customer' },
    });
    await notify(tx, {
      userId: booking.professional.userId,
      type: 'BOOKING_CANCELLED',
      title: `Booking ${booking.bookingNumber} cancelled`,
      body: 'The customer cancelled this booking.',
      link: '/pro-dashboard/bookings',
    });
  });

  revalidatePath(`/dashboard/bookings/${bookingId}`);
  redirect(`/dashboard/bookings/${bookingId}?cancelled=1`);
}

/** Customer pays for an accepted booking (or an awarded quotation). */
export async function payBookingAction(formData: FormData): Promise<void> {
  const session = await requireUser('/dashboard/bookings');
  const bookingId = str(formData, 'bookingId');
  const booking = await db.booking.findUnique({ where: { id: bookingId } });
  if (!booking || booking.customerId !== session.user.id) redirect('/dashboard/bookings');
  if (booking.status !== BOOKING_STATUS.ACCEPTED && booking.status !== BOOKING_STATUS.PAYMENT_PENDING) {
    redirect(`/dashboard/bookings/${bookingId}?error=state`);
  }

  const reference = await createBookingPaymentIntent(booking.id);
  redirect(`/checkout/pay/${reference}`);
}
