import { TextLink } from './TextLink';

interface EmptyStateProps {
  message: string;
  actionLabel: string;
  actionTo: string;
}

/** Panel shown when a list has nothing to show (empty cart, no search results). */
export function EmptyState({ message, actionLabel, actionTo }: Readonly<EmptyStateProps>) {
  return (
    <div className="flex flex-col items-start gap-3 bg-layer p-6">
      <p className="text-body text-fg">{message}</p>
      <TextLink to={actionTo} className="text-body">
        {actionLabel}
      </TextLink>
    </div>
  );
}
