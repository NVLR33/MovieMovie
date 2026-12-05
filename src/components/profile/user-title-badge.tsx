import type { UserTitleDisplay } from '@/lib/user-titles';

export default function UserTitleBadge({ title }: { title?: UserTitleDisplay | null }) {
  if (!title) return null;
  return (
    <span
      className="user-title-badge"
      data-tone={title.tone}
      title={title.description}
      aria-label={`Титул: ${title.name}`}
    >
      <span aria-hidden="true">{title.icon}</span>
      {title.name}
    </span>
  );
}
