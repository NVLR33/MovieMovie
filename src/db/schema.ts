import type { CinemaSession } from '../lib/shared-cinema-session';
import { type AnyPgColumn, pgTable, jsonb, bigint, serial, text, integer, timestamp, real, boolean, uniqueIndex, index, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { DEFAULT_CHOICE_RULES, type ChoiceRules } from '../lib/shared-choice-rules';
import type { MaterialInput } from '../lib/material-input';

// [DB:USERS] Account, roles, profile customization and progression.
export const users = pgTable('mg_users', {
  id: serial('id').primaryKey(), email: text('email').notNull().unique(), username: text('username').notNull().unique(), passwordHash: text('password_hash'), provider: text('provider').default('email'), providerId: text('provider_id'), role: text('role').notNull().default('visitor'), isEditor: boolean('is_editor').notNull().default(false), isSuspended: boolean('is_suspended').notNull().default(false), suspensionReason: text('suspension_reason'), sessionVersion: integer('session_version').notNull().default(0), bio: text('bio').default('Кино — это больше, чем история.'), avatar: text('avatar'), theme: text('theme').default('dark'), language: text('language').default('ru'), headerStyle: integer('header_style').default(1), headerImage: text('header_image'), avatarFrame: text('avatar_frame').default('none'), headerFrame: text('header_frame').default('none'), profileEffect: text('profile_effect').default('none'), nameEffect: text('name_effect').default('none'), nameColor: text('name_color').default('default'), tileOrder: text('tile_order').default('stats,genres,history,achievements,friends'), xp: integer('xp').default(0), equippedTitle: text('equipped_title'), quests: text('quests').default('{}'), lastQuestDate: text('last_quest_date'), telegramId: text('telegram_id'), createdAt: timestamp('created_at').defaultNow().notNull()
});
// [DB:MOVIES] Curated media library and watch destinations.
export const movies = pgTable('mg_movies', {
  id: serial('id').primaryKey(), title: text('title').notNull(), originalTitle: text('original_title'), description: text('description').notNull(), category: text('category').notNull(), genre: text('genre').notNull(), studio: text('studio'), year: integer('year').notNull(), ageRating: text('age_rating'), endYear: integer('end_year'), ongoing: boolean('ongoing').default(false), seriesCatalogComplete: boolean('series_catalog_complete').notNull().default(false), duration: integer('duration').notNull(), episodes: integer('episodes'), mood: text('mood').default(''), poster: text('poster').notNull(), backdrop: text('backdrop'), watchUrl: text('watch_url'), playbackUrl: text('playback_url').notNull().default(''), trailerUrl: text('trailer_url').notNull().default(''), director: text('director'), cast: text('cast').notNull().default(''), franchise: text('franchise').notNull().default(''), festivalRecognized: boolean('festival_recognized').notNull().default(false), country: text('country'), featured: boolean('featured').default(false), views: integer('views').default(0), createdAt: timestamp('created_at').defaultNow().notNull()
});
// [DB:WATCHES] One viewing entry per session allows meaningful history and streaks.
export const watches = pgTable('mg_watches', { id: serial('id').primaryKey(), userId: integer('user_id').notNull().references(() => users.id), movieId: integer('movie_id').notNull().references(() => movies.id), watchedAt: timestamp('watched_at').defaultNow().notNull() }, t => [index('mg_watch_user_movie').on(t.userId, t.movieId), index('mg_watch_user_date').on(t.userId, t.watchedAt), index('mg_watch_movie').on(t.movieId)]);
// [DB:RATINGS] Unique overall score; criteria-derived scores also use decimal tenths.
export const ratings = pgTable('mg_ratings', { id: serial('id').primaryKey(), userId: integer('user_id').notNull().references(() => users.id), movieId: integer('movie_id').notNull().references(() => movies.id), value: real('value').notNull() }, t => [uniqueIndex('mg_rating_unique').on(t.userId, t.movieId), index('mg_rating_movie_value').on(t.movieId, t.value)]);
// Detailed ratings are optional for historical scores, required by the new movie UI.
export const ratingDetails = pgTable('mg_rating_details', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  movieId: integer('movie_id').notNull().references(() => movies.id, { onDelete: 'cascade' }),
  story: real('story').notNull(), visuals: real('visuals').notNull(), sound: real('sound').notNull(),
  acting: real('acting').notNull(), atmosphere: real('atmosphere').notNull(),
}, t => [uniqueIndex('mg_rating_details_unique').on(t.userId, t.movieId), index('mg_rating_details_movie').on(t.movieId)]).enableRLS();
export const movieEmotions = pgTable('mg_movie_emotions', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  movieId: integer('movie_id').notNull().references(() => movies.id, { onDelete: 'cascade' }),
  emotions: text('emotions').array().notNull(),
}, t => [uniqueIndex('mg_movie_emotions_unique').on(t.userId, t.movieId), index('mg_movie_emotions_movie').on(t.movieId)]).enableRLS();
// [DB:COMMENTS] Threaded discussions and reactions.
// [DB:COMMENTS] Threaded discussions and reactions.
export const comments = pgTable('mg_comments', {
  id: serial('id').primaryKey(),

  userId: integer('user_id')
    .notNull()
    .references(() => users.id),

  movieId: integer('movie_id')
    .notNull()
    .references(() => movies.id),

  parentId: integer('parent_id'),

  body: text('body').notNull(),
  spoiler: boolean('spoiler').notNull().default(false),

  likes: integer('likes').default(0),

  createdAt: timestamp('created_at')
    .defaultNow()
    .notNull(),

  // Дата последнего редактирования
  editedAt: timestamp('edited_at'),
}, t => [index('mg_comment_movie_date').on(t.movieId, t.createdAt)]);

