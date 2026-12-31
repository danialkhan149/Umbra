BEGIN;
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname='command_matches_version') THEN
 ALTER TABLE decision ADD CONSTRAINT command_matches_version CHECK ((command::jsonb->>'version')::integer = version-1 AND command::jsonb->>'key'=key AND (snapshot::jsonb->>'version')::integer=version);
 END IF;
END $$;
COMMIT;
