-- Additive: historical mg_ratings.value remains unchanged. No fabricated criteria.
CREATE TABLE IF NOT EXISTS mg_rating_details (
  user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  movie_id integer NOT NULL REFERENCES mg_movies(id) ON DELETE CASCADE,
  story real NOT NULL CHECK (story BETWEEN 1 AND 10 AND story*2=floor(story*2)),
  visuals real NOT NULL CHECK (visuals BETWEEN 1 AND 10 AND visuals*2=floor(visuals*2)),
  sound real NOT NULL CHECK (sound BETWEEN 1 AND 10 AND sound*2=floor(sound*2)),
  acting real NOT NULL CHECK (acting BETWEEN 1 AND 10 AND acting*2=floor(acting*2)),
  atmosphere real NOT NULL CHECK (atmosphere BETWEEN 1 AND 10 AND atmosphere*2=floor(atmosphere*2)),
  CONSTRAINT mg_rating_details_unique UNIQUE (user_id,movie_id)
);
CREATE INDEX IF NOT EXISTS mg_rating_details_movie ON mg_rating_details(movie_id);
CREATE TABLE IF NOT EXISTS mg_movie_emotions (
  user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  movie_id integer NOT NULL REFERENCES mg_movies(id) ON DELETE CASCADE,
  emotions text[] NOT NULL,
  CONSTRAINT mg_movie_emotions_unique UNIQUE (user_id,movie_id),
  CONSTRAINT mg_movie_emotions_valid CHECK (
    cardinality(emotions) BETWEEN 1 AND 3 AND array_ndims(emotions)=1
    AND array_position(emotions,NULL) IS NULL
    AND emotions <@ ARRAY['joy','moved','anxious','surprised','inspired','calm','scared','indifferent']::text[]
    AND cardinality(array_positions(emotions,'joy'))<=1
    AND cardinality(array_positions(emotions,'moved'))<=1
    AND cardinality(array_positions(emotions,'anxious'))<=1
    AND cardinality(array_positions(emotions,'surprised'))<=1
    AND cardinality(array_positions(emotions,'inspired'))<=1
    AND cardinality(array_positions(emotions,'calm'))<=1
    AND cardinality(array_positions(emotions,'scared'))<=1
    AND cardinality(array_positions(emotions,'indifferent'))<=1
  )
);
CREATE INDEX IF NOT EXISTS mg_movie_emotions_movie ON mg_movie_emotions(movie_id);
ALTER TABLE mg_rating_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_movie_emotions ENABLE ROW LEVEL SECURITY;
-- These tables are accessed only through the authenticated server DB role, not the public data API.