export const reactions = pgTable(
  'mg_reactions',
  {
    id: serial('id').primaryKey(),

    userId: integer('user_id')
      .notNull()
      .references(() => users.id),

    commentId: integer('comment_id')
      .notNull()
      .references(() => comments.id),
  },
  t => [
    uniqueIndex('mg_reaction_unique').on(t.userId, t.commentId)
  ]
);
// [DB:SOCIAL] Bookmarks, friendships, and notification inbox.
export const bookmarks = pgTable('mg_bookmarks', { id: serial('id').primaryKey(), userId: integer('user_id').notNull().references(() => users.id), movieId: integer('movie_id').notNull().references(() => movies.id) }, t => [uniqueIndex('mg_bookmark_unique').on(t.userId, t.movieId)]);
export const friendships = pgTable('mg_friendships', { id: serial('id').primaryKey(), fromId: integer('from_id').notNull().references(() => users.id), toId: integer('to_id').notNull().references(() => users.id), status: text('status').notNull().default('pending'), createdAt: timestamp('created_at').defaultNow().notNull() });
export const notifications = pgTable('mg_notifications', { id: serial('id').primaryKey(), eventType: text('event_type').notNull().default('site'), userId: integer('user_id').notNull().references(() => users.id), actorId: integer('actor_id').references(() => users.id), message: text('message').notNull(), link: text('link'), read: boolean('read').default(false), clearedAt: timestamp('cleared_at'), createdAt: timestamp('created_at').defaultNow().notNull() }, t => [index('mg_notification_user_date').on(t.userId, t.createdAt)]);
export const gameScores = pgTable('mg_game_scores', { id: serial('id').primaryKey(), userId: integer('user_id').notNull().references(() => users.id), game: text('game').notNull(), score: integer('score').notNull(), createdAt: timestamp('created_at').defaultNow().notNull() });
// [DB:MESSAGES] Direct messages between friends, with optional shared film attachment.
export const messages = pgTable('mg_messages', { id: serial('id').primaryKey(), fromId: integer('from_id').notNull().references(() => users.id), toId: integer('to_id').notNull().references(() => users.id), body: text('body').notNull(), movieId: integer('movie_id').references(() => movies.id), read: boolean('read').default(false), createdAt: timestamp('created_at').defaultNow().notNull() }, t => [index('mg_message_pair_date').on(t.fromId, t.toId, t.createdAt)]);

