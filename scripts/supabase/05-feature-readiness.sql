-- READ ONLY. Run in the SQL Editor of the SAME database used by the deployed app.
-- This checks metadata, not account details, birthday dates or recommendation text.
-- OK here means the listed tables/columns/RLS/indexes exist, NOT that the server's
-- database credentials/permissions or full schema are correct. Also run 03-schema-audit.sql.
-- If a table/column/index is missing, back up the database and apply the current
-- 01-upgrade.sql in full; do not create empty replacement tables by hand.
WITH expected_tables(feature, table_name, migration) AS (
 VALUES
 ('birthdays','mg_birthday_profiles','20261122-zzzzzzz-birthdays.sql'),
 ('birthdays','mg_birthday_awards','20261122-zzzzzzz-birthdays.sql'),
 ('site-premiere','mg_premiere_preferences','20261122-zzzzzzzz-site-premiere.sql'),
 ('site-premiere','mg_premiere_awards','20261122-zzzzzzzz-site-premiere.sql'),
 ('site-premiere','mg_premiere_capsule','20261122-zzzzzzzz-site-premiere.sql'),
 ('account-methods','mg_account_identities','20261122-zzzzzzzzz-account-methods.sql'),
 ('account-methods','mg_account_challenges','20261122-zzzzzzzzz-account-methods.sql')
), expected_columns(table_name, column_names) AS (
 VALUES
 ('mg_birthday_profiles',ARRAY['user_id','day','month','visibility','calendar','timezone','festive','changed_at','seen_year']),
 ('mg_birthday_awards',ARRAY['id','user_id','year','created_at']),
 ('mg_premiere_preferences',ARRAY['user_id','seen_year','festive']),
 ('mg_premiere_awards',ARRAY['id','user_id','year','created_at']),
 ('mg_premiere_capsule',ARRAY['id','user_id','year','movie_id','message','created_at']),
 ('mg_account_identities',ARRAY['id','user_id','provider','subject','created_at']),
 ('mg_account_challenges',ARRAY['id','user_id','purpose','token_hash','target','password_hash','session_hash','session_version','expires_at','created_at','attempts','sends','window_at'])
), expected_indexes(table_name, index_names) AS (
 VALUES
 ('mg_birthday_profiles',ARRAY['mg_birthday_profiles_pkey','mg_birthday_month_user']),
 ('mg_birthday_awards',ARRAY['mg_birthday_award_unique']),
 ('mg_premiere_preferences',ARRAY['mg_premiere_preferences_pkey']),
 ('mg_premiere_awards',ARRAY['mg_premiere_award_unique']),
 ('mg_premiere_capsule',ARRAY['mg_premiere_capsule_user_year','mg_premiere_capsule_year_id']),
 ('mg_account_identities',ARRAY['mg_identity_subject_unique','mg_identity_user_provider_unique']),
 ('mg_account_challenges',ARRAY['mg_account_challenge_user_purpose','mg_account_challenge_token'])
)
SELECT e.feature, e.table_name, e.migration,
 CASE WHEN c.oid IS NULL THEN 'MISSING TABLE'
      WHEN EXISTS (SELECT 1 FROM unnest(cols.column_names) AS names(name)
                   WHERE NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attname=names.name AND a.attnum>0 AND NOT a.attisdropped)) THEN 'MISSING COLUMN'
      WHEN NOT c.relrowsecurity THEN 'RLS DISABLED'
      WHEN EXISTS (SELECT 1 FROM unnest(idx.index_names) AS names(name)
                   WHERE NOT EXISTS (SELECT 1 FROM pg_index i JOIN pg_class ic ON ic.oid=i.indexrelid WHERE i.indrelid=c.oid AND ic.relname=names.name AND i.indisvalid AND i.indisready)) THEN 'MISSING INDEX'
      ELSE 'OK' END AS result
 FROM expected_tables e
 JOIN expected_columns cols USING(table_name)
 JOIN expected_indexes idx USING(table_name)
 LEFT JOIN pg_class c ON c.oid=to_regclass('public.'||e.table_name)
 ORDER BY e.feature,e.table_name;
