-- Resin Supabase schema alignment (web + iOS + Chrome extension)
-- Safe to re-run (IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).

-- 1) blocking_sessions
CREATE TABLE IF NOT EXISTS public.blocking_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text,
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  status text DEFAULT 'active',
  is_active boolean DEFAULT true,
  device_scheduled boolean DEFAULT false,
  created_by text DEFAULT 'web',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.blocking_sessions ADD COLUMN IF NOT EXISTS title text;
ALTER TABLE public.blocking_sessions ADD COLUMN IF NOT EXISTS status text DEFAULT 'active';
ALTER TABLE public.blocking_sessions ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;
ALTER TABLE public.blocking_sessions ADD COLUMN IF NOT EXISTS device_scheduled boolean DEFAULT false;
ALTER TABLE public.blocking_sessions ADD COLUMN IF NOT EXISTS created_by text DEFAULT 'web';
ALTER TABLE public.blocking_sessions ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
ALTER TABLE public.blocking_sessions ADD COLUMN IF NOT EXISTS automation_id uuid;

DO $$
BEGIN
  IF to_regclass('public.focus_automations') IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM pg_constraint
      WHERE conname = 'blocking_sessions_automation_id_fkey'
        AND conrelid = 'public.blocking_sessions'::regclass
    ) THEN
    ALTER TABLE public.blocking_sessions
      ADD CONSTRAINT blocking_sessions_automation_id_fkey
      FOREIGN KEY (automation_id)
      REFERENCES public.focus_automations(id)
      ON DELETE CASCADE;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_blocking_sessions_automation_id
  ON public.blocking_sessions(automation_id)
  WHERE automation_id IS NOT NULL;

ALTER TABLE public.blocking_sessions
  DROP CONSTRAINT IF EXISTS blocking_sessions_valid_window;
ALTER TABLE public.blocking_sessions
  ADD CONSTRAINT blocking_sessions_valid_window
  CHECK (end_time > start_time AND end_time <= start_time + INTERVAL '24 hours')
  NOT VALID;

CREATE INDEX IF NOT EXISTS idx_blocking_sessions_user_id ON public.blocking_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_blocking_sessions_active ON public.blocking_sessions(is_active, user_id);

ALTER TABLE public.blocking_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own blocking sessions" ON public.blocking_sessions;
CREATE POLICY "Users can view their own blocking sessions"
  ON public.blocking_sessions FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create blocking sessions" ON public.blocking_sessions;
CREATE POLICY "Users can create blocking sessions"
  ON public.blocking_sessions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own blocking sessions" ON public.blocking_sessions;
CREATE POLICY "Users can update their own blocking sessions"
  ON public.blocking_sessions FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own blocking sessions" ON public.blocking_sessions;
CREATE POLICY "Users can delete their own blocking sessions"
  ON public.blocking_sessions FOR DELETE
  USING (auth.uid() = user_id);

-- 2) profiles toggles used by web + extension
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS extension_enabled boolean DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS blocking_enabled boolean DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS blocked_domains text[] DEFAULT '{}'::text[];

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can update their own profile extension status" ON public.profiles;
CREATE POLICY "Users can update their own profile extension status"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.protect_profile_entitlements()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  protected_column text;
BEGIN
  IF current_user = 'authenticated' THEN
    IF TG_OP = 'INSERT' AND COALESCE(NEW.account_type, 'free') <> 'free' THEN
      RAISE EXCEPTION 'account_type can only be set by the service role'
        USING ERRCODE = '42501';
    ELSIF TG_OP = 'UPDATE' THEN
      FOREACH protected_column IN ARRAY ARRAY[
        'account_type',
        'total_stones',
        'current_streak',
        'longest_streak',
        'longest_streak_at',
        'last_active_date',
        'last_session_date',
        'sessions_completed_count',
        'sessions_completed_streak',
        'forest_health',
        'unlocked_tree_ids'
      ] LOOP
        IF to_jsonb(NEW) -> protected_column IS DISTINCT FROM to_jsonb(OLD) -> protected_column THEN
          RAISE EXCEPTION '% can only be changed by trusted server code', protected_column
            USING ERRCODE = '42501';
        END IF;
      END LOOP;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profile_entitlements() FROM PUBLIC;

DROP TRIGGER IF EXISTS protect_profile_entitlements ON public.profiles;
CREATE TRIGGER protect_profile_entitlements
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_entitlements();

-- 3) amber_sessions
CREATE TABLE IF NOT EXISTS public.amber_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  raw_text text,
  display_title text,
  description text,
  status text DEFAULT 'draft' CHECK (status IN ('draft','processing','scheduled','active','completed','canceled','failed')),
  intensity numeric,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.amber_sessions ADD COLUMN IF NOT EXISTS raw_text text;