// [DB:COLLAB] Collaborative lists and watch rooms
export const collabLists = pgTable('mg_collab_lists', { id: serial('id').primaryKey(), title: text('title').notNull(), ownerId: integer('owner_id').notNull().references(() => users.id), createdAt: timestamp('created_at').defaultNow().notNull() });
export const collabItems = pgTable('mg_collab_items', { id: serial('id').primaryKey(), listId: integer('list_id').notNull().references(() => collabLists.id), movieId: integer('movie_id').notNull().references(() => movies.id), addedById: integer('added_by_id').notNull().references(() => users.id), votes: integer('votes').default(0) });
export const watchRooms = pgTable('mg_watch_rooms', {
  id: text('id').primaryKey(), hostId: integer('host_id').notNull().references(() => users.id),
  movieId: integer('movie_id').references(() => movies.id), state: text('state').default('paused'),
  time: integer('time').default(0), updatedAt: timestamp('updated_at').defaultNow().notNull(),
  choicePhase: text('choice_phase'), choiceVersion: integer('choice_version').notNull().default(1),
  choiceRound: integer('choice_round').notNull().default(0),
  choiceMovieIds: integer('choice_movie_ids').array().notNull().default(sql`'{}'`),
  choiceExpiresAt: timestamp('choice_expires_at'),
  cinemaSession: jsonb('cinema_session').$type<CinemaSession>(),
  choiceRules: jsonb('choice_rules').$type<ChoiceRules>().notNull().default(DEFAULT_CHOICE_RULES),
}, t => [index('mg_watch_room_choice_host').on(t.hostId, t.choiceExpiresAt)]).enableRLS();
export const roomChoiceMembers = pgTable('mg_room_choice_members', {
  id: serial('id').primaryKey(), roomId: text('room_id').notNull().references(() => watchRooms.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
}, t => [uniqueIndex('mg_room_choice_member').on(t.roomId, t.userId), index('mg_room_choice_member_user').on(t.userId, t.roomId)]).enableRLS();
export const roomChoiceBallots = pgTable('mg_room_choice_ballots', {
  id: serial('id').primaryKey(), roomId: text('room_id').notNull().references(() => watchRooms.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  movieId: integer('movie_id').notNull(), accept: boolean('accept').notNull(),
  rewatch: boolean('rewatch').notNull().default(false),
}, t => [uniqueIndex('mg_room_choice_ballot').on(t.roomId, t.userId, t.movieId)]).enableRLS();
export const movieClub = pgTable('mg_movie_club', { id: serial('id').primaryKey(), movieId: integer('movie_id').notNull().references(() => movies.id), weekStart: text('week_start').notNull(), active: boolean('active').default(true) });
// [DB:CHALLENGES] Monthly challenges with XP rewards
export const challenges = pgTable('mg_challenges', { id: serial('id').primaryKey(), title: text('title').notNull(), description: text('description').notNull(), month: integer('month').notNull(), filterGenre: text('filter_genre'), filterCategory: text('filter_category'), target: integer('target').notNull().default(3), xpReward: integer('xp_reward').notNull().default(300), icon: text('icon').default('🎬') });
export const challengeProgress = pgTable('mg_challenge_progress', {
  id: serial('id').primaryKey(),

  userId: integer('user_id')
    .notNull()
    .references(() => users.id),

  challengeId: integer('challenge_id')
    .notNull()
    .references(() => challenges.id),

  year: integer('year').notNull(),

  progress: integer('progress').default(0),

  completed: boolean('completed').default(false),

  rewardClaimed: boolean('reward_claimed')
    .notNull()
    .default(false),
});

// [DB:FAVORITES] Personal favorite titles with unique user/movie pairs.
export const favorites = pgTable(
  'mg_favorites',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').notNull().references(() => users.id),
    movieId: integer('movie_id').notNull().references(() => movies.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('mg_favorite_unique').on(t.userId, t.movieId),
  ]
);

// [DB:MOVIE_SUGGESTIONS] User-submitted movie proposals
export const movieSuggestions = pgTable(
  'mg_movie_suggestions',
  {
    id: serial('id').primaryKey(),

    userId: integer('user_id')
      .notNull()
      .references(() => users.id),

    title: text('title').notNull(),

    year: integer('year').notNull(),

    genre: text('genre').notNull(),

    category: text('category').notNull(),

    comment: text('comment'),

    material: jsonb('material').$type<MaterialInput>(),

    status: text('status')
      .notNull()
      .default('pending'),

    reviewedBy: integer('reviewed_by')
      .references(() => users.id),

    reviewReason: text('review_reason'),

    movieId: integer('movie_id')
      .references(() => movies.id),

    createdAt: timestamp('created_at')
      .defaultNow()
      .notNull(),

    reviewedAt: timestamp('reviewed_at'),
  },
  t => [index('mg_suggestion_status_date').on(t.status, t.createdAt), index('mg_suggestion_user_status').on(t.userId, t.status)]
).enableRLS();

// Event-time trophies are immutable. No movie FK: deleting a title must not erase earned history.
export const hiddenAchievementEvents = pgTable('mg_hidden_achievement_events', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  movieId: integer('movie_id').notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  timeZone: text('time_zone').notNull(),
  weekKey: text('week_key').notNull(),
}, table => [
  uniqueIndex('mg_hidden_event_unique').on(table.userId, table.kind, table.movieId),
  index('mg_hidden_event_week').on(table.userId, table.kind, table.weekKey),
]).enableRLS();

export const hiddenAchievementAwards = pgTable('mg_hidden_achievement_awards', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  achievementId: text('achievement_id').notNull(),
  unlockedAt: timestamp('unlocked_at', { withTimezone: true }).notNull().defaultNow(),
  timeZone: text('time_zone').notNull(),
}, table => [uniqueIndex('mg_hidden_award_unique').on(table.userId, table.achievementId)]).enableRLS();

