import { progressionTitle } from './user-titles';
import type { UserTitleDisplay } from './user-titles';

export function titleFor(user: { displayTitle?: UserTitleDisplay | null } | null, watches: number) {
  if (!user) return 'Гость';
  return user.displayTitle?.name || progressionTitle(watches);
}
