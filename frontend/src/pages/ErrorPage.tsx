import { isRouteErrorResponse, useRouteError } from 'react-router';
import { StatusScreen } from '../components/ui/StatusScreen';
import { routes } from '../utils/routes';

/** Shown when a screen throws while rendering (router errorElement). NFR-05 */
export function ErrorPage() {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  const detail = isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : null;

  return (
    <StatusScreen
      title="Something went wrong."
      actions={
        <a href={routes.home} className="text-body text-link underline hover:text-link-hover">
          Back to all books
        </a>
      }
    >
      <p>Please reload the page or try again in a moment.</p>
      {detail && <p className="mt-2 text-label">{detail}</p>}
    </StatusScreen>
  );
}
