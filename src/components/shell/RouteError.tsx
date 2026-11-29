import { Link, isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { Home, RotateCcw, TriangleAlert } from 'lucide-react';

/** Friendly replacement for the router's developer error screen. */
export function RouteError({ inCourse }: { inCourse?: boolean }) {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const loadFailed = error instanceof Error && /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(error.message);
  const detail = isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : error instanceof Error ? error.message : String(error);
  return (
    <main id="main" className="route-error" style={inCourse ? undefined : { minHeight: '100dvh' }}>
      <div className="route-error-card card">
        <span className="empty-icon"><TriangleAlert aria-hidden="true" /></span>
        <h1>{notFound ? 'This page does not exist' : loadFailed ? 'This page did not finish loading' : 'Something went wrong on this page'}</h1>
        <p className="secondary">
          {notFound
            ? 'The link may be old or mistyped.'
            : loadFailed
              ? 'This usually happens after the app was restarted or updated. Reloading picks up the latest version. Your work is saved in this browser.'
              : 'Your work is saved in this browser. Try reloading; if it happens again, go back to your courses and open the step again.'}
        </p>
        <div className="row-wrap" style={{ justifyContent: 'center' }}>
          <button className="btn btn--primary" onClick={() => { sessionStorage.removeItem('racikilmu-reloaded'); window.location.reload(); }}><RotateCcw />Reload the page</button>
          <Link to="/" className="btn"><Home />My courses</Link>
        </div>
        <details className="route-error-detail">
          <summary>Technical details</summary>
          <code>{detail}</code>
        </details>
      </div>
    </main>
  );
}
