'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import {
  registerCustomerAction,
  registerVendorAction,
  registerProfessionalAction,
  type AuthState,
} from '@/lib/actions/auth';
import { SubmitButton } from '@/components/submit-button';
import { Field, Input, Select, Textarea } from '@/components/ui/form';

export type RegisterRole = 'customer' | 'vendor' | 'professional';

const initial: AuthState = {};

const REGIONS = ['Dar es Salaam', 'Arusha', 'Mwanza', 'Dodoma', 'Other region'];

const VENDOR_CATEGORIES = ['Glass and Aluminium', 'Alcobond and Cladding', 'Construction Materials', 'Tools and Equipment', 'Interior Products', 'General Building Materials'];

export function RegisterForm({
  role,
  serviceCategories,
}: {
  role: RegisterRole;
  serviceCategories: Array<{ id: string; name: string; group: string }>;
}) {
  const customerState = useActionState(registerCustomerAction, initial);
  const vendorState = useActionState(registerVendorAction, initial);
  const proState = useActionState(registerProfessionalAction, initial);

  if (role === 'vendor') {
    const [state, formAction] = vendorState;
    const errors = state.fieldErrors ?? {};
    return (
      <form action={formAction} className="space-y-1">
        <HiddenFields />
        <BusinessFields errors={errors} />
        <CommonFields state={state} submitLabel="Register as Vendor" />
      </form>
    );
  }

  if (role === 'professional') {
    const [state, formAction] = proState;
    const errors = state.fieldErrors ?? {};
    return (
      <form action={formAction} className="space-y-1">
        <HiddenFields />
        <Field label="Display name" htmlFor="displayName" required>
          <Input id="displayName" name="displayName" required placeholder="e.g. Juma Mwakyusa" />
          {errors.displayName && <p className="mt-1 text-xs text-rose-600">{errors.displayName}</p>}
        </Field>
        <Field label="Headline" htmlFor="headline" required>
          <Input id="headline" name="headline" required placeholder="e.g. Certified glass installer with 10 years of experience" />
          {errors.headline && <p className="mt-1 text-xs text-rose-600">{errors.headline}</p>}
        </Field>
        <Field label="Primary service category" htmlFor="categoryId" required>
          <Select id="categoryId" name="categoryId" required defaultValue="">
            <option value="" disabled>
              Select a category
            </option>
            {serviceCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.group.replaceAll('_', ' ').toLowerCase()})
              </option>
            ))}
          </Select>
          {errors.categoryId && <p className="mt-1 text-xs text-rose-600">{errors.categoryId}</p>}
        </Field>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Field label="Years of experience" htmlFor="experienceYears" required>
            <Input id="experienceYears" name="experienceYears" type="number" min={0} max={60} defaultValue={0} required />
            {errors.experienceYears && <p className="mt-1 text-xs text-rose-600">{errors.experienceYears}</p>}
          </Field>
        </div>
        <Field label="Service areas" htmlFor="serviceAreas" required hint="Comma separated, e.g. Dar es Salaam, Bagamoyo, Morogoro">
          <Input id="serviceAreas" name="serviceAreas" required placeholder="Dar es Salaam, Bagamoyo" />
          {errors.serviceAreas && <p className="mt-1 text-xs text-rose-600">{errors.serviceAreas}</p>}
        </Field>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <RegionFields errors={errors} />
        </div>
        <CommonFields state={state} submitLabel="Register as Professional" />
      </form>
    );
  }

  const [state, formAction] = customerState;
  const errors = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="space-y-1">
      <HiddenFields />
      <CommonFields state={state} submitLabel="Create Customer Account" />
      {errors.name && <p className="text-xs text-rose-600">{errors.name}</p>}
    </form>
  );
}

function HiddenFields() {
  return null;
}

function CommonFields({ state, submitLabel }: { state: AuthState; submitLabel: string }) {
  const errors = state.fieldErrors ?? {};
  return (
    <>
      <Field label="Full name" htmlFor="name" required>
        <Input id="name" name="name" required autoComplete="name" placeholder="Amina Hassan" />
        {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name}</p>}
      </Field>
      <Field label="Email address" htmlFor="email" required>
        <Input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
        {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
      </Field>
      <Field label="Phone number" htmlFor="phone" required>
        <Input id="phone" name="phone" required autoComplete="tel" placeholder="+255 700 000 000" />
        {errors.phone && <p className="mt-1 text-xs text-rose-600">{errors.phone}</p>}
      </Field>
      <Field label="Password" htmlFor="password" required hint="At least 8 characters.">
        <Input id="password" name="password" type="password" required autoComplete="new-password" />
        {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password}</p>}
      </Field>
      {state.error && (
        <p className="my-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700" role="alert">
          {state.error}
        </p>
      )}
      <SubmitButton className="mt-2 w-full" size="lg" pendingLabel="Creating account...">
        {submitLabel}
      </SubmitButton>
      <p className="mt-4 text-center text-sm text-slate-500">
        Already registered?{' '}
        <Link href="/login" className="font-semibold text-brand hover:underline">
          Log in
        </Link>
      </p>
    </>
  );
}

function BusinessFields({ errors }: { errors: Record<string, string> }) {
  return (
    <>
      <Field label="Business name" htmlFor="businessName" required>
        <Input id="businessName" name="businessName" required placeholder="e.g. Amani Glass and Aluminium Ltd" />
        {errors.businessName && <p className="mt-1 text-xs text-rose-600">{errors.businessName}</p>}
      </Field>
      <Field label="Business category" htmlFor="vendorCategory" required>
        <Select id="vendorCategory" name="vendorCategory" required defaultValue="">
          <option value="" disabled>
            Select a category
          </option>
          {VENDOR_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        {errors.vendorCategory && <p className="mt-1 text-xs text-rose-600">{errors.vendorCategory}</p>}
      </Field>
      <RegionFields errors={errors} />
      <Field label="Street address" htmlFor="address" required>
        <Input id="address" name="address" required placeholder="e.g. Mikocheni B, Coca Cola Road" />
        {errors.address && <p className="mt-1 text-xs text-rose-600">{errors.address}</p>}
      </Field>
      <Field label="Short business description" htmlFor="description">
        <Textarea id="description" name="description" placeholder="Tell customers what you sell and what makes your shop special." />
      </Field>
    </>
  );
}

function RegionFields({ errors }: { errors: Record<string, string> }) {
  return (
    <>
      <Field label="Region" htmlFor="region" required>
        <Select id="region" name="region" required defaultValue="">
          <option value="" disabled>
            Select a region
          </option>
          {REGIONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </Select>
        {errors.region && <p className="mt-1 text-xs text-rose-600">{errors.region}</p>}
      </Field>
      <Field label="City" htmlFor="city" required>
        <Input id="city" name="city" required placeholder="e.g. Dar es Salaam" />
        {errors.city && <p className="mt-1 text-xs text-rose-600">{errors.city}</p>}
      </Field>
    </>
  );
}
