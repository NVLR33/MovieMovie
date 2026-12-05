import type { Film as FilmType } from '@/lib/data';
import type { MovieSuggestion } from '@/lib/movie-suggestions';
import type { WeeklyLeader } from '@/lib/weekly-leaderboard';
import type { WeeklyPulse } from '@/lib/weekly-pulse';
import type { DailyGameQuestion } from '@/lib/daily-game';
import type { CineDay } from '@/lib/cine-day';
import type { UserTitleCollection, UserTitleDisplay } from '@/lib/user-titles';
import type { UnlockedHiddenAchievement } from '@/lib/hidden-achievement-types';
import type { AchievementProgress, AchievementId } from '@/lib/achievements';
import type { OwnershipStats } from '@/lib/ownership';

// --- Types ---
export type User = {
  displayTitle?: UserTitleDisplay | null;
  id: number; email: string; username: string; role: string; isEditor: boolean; bio: string | null; avatar: string | null;
  theme: string | null; language: string | null; headerStyle: number | null; headerImage: string | null;
  avatarFrame: string | null; headerFrame: string | null; profileEffect: string | null; nameEffect: string | null;
  nameColor: string | null; tileOrder: string | null; xp: number | null; createdAt: string;
};
export type Watch = { id: number; movieId: number; watchedAt: string; };
export type Rating = { id: number; movieId: number; value: number; };
export type Comment = {
  id: number;
  movieId: number;
  parentId: number | null;
  body: string;
  likes: number | null;
  createdAt: string;

  // Дата редактирования комментария
  editedAt?: string | null;
  spoiler?: boolean;

  author: {
    displayTitle?: UserTitleDisplay | null;
    id: number;
    username: string;
    avatar: string | null;
    role: string;
  };
};
export type Person = { displayTitle?: UserTitleDisplay | null; id: number; username: string; avatar: string | null; role: string; xp: number | null; };
export type Friend = { id: number; fromId: number; toId: number; status: string; };
// [TYPE:MOVIE_SUGGESTION] Предложения пользователей

export type Notice = { id: number; message: string; link: string | null; read: boolean; createdAt: string; };
export type Leader = Person & { watches: number; minutes: number; streak: number; ratings: number; gameScore: number; };
export type FriendActivity = { id: number; username: string; avatar: string | null; watches: number; minutes: number; lastWatch: string | null; commonFilms: number; };
export type ProfileData = {
  profile: User;
  stats: {
    totalWatches: number; uniqueFilms: number; totalMinutes: number; totalRatings: number; totalComments: number;
    totalBookmarks: number; activeDays: number; categories: { name: string; count: number; minutes: number; }[];
    topGenres: { genre: string; count: number; }[]; level: number;
  };
  recentWatches: { watchedAt: string; film: FilmType | null; }[];
  ratings: { movieId: number; value: number; title: string; }[];
  friendship: { status: string | null; id: number | null; direction?: 'incoming' | 'outgoing' | null; };
  commonFilms?: number;
  isSelf: boolean;
  compatibility?: number;
};
export type Data = {
  films: FilmType[];
  user: User | null;
  people: Person[];
  watches: Watch[];
  ratings: Rating[];
  comments: Comment[];

  suggestions: MovieSuggestion[];
  pendingSuggestionsCount: number;

  bookmarks: { movieId: number }[];

  // ❤️ Любимое
  favorites: { movieId: number }[];
  favoriteIds: number[];
  favoriteCounts: Record<number, number>;

  friends: Friend[];
  notifications: Notice[];
  scores: { game: string; score: number }[];

  leaderboard: Leader[];
  weeklyLeaders: WeeklyLeader[];
  weeklyPulse: WeeklyPulse | null;
  dailyGame: DailyGameQuestion | null;
  friendsActivity: FriendActivity[];
  unreadMessages: number;
  lists: any[];
  club: any;

  onThisDay: { text: string; icon: string }[];
  cineDay: CineDay | null;

  monthlySummary: {
    watches: number;
    minutes: number;
    topGenre: string;
    avgRating: string;
    achievements: number;
  } | null;

  titles?: UserTitleCollection | null;
  hiddenAchievements: UnlockedHiddenAchievement[];
  achievementProgress: Partial<AchievementProgress>;
  achievementStats: Partial<Record<AchievementId, OwnershipStats[]>>;
  challenges: any[];
  season: any;
};
