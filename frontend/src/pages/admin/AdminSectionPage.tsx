import { useLocation } from 'react-router';
import { adminSections, adminSectionUrl } from '../../components/admin/adminSections';
import { TextLink } from '../../components/ui/TextLink';
import { routes } from '../../utils/routes';

/**
 * Stand-in for an Admin Console section that is not built yet: its title, what it will do
 * and the tracker task that builds it. Each task replaces its route with the real screen.
 */
export function AdminSectionPage() {
  const { pathname } = useLocation();
  const section = adminSections.find(
    (s) => adminSectionUrl(s) === (pathname.replace(/\/+$/, '') || routes.admin),
  );

  if (!section) {
    return (
      <section className="flex flex-col items-start gap-4">
        <h1 className="text-heading-lg font-light text-fg">We couldn’t find that admin page.</h1>
        <TextLink to={routes.admin} className="text-body">
          Go to the dashboard
        </TextLink>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4" aria-labelledby="admin-page-title">
      <h1 id="admin-page-title" className="text-heading-lg font-light text-fg">
        {section.label}
      </h1>
      <p className="max-w-2xl text-body text-fg-secondary">{section.summary}</p>
      <div className="max-w-2xl border-l-4 border-interactive bg-layer px-4 py-3 text-body text-fg">
        This screen is not built yet. It comes with tracker task {section.task}.
      </div>
    </section>
  );
}
