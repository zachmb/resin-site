import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { normalizeTimeZone, recurringFocusSessionId, recurringFocusStarts } from '$lib/server/recurringFocus';
import { userHasProAccess } from '$lib/server/auth';

const NO_STORE_HEADERS = {
    'Cache-Control': 'no-store, max-age=0',
    Pragma: 'no-cache'
};
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const MAX_TITLE_LENGTH = 120;
const MAX_DAYS_OF_WEEK_LENGTH = 64;
const MAX_DURATION_MINUTES = 8 * 60;
const MAX_ENABLED_AUTOMATIONS = 50;
const MAX_SESSIONS_TO_CREATE = 200;
const MAX_EXISTING_SESSIONS = 1000;

export const POST: RequestHandler = async ({ locals: { getAuthenticatedSupabase, session }, setHeaders }) => {
    setHeaders({
        'cache-control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'pragma': 'no-cache',
        'expires': '0'
    });

    try {
        if (!session) {
            return json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS });
        }
        if (!(await userHasProAccess(session.user.id))) {
            return json({
                error: 'Pro required',
                code: 'PRO_REQUIRED',
                message: 'Web focus routines require Resin Pro.'
            }, { status: 402, headers: NO_STORE_HEADERS });
        }

        const supabase = await getAuthenticatedSupabase();

        // Fetch all enabled automations for this user
        const { data: automations, error: fetchError } = await supabase
            .from('focus_automations')
            .select('id, title, time, days_of_week, duration_minutes')
            .eq('user_id', session.user.id)
            .eq('enabled', true)
            .limit(MAX_ENABLED_AUTOMATIONS + 1);

        if (fetchError) throw fetchError;

        if (!automations || automations.length === 0) {
            return json({ success: true, expanded: 0 }, { headers: NO_STORE_HEADERS });
        }
        if (automations.length > MAX_ENABLED_AUTOMATIONS) {
            return json({ error: 'Too many enabled automations to expand at once' }, { status: 413, headers: NO_STORE_HEADERS });
        }

        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('timezone')
            .eq('id', session.user.id)
            .maybeSingle();
        if (profileError || !profile) throw profileError ?? new Error('Profile not found');
        const timeZone = normalizeTimeZone(profile?.timezone);
        const now = new Date();

        const sessionsToCreate: any[] = [];
        const horizon = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
        const { data: existingSessions, error: existingSessionsError } = await supabase
            .from('blocking_sessions')
            .select('title, start_time')
            .eq('user_id', session.user.id)
            .gte('start_time', now.toISOString())
            .lte('start_time', horizon.toISOString())
            .limit(MAX_EXISTING_SESSIONS + 1);
        if (existingSessionsError) throw existingSessionsError;
        if ((existingSessions?.length ?? 0) > MAX_EXISTING_SESSIONS) {
            return json({ error: 'Too many scheduled sessions to expand safely' }, { status: 413, headers: NO_STORE_HEADERS });
        }
        const existingKeys = new Set((existingSessions || []).map((existingSession) =>
            `${existingSession.title}\u0000${Math.floor(new Date(existingSession.start_time).getTime() / 60000)}`
        ));

        // Expand each automation into blocking_sessions for the next 7 days
        for (const automation of automations) {
            // Parse time "HH:MM"
            const timeMatch = typeof automation.time === 'string' ? TIME_RE.exec(automation.time) : null;
            const durationMinutes = Number(automation.duration_minutes);
            const validTitle = typeof automation.title === 'string' &&
                automation.title.trim().length > 0 &&
                automation.title.length <= MAX_TITLE_LENGTH &&
                !CONTROL_CHAR_RE.test(automation.title);
            const validDays = typeof automation.days_of_week === 'string' &&
                automation.days_of_week.length <= MAX_DAYS_OF_WEEK_LENGTH;
            if (!validTitle || !validDays || !timeMatch || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > MAX_DURATION_MINUTES) {
                console.warn('[focus/expand-automations] Skipping invalid automation');
                continue;
            }
            const starts = recurringFocusStarts(
                now,
                automation.days_of_week,
                automation.time,
                timeZone,
                MAX_SESSIONS_TO_CREATE - sessionsToCreate.length
            );
            for (const startTime of starts) {
                const key = `${automation.title}\u0000${Math.floor(startTime.getTime() / 60000)}`;
                if (existingKeys.has(key)) continue;
                const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);
                sessionsToCreate.push({
                    id: recurringFocusSessionId(automation.id, startTime),
                    automation_id: automation.id,
                    user_id: session.user.id,
                    title: automation.title,
                    start_time: startTime.toISOString(),
                    end_time: endTime.toISOString(),
                    is_active: true,
                    device_scheduled: false
                });
                existingKeys.add(key);
            }
        }

        // Batch insert sessions
        if (sessionsToCreate.length > 0) {
            const { data: insertedSessions, error: insertError } = await supabase
                .from('blocking_sessions')
                .upsert(sessionsToCreate, { onConflict: 'id', ignoreDuplicates: true })
                .select('id');

            if (insertError) throw insertError;
            sessionsToCreate.length = insertedSessions?.length ?? 0;
        }

        return json({
            success: true,
            automations: automations.length,
            expanded: sessionsToCreate.length
        }, { headers: NO_STORE_HEADERS });
    } catch {
        console.error('Error expanding automations');
        return json({ error: 'Failed to expand focus automations' }, { status: 500, headers: NO_STORE_HEADERS });
    }
};
