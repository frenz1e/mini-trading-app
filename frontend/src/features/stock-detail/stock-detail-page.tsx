import { useParams } from 'react-router';

export function StockDetailPage() {
  // Tickers match exactly, so the ticker is shown as the address has it.
  const { symbol } = useParams<'symbol'>();

  return <h1 className="text-2xl font-semibold tracking-tight">{symbol}</h1>;
}
