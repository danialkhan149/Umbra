BEGIN;
ALTER TABLE decision ADD COLUMN IF NOT EXISTS response text, ADD COLUMN IF NOT EXISTS "requestId" varchar;
CREATE OR REPLACE FUNCTION protect_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Journal is append only'; END;
$$;
CREATE OR REPLACE TRIGGER immutable BEFORE UPDATE OR DELETE ON decision FOR EACH ROW EXECUTE FUNCTION protect_history();
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname='positive_version') THEN
 ALTER TABLE decision ADD CONSTRAINT positive_version CHECK(version>0 AND actor IN ('director','observer'));
 END IF;
END $$;
COMMIT;
