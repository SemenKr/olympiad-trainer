-- Prevent an old Finish from crossing the trigger installation boundary.
-- NOWAIT avoids a lock cycle with an existing learner transaction.
LOCK TABLE practice_journey_awards, practice_finish_receipts,
  practice_selected_receipts IN SHARE ROW EXCLUSIVE MODE NOWAIT;

CREATE TABLE practice_finish_policy (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  active_protocol integer NOT NULL CHECK (active_protocol > 0),
  paused boolean NOT NULL,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0)
);
INSERT INTO practice_finish_policy (active_protocol, paused) VALUES (1, false);

DO $install$
BEGIN
  EXECUTE format($function$
CREATE FUNCTION %1$I.require_finish_writer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  policy %1$I.practice_finish_policy%%ROWTYPE;
BEGIN
  SELECT * INTO policy FROM %1$I.practice_finish_policy WHERE singleton FOR SHARE;
  IF NOT FOUND OR policy.paused OR
    current_setting('ot.finish_protocol', true) IS DISTINCT FROM policy.active_protocol::text
  THEN
    RAISE EXCEPTION USING ERRCODE = 'OT001', MESSAGE = 'Practice Finish is temporarily unavailable';
  END IF;
  RETURN NEW;
END;
$$;
$function$, current_schema());
END;
$install$;
REVOKE ALL ON FUNCTION require_finish_writer() FROM PUBLIC;

CREATE TRIGGER require_finish_writer BEFORE INSERT ON practice_journey_awards
  FOR EACH ROW EXECUTE FUNCTION require_finish_writer();
CREATE TRIGGER require_finish_writer BEFORE INSERT ON practice_finish_receipts
  FOR EACH ROW EXECUTE FUNCTION require_finish_writer();
CREATE TRIGGER require_finish_writer BEFORE INSERT ON practice_selected_receipts
  FOR EACH ROW EXECUTE FUNCTION require_finish_writer();