ALTER TABLE public.amber_sessions ADD COLUMN IF NOT EXISTS display_title text;
ALTER TABLE public.amber_sessions ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public.amber_sessions ADD COLUMN IF NOT EXISTS status text DEFAULT 'draft';
ALTER TABLE public.amber_sessions ADD COLUMN IF NOT EXISTS intensity numeric;
ALTER TABLE public.amber_sessions ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
ALTER TABLE public.amber_sessions ADD COLUMN IF NOT EXISTS sync_source text;
ALTER TABLE public.amber_sessions ADD COLUMN IF NOT EXISTS source_updated_at timestamptz;

UPDATE public.amber_sessions
SET source_updated_at = COALESCE(source_updated_at, updated_at, created_at)
WHERE sync_source = 'ios'
  AND source_updated_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_amber_sessions_user_id ON public.amber_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_amber_sessions_status ON public.amber_sessions(status);

ALTER TABLE public.amber_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own amber sessions" ON public.amber_sessions;
CREATE POLICY "Users can view their own amber sessions"
  ON public.amber_sessions FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create amber sessions" ON public.amber_sessions;
CREATE POLICY "Users can create amber sessions"
  ON public.amber_sessions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own amber sessions" ON public.amber_sessions;
CREATE POLICY "Users can update their own amber sessions"
  ON public.amber_sessions FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own amber sessions" ON public.amber_sessions;
CREATE POLICY "Users can delete their own amber sessions"
  ON public.amber_sessions FOR DELETE
  USING (auth.uid() = user_id);

-- 4) amber_tasks
CREATE TABLE IF NOT EXISTS public.amber_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.amber_sessions(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  estimated_minutes integer,
  sequence_order integer DEFAULT 1,
  start_time timestamptz,
  end_time timestamptz,
  calendar_event_id text,
  requires_focus boolean DEFAULT false,
  requires_camera_verification boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_amber_tasks_session_id ON public.amber_tasks(session_id);
CREATE INDEX IF NOT EXISTS idx_amber_tasks_start_time ON public.amber_tasks(start_time);

ALTER TABLE public.amber_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view tasks for their sessions" ON public.amber_tasks;
CREATE POLICY "Users can view tasks for their sessions"
  ON public.amber_tasks FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.amber_sessions s
      WHERE s.id = public.amber_tasks.session_id
        AND s.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can insert tasks for their sessions" ON public.amber_tasks;
CREATE POLICY "Users can insert tasks for their sessions"
  ON public.amber_tasks FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.amber_sessions s
      WHERE s.id = public.amber_tasks.session_id
        AND s.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can update tasks for their sessions" ON public.amber_tasks;
CREATE POLICY "Users can update tasks for their sessions"
  ON public.amber_tasks FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.amber_sessions s
      WHERE s.id = public.amber_tasks.session_id
        AND s.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.amber_sessions s
      WHERE s.id = public.amber_tasks.session_id
        AND s.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can delete tasks for their sessions" ON public.amber_tasks;
CREATE POLICY "Users can delete tasks for their sessions"
  ON public.amber_tasks FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.amber_sessions s
      WHERE s.id = public.amber_tasks.session_id
        AND s.user_id = auth.uid()
    )
  );

-- 5) updated_at function + triggers
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_blocking_sessions_updated_at ON public.blocking_sessions;
CREATE TRIGGER update_blocking_sessions_updated_at
  BEFORE UPDATE ON public.blocking_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_amber_sessions_updated_at ON public.amber_sessions;
CREATE TRIGGER update_amber_sessions_updated_at
  BEFORE UPDATE ON public.amber_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_amber_tasks_updated_at ON public.amber_tasks;
CREATE TRIGGER update_amber_tasks_updated_at
  BEFORE UPDATE ON public.amber_tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 6) serialize group-session joins so concurrent requests cannot exceed capacity
CREATE OR REPLACE FUNCTION public.enforce_group_session_join()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  focus_session public.group_focus_sessions%ROWTYPE;
  active_participant_count integer;
