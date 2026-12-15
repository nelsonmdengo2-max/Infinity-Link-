'use client';

import { useActionState } from 'react';
import { createReviewAction, type ReviewState } from '@/lib/actions/reviews';
import { SubmitButton } from '@/components/submit-button';
import { Field, Select, Textarea } from '@/components/ui/form';

const initial: ReviewState = {};

export function ReviewForm({ targetType, targetId, back }: { targetType: 'PRODUCT' | 'SHOP' | 'PROFESSIONAL'; targetId: string; back: string }) {
  const [state, formAction] = useActionState(createReviewAction, initial);
  return (
    <form action={formAction} className="rounded-xl border border-slate-200 bg-white p-5">
      <input type="hidden" name="targetType" value={targetType} />
      <input type="hidden" name="targetId" value={targetId} />
      <input type="hidden" name="back" value={back} />
      <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
        <Field label="Rating" htmlFor="review-rating">
          <Select id="review-rating" name="rating" defaultValue="5">
            <option value="5">5 - Excellent</option>
            <option value="4">4 - Good</option>
            <option value="3">3 - Fair</option>
            <option value="2">2 - Poor</option>
            <option value="1">1 - Bad</option>
          </Select>
        </Field>
        <Field label="Your review" htmlFor="review-comment">
          <Textarea id="review-comment" name="comment" required placeholder="Share your experience with this product..." />
        </Field>
      </div>
      {state.error && <p className="mb-3 text-sm font-medium text-rose-600">{state.error}</p>}
      {state.success && <p className="mb-3 text-sm font-medium text-emerald-600">{state.success}</p>}
      <SubmitButton pendingLabel="Publishing...">Publish Review</SubmitButton>
    </form>
  );
}
