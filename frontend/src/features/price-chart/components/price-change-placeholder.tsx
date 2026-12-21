import { placeholder } from '../styles';

// Stands for the change while the history loads: as tall as its line, with
// its margins.
export function PriceChangePlaceholder() {
  return <div aria-hidden="true" className={`my-1 h-4 w-36 ${placeholder}`} />;
}