BEGIN
  IF TG_OP = 'UPDATE'
    AND (NEW.session_id IS DISTINCT FROM OLD.session_id OR NEW.user_id IS DISTINCT FROM OLD.user_id) THEN
    RAISE EXCEPTION 'Session participation identity cannot change' USING ERRCODE = '23514';
  END IF;

  IF NEW.left_at IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT session.*
  INTO focus_session
  FROM public.group_focus_sessions AS session
  WHERE session.id = NEW.session_id
  FOR UPDATE;

  IF focus_session.id IS NULL
    OR focus_session.status NOT IN ('scheduled', 'active')
    OR focus_session.start_time IS NULL
    OR focus_session.duration_minutes IS NULL
    OR focus_session.duration_minutes <= 0
    OR focus_session.max_participants IS NULL
    OR focus_session.max_participants <= 0
    OR focus_session.start_time + make_interval(mins => focus_session.duration_minutes) <= now()
    OR (focus_session.status = 'scheduled' AND focus_session.start_time <= now()) THEN
    RAISE EXCEPTION 'Session cannot be joined' USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.focus_group_members AS membership
    WHERE membership.group_id = focus_session.group_id
      AND membership.user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'User is not a group member' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.group_session_participants AS participant
    WHERE participant.session_id = NEW.session_id
      AND participant.user_id = NEW.user_id
      AND (TG_OP = 'INSERT' OR participant.id <> NEW.id)
  ) THEN
    RAISE EXCEPTION 'Session participant already exists' USING ERRCODE = '23505';
  END IF;

  SELECT count(*)
  INTO active_participant_count
  FROM public.group_session_participants AS participant
  WHERE participant.session_id = NEW.session_id
    AND participant.left_at IS NULL
    AND (TG_OP = 'INSERT' OR participant.id <> NEW.id);

  IF active_participant_count >= focus_session.max_participants THEN
    RAISE EXCEPTION 'Session is full' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_group_session_join() FROM PUBLIC;

DROP TRIGGER IF EXISTS enforce_group_session_join ON public.group_session_participants;
CREATE TRIGGER enforce_group_session_join
  BEFORE INSERT OR UPDATE ON public.group_session_participants
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_group_session_join();

-- 7) server-only atomic rewards
DO $$
DECLARE
  legacy_reward_function text;
