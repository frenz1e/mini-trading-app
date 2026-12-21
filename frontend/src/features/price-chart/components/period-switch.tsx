import { memo } from 'react';
import { periodSchema, type Period } from 'shared';

import { Button } from '@/shared/ui/button';

// The periods of the history, shortest first, the selected one pressed.
export const PeriodSwitch = memo(function PeriodSwitch({
  period,
  onChange,
}: {
  period: Period;
  onChange: (period: Period) => void;
}) {
  return (
    <div role="group" aria-label="Period" className="flex gap-1">
      {periodSchema.options.map((option) => (
        <Button
          key={option}
          variant={option === period ? 'secondary' : 'ghost'}
          size="sm"
          aria-pressed={option === period}
          onClick={() => {
            onChange(option);
          }}
        >
          {option}
        </Button>
      ))}
    </div>
  );
});
