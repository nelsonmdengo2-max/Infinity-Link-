'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { loginAction, type AuthState } from '@/lib/actions/auth';
import { SubmitButton } from '@/components/submit-button';
import { Field, Input } from '@/components/ui/form';
import { buttonClasses } from '@/components/ui/button';

const initial: AuthState = {};

export function LoginForm({ next }: { next: string }) {
  const [state, formAction] = useActionState(loginAction, initial);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-1">
      <input type="hidden" name="next" value={next} />
      <Field label="Email address" htmlFor="login-email" required>
        <Input id="login-email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
        {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
      </Field>
      <Field label="Password" htmlFor="login-password" required>
        <Input id="login-password" name="password" type="password" autoComplete="current-password" required placeholder="Your password" />
        {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password}</p>}
      </Field>
      {state.error && (
        <p className="my-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700" role="alert">
          {state.error}
        </p>
      )}
      <SubmitButton className="mt-2 w-full" size="lg" pendingLabel="Signing in...">
        Sign In
      </SubmitButton>
      <p className="mt-4 text-center text-sm text-slate-500">
        New to INFINITY LINK?{' '}
        <Link href="/register" className="font-semibold text-brand hover:underline">
          Create an account
        </Link>
      </p>
      <Link href="/products" className={`${buttonClasses('ghost', 'sm')} mt-2 w-full`}>
        Continue browsing without an account
      </Link>
    </form>
  );
}
