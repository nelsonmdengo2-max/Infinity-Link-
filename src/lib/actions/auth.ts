'use server';

import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { redirect } from 'next/navigation';
import { db } from '@/lib/prisma';
import { createSessionCookie, clearSessionCookie } from '@/lib/auth';
import { ADMIN_ROLES } from '@/lib/constants';
import { uniqueVendorSlug, uniqueProfessionalSlug } from '@/lib/ids';
import { notify } from '@/lib/notify';

export type AuthState = { error?: string; fieldErrors?: Record<string, string> };

function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? '').trim();
}

function dashboardHomeFor(roles: string[]): string {
  if (ADMIN_ROLES.some((r) => roles.includes(r))) return '/admin';
  if (roles.includes('VENDOR')) return '/vendor';
  if (roles.includes('PROFESSIONAL')) return '/pro';
  return '/dashboard';
}

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = str(formData, 'email').toLowerCase();
  const password = str(formData, 'password');
  const next = str(formData, 'next');

  const parsed = loginSchema.safeParse({ email, password });
  if (!parsed.success) {
    return { error: 'Please check your login details.', fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const user = await db.user.findUnique({
    where: { email },
    include: { roles: { include: { role: true } } },
  });
  if (!user) return { error: 'Invalid email or password.' };
  if (user.status !== 'ACTIVE') return { error: 'This account is suspended. Contact support for help.' };

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return { error: 'Invalid email or password.' };

  const roles = user.roles.map((r) => r.role.name);
  await createSessionCookie(user.id, roles);
  redirect(next && next.startsWith('/') ? next : dashboardHomeFor(roles));
}

const customerSchema = z.object({
  name: z.string().min(2, 'Enter your full name'),
  email: z.string().email('Enter a valid email address'),
  phone: z.string().regex(/^[+0-9 ()-]{7,20}$/, 'Enter a valid phone number'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

const vendorSchema = customerSchema.extend({
  businessName: z.string().min(2, 'Enter your business name'),
  vendorCategory: z.string().min(2, 'Choose your business category'),
  region: z.string().min(2, 'Choose a region'),
  city: z.string().min(2, 'Enter your city'),
  address: z.string().min(4, 'Enter your street address'),
});

const professionalSchema = customerSchema.extend({
  displayName: z.string().min(2, 'Enter your display name'),
  headline: z.string().min(4, 'Write a short headline'),
  categoryId: z.string().uuid('Choose a service category'),
  experienceYears: z.coerce.number().int().min(0).max(60),
  region: z.string().min(2, 'Choose a region'),
  city: z.string().min(2, 'Enter your city'),
  serviceAreas: z.string().min(2, 'List at least one service area'),
});

export async function registerCustomerAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = customerSchema.safeParse({
    name: str(formData, 'name'),
    email: str(formData, 'email').toLowerCase(),
    phone: str(formData, 'phone'),
    password: str(formData, 'password'),
  });
  if (!parsed.success) {
    return { error: 'Please fix the highlighted fields.', fieldErrors: fieldErrorsFrom(parsed.error) };
  }
  const { name, email, phone, password } = parsed.data;

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return { error: 'An account with that email already exists.', fieldErrors: { email: 'Email already registered' } };

  const passwordHash = await bcrypt.hash(password, 10);
  const customerRole = await db.role.findUnique({ where: { name: 'CUSTOMER' } });
  if (!customerRole) return { error: 'System roles are not initialised. Please contact support.' };

  const user = await db.user.create({
    data: {
      name,
      email,
      phone,
      passwordHash,
      status: 'ACTIVE',
      roles: { create: [{ roleId: customerRole.id }] },
    },
  });

  await createSessionCookie(user.id, ['CUSTOMER']);
  redirect('/dashboard');
}

export async function registerVendorAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = vendorSchema.safeParse({
    name: str(formData, 'name'),
    email: str(formData, 'email').toLowerCase(),
    phone: str(formData, 'phone'),
    password: str(formData, 'password'),
    businessName: str(formData, 'businessName'),
    vendorCategory: str(formData, 'vendorCategory'),
    region: str(formData, 'region'),
    city: str(formData, 'city'),
    address: str(formData, 'address'),
  });
  if (!parsed.success) {
    return { error: 'Please fix the highlighted fields.', fieldErrors: fieldErrorsFrom(parsed.error) };
  }
  const { name, email, phone, password, businessName, vendorCategory, region, city, address } = parsed.data;

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return { error: 'An account with that email already exists.', fieldErrors: { email: 'Email already registered' } };

  const [passwordHash, customerRole, vendorRole] = await Promise.all([
    bcrypt.hash(password, 10),
    db.role.findUnique({ where: { name: 'CUSTOMER' } }),
    db.role.findUnique({ where: { name: 'VENDOR' } }),
  ]);
  if (!customerRole || !vendorRole) return { error: 'System roles are not initialised. Please contact support.' };

  const slug = await uniqueVendorSlug(businessName);
  const user = await db.user.create({
    data: {
      name,
      email,
      phone,
      passwordHash,
      status: 'ACTIVE',
      roles: { create: [{ roleId: customerRole.id }, { roleId: vendorRole.id }] },
      vendorProfile: {
        create: {
          businessName,
          slug,
          category: vendorCategory,
          region,
          city,
          address,
          status: 'PENDING_APPROVAL',
        },
      },
    },
    include: { vendorProfile: true },
  });

  const admins = await db.user.findMany({
    where: { roles: { some: { role: { name: { in: ['SUPER_ADMIN', 'SUPPORT_ADMIN'] } } } } },
    select: { id: true },
  });
  for (const admin of admins) {
    await notify(db, {
      userId: admin.id,
      type: 'VENDOR_APPLICATION',
      title: 'New vendor application',
      body: `${businessName} applied to join the marketplace. Review the application in the admin panel.`,
      link: '/admin/approvals',
    });
  }

  await createSessionCookie(user.id, ['CUSTOMER', 'VENDOR']);
  redirect('/vendor/pending');
}

export async function registerProfessionalAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = professionalSchema.safeParse({
    name: str(formData, 'name'),
    email: str(formData, 'email').toLowerCase(),
    phone: str(formData, 'phone'),
    password: str(formData, 'password'),
    displayName: str(formData, 'displayName'),
    headline: str(formData, 'headline'),
    categoryId: str(formData, 'categoryId'),
    experienceYears: str(formData, 'experienceYears') || '0',
    region: str(formData, 'region'),
    city: str(formData, 'city'),
    serviceAreas: str(formData, 'serviceAreas'),
  });
  if (!parsed.success) {
    return { error: 'Please fix the highlighted fields.', fieldErrors: fieldErrorsFrom(parsed.error) };
  }
  const { name, email, phone, password, displayName, headline, categoryId, experienceYears, region, city, serviceAreas } = parsed.data;

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return { error: 'An account with that email already exists.', fieldErrors: { email: 'Email already registered' } };

  const category = await db.professionalCategory.findUnique({ where: { id: categoryId } });
  if (!category) return { error: 'Choose a valid service category.', fieldErrors: { categoryId: 'Invalid category' } };

  const [passwordHash, customerRole, proRole] = await Promise.all([
    bcrypt.hash(password, 10),
    db.role.findUnique({ where: { name: 'CUSTOMER' } }),
    db.role.findUnique({ where: { name: 'PROFESSIONAL' } }),
  ]);
  if (!customerRole || !proRole) return { error: 'System roles are not initialised. Please contact support.' };

  const slug = await uniqueProfessionalSlug(displayName);
  const user = await db.user.create({
    data: {
      name,
      email,
      phone,
      passwordHash,
      status: 'ACTIVE',
      roles: { create: [{ roleId: customerRole.id }, { roleId: proRole.id }] },
      professionalProfile: {
        create: {
          displayName,
          slug,
          headline,
          experienceYears,
          region,
          city,
          serviceAreas: serviceAreas.split(',').map((s) => s.trim()).filter(Boolean),
          status: 'PENDING_APPROVAL',
        },
      },
    },
    include: { professionalProfile: true },
  });

  const admins = await db.user.findMany({
    where: { roles: { some: { role: { name: { in: ['SUPER_ADMIN', 'SUPPORT_ADMIN'] } } } } },
    select: { id: true },
  });
  for (const admin of admins) {
    await notify(db, {
      userId: admin.id,
      type: 'PROFESSIONAL_APPLICATION',
      title: 'New professional application',
      body: `${displayName} applied as ${category.name}. Review the application in the admin panel.`,
      link: '/admin/approvals',
    });
  }

  await createSessionCookie(user.id, ['CUSTOMER', 'PROFESSIONAL']);
  redirect('/pro');
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect('/');
}
