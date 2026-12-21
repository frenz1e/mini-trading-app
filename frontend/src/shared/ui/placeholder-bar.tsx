import { cn } from 'cn';

// A bar that stands for content while it loads, at the size and with the
// margins `className` gives it: those of the content, so nothing moves when
// it comes. Hidden from assistive technology, which a status tells, and
// still under reduced motion.
export function PlaceholderBar({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('rounded-sm bg-muted motion-safe:animate-pulse', className)}
    />
  );
}
