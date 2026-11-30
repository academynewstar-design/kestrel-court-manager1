DO $fix$ DECLARE d text; BEGIN
SELECT pg_get_functiondef('kestrel_groups.kitchener_attendance_limit()'::regprocedure) INTO d;
d:=replace(d,'s.location_id=17 AND s.court IN (''Court 3'',''Court 4'',''Court 5'')','s.location_id=17 AND (s.court IN (''Court 3'',''Court 4'',''Court 5'') OR (s.court=''Court 6'' AND s.recurring_schedule_id=38))');
d:=replace(d,'s.location_id=17 AND v_court IN (''Court 3'',''Court 4'',''Court 5'')','s.location_id=17 AND (v_court IN (''Court 3'',''Court 4'',''Court 5'') OR (v_court=''Court 6'' AND s.recurring_schedule_id=38))');
EXECUTE d;
UPDATE public.sessions SET capacity=6 WHERE recurring_schedule_id=38 AND court='Court 6' AND session_date >= (now() AT TIME ZONE 'America/Toronto')::date;
END $fix$;