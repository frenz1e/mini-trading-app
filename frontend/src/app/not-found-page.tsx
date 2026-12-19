import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <Link
        to="/"
        className="font-medium text-primary underline underline-offset-4"
      >
        Go to the stock list
      </Link>
    </div>
  );
}