// Earned titles are permanent; the equipped choice remains separate from unlocks.
export const userTitleAwards = pgTable('mg_user_title_awards', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  titleId: text('title_id').notNull(),
  unlockedAt: timestamp('unlocked_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [uniqueIndex('mg_user_title_unique').on(table.userId, table.titleId)]).enableRLS();


// Structured series catalog and private per-user ratings (server API only).
export const seriesSeasons = pgTable('mg_series_seasons', {
  id: serial('id').primaryKey(),
  movieId: integer('movie_id').notNull().references(() => movies.id, { onDelete: 'cascade' }),
  number: integer('number').notNull(),
  title: text('title').notNull().default(''),
}, t => [uniqueIndex('mg_season_number_unique').on(t.movieId, t.number), check('mg_season_number_valid', sql`${t.number} between 1 and 100`)]).enableRLS();
export const seriesEpisodes = pgTable('mg_series_episodes', {
  id: serial('id').primaryKey(),
  seasonId: integer('season_id').notNull().references(() => seriesSeasons.id, { onDelete: 'cascade' }),
  number: integer('number').notNull(),
  title: text('title').notNull().default(''),
  playbackUrl: text('playback_url').notNull().default(''),
}, t => [uniqueIndex('mg_episode_number_unique').on(t.seasonId, t.number), check('mg_episode_number_valid', sql`${t.number} between 1 and 100`)]).enableRLS();
export const seasonRatings = pgTable('mg_season_ratings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  seasonId: integer('season_id').notNull().references(() => seriesSeasons.id, { onDelete: 'cascade' }),
  value: real('value').notNull(),
}, t => [uniqueIndex('mg_season_rating_unique').on(t.userId, t.seasonId), check('mg_season_rating_valid', sql`${t.value} between 0.5 and 10 and ${t.value} * 2 = floor(${t.value} * 2)`)]).enableRLS();
export const episodeRatings = pgTable('mg_episode_ratings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  episodeId: integer('episode_id').notNull().references(() => seriesEpisodes.id, { onDelete: 'cascade' }),
  value: real('value').notNull(),
}, t => [uniqueIndex('mg_episode_rating_unique').on(t.userId, t.episodeId), check('mg_episode_rating_valid', sql`${t.value} between 0.5 and 10 and ${t.value} * 2 = floor(${t.value} * 2)`)]).enableRLS();
// No title FK: earned serial completions survive catalog deletions.
export const seriesCompletions = pgTable('mg_series_completions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  movieId: integer('movie_id').notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('mg_series_completion_unique').on(t.userId, t.movieId)]).enableRLS();
// First viewer is immutable. Nullable owner prevents reassigning a deleted user's discovery.
export const moviePioneers = pgTable('mg_movie_pioneers', {
  movieId: integer('movie_id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  firstWatchedAt: timestamp('first_watched_at', { withTimezone: true }).notNull().defaultNow(),
  rated: boolean('rated').notNull().default(false),
  reviewed: boolean('reviewed').notNull().default(false),
}).enableRLS();


export const cinemaPets = pgTable('mg_cinema_pets', {
  userId: integer('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull().default('Поппи'),
  balance: integer('balance').notNull().default(0),
  experience: integer('experience').notNull().default(0),
  branch: text('branch').notNull().default('director'),
  theme: text('theme').notNull().default('classic'),
  accessory: text('accessory').notNull().default('none'),
  ownedItems: text('owned_items').notNull().default('[]'),
  projectorLevel: integer('projector_level').notNull().default(0),
  archiveLevel: integer('archive_level').notNull().default(0),
  productionCarry: integer('production_carry').notNull().default(0),
  showInProfile: boolean('show_in_profile').notNull().default(true),
  adoptedAt: timestamp('adopted_at', { withTimezone: true }),
  lastCollectedAt: timestamp('last_collected_at', { withTimezone: true }),
}, t => [
  check('mg_pet_balance_valid', sql`${t.balance} >= 0`),
  check('mg_pet_experience_valid', sql`${t.experience} >= 0`),
  check('mg_pet_projector_valid', sql`${t.projectorLevel} between 0 and 5`),
  check('mg_pet_archive_valid', sql`${t.archiveLevel} between 0 and 3`),
  check('mg_pet_carry_valid', sql`${t.productionCarry} between 0 and 3599999`),
  check('mg_pet_branch_valid', sql`${t.branch} in ('director', 'monster')`),
  check('mg_pet_name_valid', sql`char_length(${t.name}) between 1 and 24`),
]).enableRLS();
export const popcornLedger = pgTable('mg_popcorn_ledger', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sourceKey: text('source_key').notNull(),
  kind: text('kind').notNull(),
  delta: integer('delta').notNull(),
  experienceDelta: integer('experience_delta').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('mg_popcorn_source_unique').on(t.userId, t.sourceKey), index('mg_popcorn_user_day').on(t.userId, t.createdAt), index('mg_popcorn_user_history').on(t.userId, t.id)]).enableRLS();

// One revision per audience (0 = public); no message bodies or replay log to retain.
export const realtimeVersions = pgTable('mg_realtime_versions', {
  audienceId: integer('audience_id').primaryKey(),
  revision: bigint('revision', { mode: 'bigint' }).notNull().default(sql`1`),
}, t => [check('mg_realtime_audience_valid', sql`${t.audienceId} >= 0`), check('mg_realtime_revision_valid', sql`${t.revision} > 0`)]).enableRLS();

// Private append-only application audit trail. Never contains passwords, tokens or private messages.
export const adminAudit = pgTable('mg_admin_audit', {
  id: serial('id').primaryKey(),
  actorId: integer('actor_id').notNull().references(() => users.id),
  actorName: text('actor_name').notNull(),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: integer('target_id'),
  summary: text('summary').notNull(),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, t => [index('mg_admin_audit_actor_date').on(t.actorId, t.createdAt), index('mg_admin_audit_action_date').on(t.action, t.createdAt)]).enableRLS();

// Kept outside mg_users: birthday data must never leak through generic public user projections.
export const birthdayProfiles = pgTable('mg_birthday_profiles', {
  userId: integer('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  day: integer('day'), month: integer('month'),
  visibility: text('visibility').notNull().default('hidden'),
  calendar: boolean('calendar').notNull().default(false),
  timezone: text('timezone').notNull().default('UTC'),
  festive: boolean('festive').notNull().default(true),
  changedAt: timestamp('changed_at', { withTimezone: true }),
  seenYear: integer('seen_year'),
}, t => [
  index('mg_birthday_month_user').on(t.month,t.userId),
  check('mg_birthday_date_valid', sql`(${t.day} is null and ${t.month} is null) or (${t.day} is not null and ${t.month} is not null and ${t.month} between 1 and 12 and ${t.day} between 1 and case when ${t.month}=2 then 29 when ${t.month} in (4,6,9,11) then 30 else 31 end)`),
  check('mg_birthday_visibility_valid', sql`${t.visibility} in ('hidden','friends','all')`),
]).enableRLS();
export const birthdayAwards = pgTable('mg_birthday_awards', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  year: integer('year').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('mg_birthday_award_unique').on(t.userId,t.year)]).enableRLS();

export const premierePreferences = pgTable('mg_premiere_preferences', {
  userId: integer('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  seenYear: integer('seen_year'),
  festive: boolean('festive').notNull().default(true),
}).enableRLS();
export const premiereAwards = pgTable('mg_premiere_awards', {
  id: serial('id').primaryKey(), userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  year: integer('year').notNull(), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('mg_premiere_award_unique').on(t.userId,t.year)]).enableRLS();
export const premiereCapsule = pgTable('mg_premiere_capsule', {
  id: serial('id').primaryKey(), userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  year: integer('year').notNull(), movieId: integer('movie_id').notNull().references(() => movies.id, { onDelete: 'cascade' }),
  message: text('message').notNull(), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('mg_premiere_capsule_user_year').on(t.userId,t.year),index('mg_premiere_capsule_year_id').on(t.year,t.id),check('mg_premiere_message_valid',sql`char_length(btrim(${t.message})) between 10 and 280`)]).enableRLS();

// Server-owned verified external identities. Never serialized through profile data.
export const accountIdentities = pgTable('mg_account_identities', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(), subject: text('subject').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('mg_identity_subject_unique').on(t.provider,t.subject), uniqueIndex('mg_identity_user_provider_unique').on(t.userId,t.provider)]);
export const accountChallenges = pgTable('mg_account_challenges', {
  id: serial('id').primaryKey(), userId: integer('user_id').notNull().references(() => users.id, {onDelete:'cascade'}),
  purpose: text('purpose').notNull(), tokenHash: text('token_hash').notNull(), target: text('target').notNull(),
  passwordHash: text('password_hash'), sessionHash: text('session_hash').notNull(), sessionVersion: integer('session_version').notNull(),
  expiresAt: timestamp('expires_at', {withTimezone:true}).notNull(), createdAt: timestamp('created_at', {withTimezone:true}).notNull().defaultNow(),
  attempts: integer('attempts').notNull().default(0), sends: integer('sends').notNull().default(1),
  windowAt: timestamp('window_at', {withTimezone:true}).notNull().defaultNow(),
},t=>[uniqueIndex('mg_account_challenge_user_purpose').on(t.userId,t.purpose),uniqueIndex('mg_account_challenge_token').on(t.tokenHash)]);

// Private issue queue, separate from public comments and catalogue suggestions.
export const issueReports = pgTable('mg_issue_reports', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'set null' }),
  movieTitle: text('movie_title'), kind: text('kind').notNull(), description: text('description').notNull(),
  pagePath: text('page_path').notNull(), submissionId: text('submission_id').notNull(),
  status: text('status').notNull().default('new'), note: text('note').notNull().default(''),
  reviewerId: integer('reviewer_id').references(() => users.id, { onDelete: 'set null' }),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at').notNull().defaultNow(), updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, t => [uniqueIndex('mg_issue_report_submission').on(t.userId, t.submissionId), index('mg_issue_report_status_date').on(t.status, t.createdAt), index('mg_issue_report_user_date').on(t.userId, t.createdAt)]).enableRLS();

// [DB:TELEGRAM] Private assistant preferences, webhook receipts and durable delivery.
export const telegramConnections = pgTable('mg_telegram_connections', {
  userId: integer('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  telegramId: text('telegram_id').notNull().unique(),
  enabled: boolean('enabled').notNull().default(false),
  dailyQuiz: boolean('daily_quiz').notNull().default(false),
  quizTimezone: text('quiz_timezone').notNull().default('Europe/Moscow'),
  quizHour: integer('quiz_hour').notNull().default(9),
  siteNotifications: boolean('site_notifications').notNull().default(true),
  friendRatings: boolean('friend_ratings').notNull().default(true),
  shareRatings: boolean('share_ratings').notNull().default(false),
  startedAt: timestamp('started_at').notNull().defaultNow(),
  lastSentAt: timestamp('last_sent_at'),
}).enableRLS();
export const telegramUpdates = pgTable('mg_telegram_updates', {
  updateId: bigint('update_id', { mode: 'number' }).primaryKey(),
  telegramId: text('telegram_id').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, t => [index('mg_telegram_update_chat_date').on(t.telegramId, t.createdAt)]).enableRLS();
export const telegramOutbox = pgTable('mg_telegram_outbox', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  chatId: text('chat_id').notNull(),
  category: text('category').notNull(),
  notificationId: integer('notification_id').references(() => notifications.id, { onDelete: 'cascade' }),
  payload: jsonb('payload'),
  dedupeKey: text('dedupe_key'),
  quizDay: text('quiz_day').references(() => telegramDailyQuizzes.day),
  status: text('status').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  availableAt: timestamp('available_at').notNull().defaultNow(),
  lockedUntil: timestamp('locked_until'),
  lease: text('lease'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  finishedAt: timestamp('finished_at'),
}, t => [uniqueIndex('mg_telegram_notice_once').on(t.notificationId), index('mg_telegram_outbox_due').on(t.status,t.availableAt), uniqueIndex('mg_telegram_outbox_dedupe').on(t.dedupeKey)]).enableRLS();

export const telegramDailyQuizzes = pgTable('mg_tg_daily_quizzes', {
  day: text('day').primaryKey(), question: jsonb('question').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}).enableRLS();
export const telegramDailyAttempts = pgTable('mg_tg_daily_attempts', {
  id: serial('id').primaryKey(), userId: integer('user_id').notNull().references(() => users.id, {onDelete:'cascade'}),
  day: text('day').notNull().references(() => telegramDailyQuizzes.day), choice: integer('choice').notNull(),
  correct: boolean('correct').notNull(), xp: integer('xp').notNull(), createdAt: timestamp('created_at').notNull().defaultNow(),
}, t=>[uniqueIndex('mg_tg_daily_once').on(t.userId,t.day)]).enableRLS();
export const telegramDuels = pgTable('mg_tg_duels', {
  id:text('id').primaryKey(), rematchOf:text('rematch_of').references(():AnyPgColumn=>telegramDuels.id),hostId:integer('host_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
  guestId:integer('guest_id').references(()=>users.id,{onDelete:'cascade'}),questions:jsonb('questions').notNull(),
  hostReady:boolean('host_ready').notNull().default(false),guestReady:boolean('guest_ready').notNull().default(false),
  phase:text('phase').notNull().default('waiting'),startsAt:timestamp('starts_at'),createdAt:timestamp('created_at').notNull().defaultNow(),
  expiresAt:timestamp('expires_at').notNull().default(sql`now()+interval '1 hour'`),
},t=>[index('mg_tg_duel_host_date').on(t.hostId,t.createdAt),uniqueIndex('mg_tg_duel_rematch').on(t.rematchOf)]).enableRLS();
export const telegramDuelAnswers = pgTable('mg_tg_duel_answers', {
  id:serial('id').primaryKey(),duelId:text('duel_id').notNull().references(()=>telegramDuels.id,{onDelete:'cascade'}),
  userId:integer('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),round:integer('round').notNull(),
  choice:integer('choice').notNull(),correct:boolean('correct').notNull(),elapsedMs:integer('elapsed_ms').notNull(),
},t=>[uniqueIndex('mg_tg_duel_answer_once').on(t.duelId,t.userId,t.round)]).enableRLS();

// Explicit opt-in company recommendations. Telegram never supplies a full member list.
export const telegramGroupChats = pgTable('mg_tg_group_chats', {
  chatId:text('chat_id').primaryKey(), enabled:boolean('enabled').notNull().default(true),
  lastSentAt:timestamp('last_sent_at'), lastPickAt:timestamp('last_pick_at'),
}).enableRLS();
export const telegramGroupMembers = pgTable('mg_tg_group_members', {
  id:serial('id').primaryKey(), chatId:text('chat_id').notNull().references(()=>telegramGroupChats.chatId,{onDelete:'cascade'}),
  userId:integer('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),telegramId:text('telegram_id').notNull(),joinedAt:timestamp('joined_at').notNull().defaultNow(),
},t=>[uniqueIndex('mg_tg_group_user').on(t.chatId,t.userId),uniqueIndex('mg_tg_group_telegram').on(t.chatId,t.telegramId)]).enableRLS();
export const telegramQuizMedia = pgTable('mg_tg_quiz_media', {
  id:serial('id').primaryKey(),movieId:integer('movie_id').notNull().references(()=>movies.id,{onDelete:'cascade'}),url:text('url').notNull(),altText:text('alt_text').notNull(),rightsNote:text('rights_note').notNull(),theme:text('theme').notNull().default('Кино по кадрам'),enabled:boolean('enabled').notNull().default(true),approvedBy:integer('approved_by').references(()=>users.id,{onDelete:'set null'}),approvedAt:timestamp('approved_at').notNull().defaultNow(),
}).enableRLS();

// [DB:RETENTION] Optional private consents, truthful rating dates and anti-spam reservations.
export const telegramRetentionPreferences = pgTable('mg_tg_retention_preferences', {
  userId: integer('user_id').primaryKey().references(() => users.id, {onDelete:'cascade'}),
  streak: boolean('streak').notNull().default(false), anniversary: boolean('anniversary').notNull().default(false),
  social: boolean('social').notNull().default(false), shareReviews: boolean('share_reviews').notNull().default(false),
  socialSince: timestamp('social_since').notNull().defaultNow(), shareReviewsSince: timestamp('share_reviews_since').notNull().defaultNow(),
  lastCheckedAt: timestamp('last_checked_at'),
}).enableRLS();
export const ratingMoments = pgTable('mg_rating_moments', {
  ratingId: integer('rating_id').primaryKey().references(() => ratings.id,{onDelete:'cascade'}), perfectAt: timestamp('perfect_at'),
},t=>[index('mg_rating_moments_date').on(t.perfectAt)]).enableRLS();
export const telegramRetentionEvents = pgTable('mg_tg_retention_events', {
  id: serial('id').primaryKey(), userId: integer('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
  outboxId: integer('outbox_id').notNull().references(()=>telegramOutbox.id,{onDelete:'cascade'}),
  kind: text('kind').notNull(), sourceKey: text('source_key').notNull(), localDay: text('local_day').notNull(),
  expiresAt: timestamp('expires_at').notNull(), createdAt: timestamp('created_at').notNull().defaultNow(),
},t=>[uniqueIndex('mg_tg_retention_day').on(t.userId,t.localDay),uniqueIndex('mg_tg_retention_source').on(t.userId,t.sourceKey),uniqueIndex('mg_tg_retention_outbox').on(t.outboxId),index('mg_tg_retention_user_date').on(t.userId,t.createdAt)]).enableRLS();

// [DB:ASSISTANT] Legacy retired assistant table: retained for migration compatibility only.
export const cinemaAssistantDrafts = pgTable('mg_cinema_assistant_drafts', {
  id: text('id').primaryKey(), userId: integer('user_id').notNull().references(() => users.id, {onDelete:'cascade'}),
  movieId: integer('movie_id').notNull().references(() => movies.id, {onDelete:'cascade'}),
  action: text('action').notNull(), payload: jsonb('payload'), status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at').notNull().default(sql`timezone('UTC',now())`), expiresAt: timestamp('expires_at').notNull(),
}, t=>[index('mg_cinema_assistant_owner_date').on(t.userId,t.createdAt), index('mg_cinema_assistant_expiry').on(t.expiresAt)]).enableRLS();

// Permanent, server-awarded collection; only explicitly equipped items are public.
export const cinemaCollectibles = pgTable('mg_cinema_collectibles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  collectibleId: text('collectible_id').notNull(),
  earnedAt: timestamp('earned_at').notNull().defaultNow(),
  slot: integer('slot'),
}, t => [uniqueIndex('mg_collectible_owner_item').on(t.userId, t.collectibleId), uniqueIndex('mg_collectible_owner_slot').on(t.userId, t.slot), check('mg_collectible_slot_range', sql`${t.slot} IS NULL OR ${t.slot} BETWEEN 1 AND 3`)]).enableRLS();
