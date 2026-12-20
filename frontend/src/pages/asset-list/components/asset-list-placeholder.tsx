import { ROW_HEIGHT } from '../constants';

// Rows of the list's height, so the page does not jump when the list comes.
// Hidden from assistive technology, which the status tells.
export function AssetListPlaceholder() {
  const bar = 'rounded-sm bg-muted motion-safe:animate-pulse';
  return (
    <div aria-hidden="true">
      {Array.from({ length: 8 }, (_, index) => (
        <div
          key={index}
          className="flex items-center justify-between gap-4 border-b px-3"
          style={{ height: ROW_HEIGHT }}
        >
          <div className="flex flex-col gap-2">
            <div className={`h-4 w-14 ${bar}`} />
            <div className={`h-3 w-40 ${bar}`} />
          </div>
          <div className={`h-4 w-20 ${bar}`} />
        </div>
      ))}
    </div>
  );
}
