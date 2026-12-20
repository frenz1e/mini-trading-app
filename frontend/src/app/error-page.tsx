import { Link } from 'react-router';

// Shown in place of a page that throws while rendering. React Router logs
// the error itself.
export function ErrorPage() {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">
        Something went wrong
      </h1>
      <Link
        to="/"
        className="font-medium text-primary underline underline-offset-4"
      >
        Go to the asset list
      </Link>
    </div>
  );
}
