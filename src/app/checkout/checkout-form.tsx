'use client';

import { useActionState } from 'react';
import { checkoutAction, type CheckoutState } from '@/lib/actions/checkout';
import { SubmitButton } from '@/components/submit-button';
import { Field, Input, Select, Textarea } from '@/components/ui/form';

const initial: CheckoutState = {};

export const REGIONS = ['Dar es Salaam', 'Arusha', 'Mwanza', 'Dodoma', 'Other region'];

export type SavedAddress = { id: string; label: string; region: string; city: string; street: string | null; building: string | null; isDefault: boolean };

export function CheckoutForm({
  addresses,
  defaultRegion,
}: {
  addresses: SavedAddress[];
  defaultRegion: string;
}) {
  const [state, formAction] = useActionState(checkoutAction, initial);

  return (
    <form action={formAction} id="checkout-form">
      {addresses.length > 0 && (
        <fieldset className="mb-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <legend className="px-1 text-xs font-bold uppercase tracking-wide text-slate-500">Use a saved address</legend>
          <div className="mt-2 space-y-2">
            {addresses.map((address) => (
              <label key={address.id} className="flex cursor-pointer items-start gap-3 rounded-lg bg-white p-3 text-sm has-[:checked]:border has-[:checked]:border-accent has-[:checked]:ring-1 has-[:checked]:ring-accent/30">
                <input type="radio" name="savedAddress" value={address.id} className="mt-1 accent-[#14b8a6]" data-label={address.label} data-region={address.region} data-city={address.city} data-street={address.street ?? ''} />
                <span>
                  <span className="font-semibold text-slate-800">
                    {address.label}
                    {address.isDefault && <span className="ml-2 rounded bg-accent/10 px-1.5 py-0.5 text-[10px] font-bold text-accent-dark">DEFAULT</span>}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {[address.street, address.city, address.region].filter(Boolean).join(', ')}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-400">Or enter a new address below.</p>
        </fieldset>
      )}

      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Recipient name" htmlFor="recipientName" required>
          <Input id="recipientName" name="recipientName" required placeholder="Full name of the person receiving" />
        </Field>
        <Field label="Phone number" htmlFor="phone" required>
          <Input id="phone" name="phone" required placeholder="+255 7XX XXX XXX" />
        </Field>
        <Field label="Region" htmlFor="region" required hint="Delivery fee depends on the region.">
          <Select id="region" name="region" required defaultValue={defaultRegion || ''}>
            <option value="" disabled>
              Select a region
            </option>
            {REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="City" htmlFor="city" required>
          <Input id="city" name="city" required placeholder="e.g. Dar es Salaam" />
        </Field>
        <Field label="Street / area" htmlFor="street" required>
          <Input id="street" name="street" required placeholder="e.g. Mikocheni B, Coca Cola Road" />
        </Field>
        <Field label="Coupon code" htmlFor="couponCode" hint="Try SAVE10 for 10% off.">
          <Input id="couponCode" name="couponCode" placeholder="SAVE10" />
        </Field>
      </div>
      <Field label="Delivery notes (optional)" htmlFor="notes">
        <Textarea id="notes" name="notes" placeholder="Landmarks, gate instructions, preferred delivery time..." className="min-h-[72px]" />
      </Field>
      {state.error && (
        <p className="my-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700" role="alert">
          {state.error}
        </p>
      )}
      <SubmitButton size="lg" className="w-full sm:w-auto" pendingLabel="Placing order...">
        Place Order and Continue to Payment
      </SubmitButton>
    </form>
  );
}
