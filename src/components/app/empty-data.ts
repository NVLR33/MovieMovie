import type { Data } from './app-types';

export const blank: Data = {
  films: [],
  user: null,
  people: [],
  watches: [],
  ratings: [],
  comments: [],
  bookmarks: [],

  suggestions: [],
  pendingSuggestionsCount: 0,

  // ❤️ Избранное
  favorites: [],
  favoriteIds: [],
  favoriteCounts: {},

  friends: [],
  notifications: [],
  scores: [],
  leaderboard: [],
  weeklyLeaders: [],
  weeklyPulse: null,
  dailyGame: null,
  friendsActivity: [],
  unreadMessages: 0,
  lists: [],
  club: null,
  onThisDay: [],
  cineDay: null,
  monthlySummary: null,
  hiddenAchievements: [],
  achievementProgress: {},
  achievementStats: {},
  challenges: [],
  season: null,
};
