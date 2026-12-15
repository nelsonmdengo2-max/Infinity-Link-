'use client';

import { useFormStatus } from 'react-dom';
import { buttonClasses, type ButtonSize, type ButtonVariant } from '@/components/ui/button';

export function SubmitButton({
  children,
  variant = 'primary',
  size = 'md',
  className,
  pendingLabel = 'Working...',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  pendingLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClasses(variant, size, className)} {...rest}>
      {pending ? pendingLabel : children}
    </button>
  );
}