BEGIN
  FOR legacy_reward_function IN
    SELECT function_oid::regprocedure::text
    FROM (
      SELECT procedure.oid AS function_oid
      FROM pg_proc AS procedure
      JOIN pg_namespace AS namespace ON namespace.oid = procedure.pronamespace
      WHERE namespace.nspname = 'public'
        AND procedure.proname = 'apply_reward_atomic'
    ) AS legacy_functions
  LOOP
    EXECUTE format(
      'REVOKE ALL ON FUNCTION %s FROM PUBLIC, authenticated',
      legacy_reward_function
    );
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_reward_atomic_server(
  p_user_id uuid,
  p_session_id uuid,
  p_new_streak integer,
  p_stones_delta integer,
  p_forest_health_gain integer,
  p_celebration_level text,
  p_message text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  rewarded_session_id uuid;
  updated_total_stones integer;
  updated_forest_health integer;
BEGIN
  IF p_new_streak < 0 OR p_new_streak > 100000
    OR p_stones_delta < 0 OR p_stones_delta > 1000
    OR p_forest_health_gain < 0 OR p_forest_health_gain > 100
    OR p_celebration_level IS NULL OR length(p_celebration_level) > 32
    OR p_message IS NULL OR length(p_message) > 500 THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_reward');
  END IF;

  SELECT session.id
  INTO rewarded_session_id
  FROM public.amber_sessions AS session
  WHERE session.id = p_session_id
    AND session.user_id = p_user_id
    AND session.status IN ('scheduled', 'accepted', 'active', 'completed')
    AND COALESCE(session.was_celebrated, false) = false
    AND EXISTS (
      SELECT 1
      FROM public.amber_tasks AS task
      WHERE task.session_id = session.id
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.amber_tasks AS task
      WHERE task.session_id = session.id
        AND (task.end_time IS NULL OR task.end_time > now())
    )
  FOR UPDATE;

  IF rewarded_session_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'session_not_eligible');
  END IF;

  UPDATE public.profiles
  SET total_stones = COALESCE(total_stones, 0) + p_stones_delta,
      current_streak = p_new_streak,
      forest_health = LEAST(100, COALESCE(forest_health, 100) + p_forest_health_gain),
      last_session_date = now(),
      updated_at = now()
  WHERE id = p_user_id
  RETURNING total_stones, forest_health
  INTO updated_total_stones, updated_forest_health;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.amber_sessions
  SET status = 'completed',
      was_celebrated = true,
      updated_at = now()
  WHERE id = rewarded_session_id;

  RETURN jsonb_build_object(
    'success', true,
    'total_stones', updated_total_stones,
    'forest_health', updated_forest_health
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_reward_atomic_server(uuid, uuid, integer, integer, integer, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_reward_atomic_server(uuid, uuid, integer, integer, integer, text, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.apply_reward_atomic_server(uuid, uuid, integer, integer, integer, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.increment_profile_stones_server(
  p_user_ids uuid[],
  p_stones_delta integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requested_user_count integer;
  updated_user_count integer;
BEGIN
  requested_user_count := COALESCE(cardinality(p_user_ids), 0);
  IF requested_user_count < 1 OR requested_user_count > 10
    OR p_stones_delta < 1 OR p_stones_delta > 1000
    OR (SELECT count(DISTINCT user_id) FROM unnest(p_user_ids) AS requested(user_id)) <> requested_user_count THEN
    RAISE EXCEPTION 'Invalid stone increment request' USING ERRCODE = '22023';
  END IF;

  UPDATE public.profiles
  SET total_stones = COALESCE(total_stones, 0) + p_stones_delta,
      updated_at = now()
  WHERE id = ANY(p_user_ids);

  GET DIAGNOSTICS updated_user_count = ROW_COUNT;
  IF updated_user_count <> requested_user_count THEN
    RAISE EXCEPTION 'One or more profiles were not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN updated_user_count;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_profile_stones_server(uuid[], integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.increment_profile_stones_server(uuid[], integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.increment_profile_stones_server(uuid[], integer) TO service_role;

CREATE OR REPLACE FUNCTION public.merge_daily_activity_server(
  p_user_id uuid,
  p_activity_date date,
  p_focus_minutes integer,
  p_amber_plans_completed integer,
  p_notes_created integer,
  p_stones_earned integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  activity jsonb;
BEGIN
  IF p_user_id IS NULL OR p_activity_date IS NULL
    OR p_focus_minutes < 0 OR p_focus_minutes > 1440
    OR p_amber_plans_completed < 0 OR p_amber_plans_completed > 10000
    OR p_notes_created < 0 OR p_notes_created > 10000
    OR p_stones_earned < 0 OR p_stones_earned > 10000 THEN
    RAISE EXCEPTION 'Invalid daily activity request' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_activity_date::text, 0));

  UPDATE public.daily_activity
  SET focus_minutes = CASE
        WHEN p_focus_minutes IS NULL THEN focus_minutes
        ELSE GREATEST(COALESCE(focus_minutes, 0), p_focus_minutes)
      END,
      amber_plans_completed = CASE
        WHEN p_amber_plans_completed IS NULL THEN amber_plans_completed
        ELSE GREATEST(COALESCE(amber_plans_completed, 0), p_amber_plans_completed)
      END,
      notes_created = CASE
        WHEN p_notes_created IS NULL THEN notes_created
        ELSE GREATEST(COALESCE(notes_created, 0), p_notes_created)
      END,
      stones_earned = CASE
        WHEN p_stones_earned IS NULL THEN stones_earned
        ELSE GREATEST(COALESCE(stones_earned, 0), p_stones_earned)
      END,
      updated_at = now()
  WHERE user_id = p_user_id
    AND activity_date = p_activity_date
  RETURNING jsonb_build_object(
    'id', id,
    'activity_date', activity_date,
    'focus_minutes', focus_minutes,
    'amber_plans_completed', amber_plans_completed,
    'notes_created', notes_created,
    'stones_earned', stones_earned,
    'updated_at', updated_at
  ) INTO activity;

  IF activity IS NULL THEN
    INSERT INTO public.daily_activity (
      user_id,
      activity_date,
      focus_minutes,
      amber_plans_completed,
      notes_created,
      stones_earned,
      created_at,
      updated_at
    ) VALUES (
      p_user_id,
      p_activity_date,
      COALESCE(p_focus_minutes, 0),
      COALESCE(p_amber_plans_completed, 0),
      COALESCE(p_notes_created, 0),
      COALESCE(p_stones_earned, 0),
      now(),
      now()
    )
    RETURNING jsonb_build_object(
      'id', id,
      'activity_date', activity_date,
      'focus_minutes', focus_minutes,
      'amber_plans_completed', amber_plans_completed,
      'notes_created', notes_created,
      'stones_earned', stones_earned,
      'updated_at', updated_at
    ) INTO activity;
  END IF;

  RETURN activity;
END;
$$;

REVOKE ALL ON FUNCTION public.merge_daily_activity_server(uuid, date, integer, integer, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.merge_daily_activity_server(uuid, date, integer, integer, integer, integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.merge_daily_activity_server(uuid, date, integer, integer, integer, integer) TO service_role;

-- 8) grants
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.blocking_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.amber_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.amber_tasks TO authenticated;
