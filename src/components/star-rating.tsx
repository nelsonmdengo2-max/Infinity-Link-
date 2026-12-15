import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

export function StarRating({ value, className, size = 14 }: { value: number; className?: string; size?: number }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} aria-label={`Rated ${value.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          width={size}
          height={size}
          className={i <= rounded ? 'fill-amber-400 text-amber-400' : i - 0.5 === rounded ? 'fill-amber-200 text-amber-400' : 'fill-slate-200 text-slate-300'}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}
