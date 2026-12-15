'use client';

import { useActionState } from 'react';
import { bookingAction, requestQuoteAction, type BookingState } from '@/lib/actions/bookings';
import { SubmitButton } from '@/components/submit-button';
import { Field, Input, Select, Textarea } from '@/components/ui/form';

const initial: BookingState = {};

export function BookingForm({ serviceId, minDate }: { serviceId: string; minDate: string }) {
  const [state, formAction] = useActionState(bookingAction, initial);
  return (
    <form action={formAction}>
      <input type="hidden" name="serviceId" value={serviceId} />
      <Field label="Preferred date" htmlFor="booking-date" required>
        <Input id="booking-date" name="date" type="date" required min={minDate} />
      </Field>
      <Field label="Project notes" htmlFor="booking-notes" hint="Describe the work location, measurements and anything the professional should know.">
        <Textarea id="booking-notes" name="notes" placeholder="e.g. 6th floor, building has a service lift, site visit preferred in the morning..." />
      </Field>
      {state.error && (
        <p className="my-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700" role="alert">
          {state.error}
        </p>
      )}
      <SubmitButton size="lg" className="w-full" pendingLabel="Sending request...">
        Confirm Booking Request
      </SubmitButton>
      <p className="mt-3 text-xs leading-5 text-slate-400">
        The professional receives your request immediately. Once they accept it, you pay through the secure gateway and
        the booking is confirmed. Payment is held until the job is completed.
      </p>
    </form>
  );
}

export function QuoteRequestForm({ categories }: { categories: Array<{ id: string; name: string; group: string }> }) {
  const [state, formAction] = useActionState(requestQuoteAction, initial);
  return (
    <form action={formAction}>
      <Field label="Project title" htmlFor="quote-title" required>
        <Input id="quote-title" name="title" required placeholder="e.g. Frameless shower cubicle for a new apartment" />
      </Field>
      <Field label="Service category" htmlFor="quote-category" required>
        <Select id="quote-category" name="categoryId" required defaultValue="">
          <option value="" disabled>
            Select a category
          </option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.group.replaceAll('_', ' ').toLowerCase()})
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Project description" htmlFor="quote-description" required hint="Include materials, timeline expectations and anything relevant.">
        <Textarea id="quote-description" name="description" required placeholder="Describe the work you need..." />
      </Field>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Region" htmlFor="quote-region">
          <Select id="quote-region" name="region" defaultValue="">
            <option value="">Any region</option>
            {['Dar es Salaam', 'Arusha', 'Mwanza', 'Dodoma', 'Other region'].map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="City" htmlFor="quote-city">
          <Input id="quote-city" name="city" placeholder="e.g. Dar es Salaam" />
        </Field>
        <Field label="Width (optional)" htmlFor="quote-width">
          <Input id="quote-width" name="width" type="number" step="0.01" min="0" placeholder="e.g. 2.4" />
        </Field>
        <Field label="Height (optional)" htmlFor="quote-height">
          <Input id="quote-height" name="height" type="number" step="0.01" min="0" placeholder="e.g. 2.1" />
        </Field>
        <Field label="Unit" htmlFor="quote-unit">
          <Select id="quote-unit" name="unit" defaultValue="m">
            <option value="m">Metres</option>
            <option value="ft">Feet</option>
            <option value="mm">Millimetres</option>
          </Select>
        </Field>
      </div>
      {state.error && (
        <p className="my-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700" role="alert">
          {state.error}
        </p>
      )}
      <SubmitButton size="lg" className="w-full" pendingLabel="Submitting...">
        Submit Request
      </SubmitButton>
      <p className="mt-3 text-xs leading-5 text-slate-400">
        Matching professionals are notified instantly and their quotations appear in your dashboard. You choose the
        offer you like — you are never committed until you accept.
      </p>
    </form>
  );
}
