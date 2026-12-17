import { fail, redirect } from '@sveltejs/kit';
import type { PageServerLoad, Actions } from './$types';
import { isPermanentAPNsTokenFailure, sendPushWithResult } from '$lib/services/apns';
import type { APNsPayload } from '$lib/services/apns';
import { adminClient, userHasProAccess } from '$lib/server/auth';
import { normalizeTimeZone, recurringFocusSessionId, recurringFocusStarts, timeStringInTimeZone } from '$lib/server/recurringFocus';

const MIN_FOCUS_MINUTES = 1;
const MAX_FOCUS_MINUTES = 480;
const MAX_FOCUS_SCHEDULE_AHEAD_MS = 14 * 24 * 60 * 60 * 1000;
const ACTIVE_DEVICE_WINDOW_MS = 10 * 60 * 1000;
const MAX_TITLE_LENGTH = 120;
const MAX_FOCUS_PAGE_SESSIONS = 100;
const MAX_FOCUS_PAGE_AUTOMATIONS = 50;
const MAX_FOCUS_PAGE_FRIENDSHIPS = 200;
const MAX_FOCUS_PAGE_GROUPS = 100;
const MAX_FOCUS_PAGE_PUSH_TOKENS = 50;
const MAX_FOCUS_PAGE_EXPANSIONS = 200;
const MAX_EXISTING_EXPANSION_SESSIONS = 1000;
const MAX_DISPLAY_NAME_LENGTH = 80;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/g;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const SESSION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FOCUS_DAYS = new Map([
    ['monday', 'Monday'],
    ['tuesday', 'Tuesday'],
    ['wednesday', 'Wednesday'],
    ['thursday', 'Thursday'],
    ['friday', 'Friday'],
    ['saturday', 'Saturday'],
    ['sunday', 'Sunday']
]);

function sanitizeFocusTitle(value: unknown): string {
    return typeof value === 'string'
        ? value.replace(CONTROL_CHAR_RE, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH)
        : '';
}

function cleanDisplayName(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const displayName = value.replace(CONTROL_CHAR_RE, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_DISPLAY_NAME_LENGTH);
    return displayName || null;
}

function parseFocusDuration(value: FormDataEntryValue | null, fallback: number): number {
    if (value === null) return fallback;
    if (typeof value !== 'string' || !/^\d+$/.test(value)) return NaN;
    const duration = Number(value);
    return Number.isSafeInteger(duration) ? duration : NaN;
}

function normalizeFocusDays(value: FormDataEntryValue | null): string | null {
    if (typeof value !== 'string') return null;
    const normalized: string[] = [];
    for (const rawDay of value.split(',')) {
        const day = FOCUS_DAYS.get(rawDay.trim().toLowerCase());
        if (!day) return null;
        if (!normalized.includes(day)) normalized.push(day);
    }
    return normalized.length > 0 ? normalized.join(',') : null;
}

function parseFocusTimeZone(value: FormDataEntryValue | null): string | null {
    if (typeof value !== 'string') return null;
    const candidate = value.trim();
    if (!candidate || candidate.length > 64) return null;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format();
        return candidate;
    } catch {
        return null;
    }
}

function focusActionFailure(action: string, userMessage = 'Something went sideways. Please try again.'): { success: false; error: string } {
    console.error(`[focus] ${action} failed`);
    return { success: false, error: userMessage };
}

async function sendIOSPushesWithCleanup(
    supabase: any,
    userIds: string | string[],
    tokens: { token: string }[],
    payload: APNsPayload
) {
    const results = await Promise.allSettled(tokens.map(async ({ token }) => {
        const result = await sendPushWithResult(token, payload);
        return { token, permanentFailure: isPermanentAPNsTokenFailure(result) };
    }));

    const permanentlyFailedTokens = results
        .filter((result): result is PromiseFulfilledResult<{ token: string; permanentFailure: boolean }> =>
            result.status === 'fulfilled' && result.value.permanentFailure
        )
        .map((result) => result.value.token);

    if (permanentlyFailedTokens.length > 0) {
        const scopedUserIds = Array.isArray(userIds) ? userIds : [userIds];
        const { error } = await supabase
            .from('device_tokens')
            .update({ is_active: false, last_used_at: null, updated_at: new Date().toISOString() })
            .in('token', permanentlyFailedTokens)
            .in('user_id', scopedUserIds);

        if (error) {
            console.warn('[focus] Failed to deactivate stale APNs token(s)');
        }
    }
}

function validateFocusWindow(startTime: Date, endTime: Date): string | null {
    const durationMinutes = (endTime.getTime() - startTime.getTime()) / 60_000;
    if (!Number.isFinite(startTime.getTime()) || !Number.isFinite(endTime.getTime())) {
        return 'Invalid session time';
    }
    if (durationMinutes < MIN_FOCUS_MINUTES || durationMinutes > MAX_FOCUS_MINUTES) {
        return `Duration must be between ${MIN_FOCUS_MINUTES} and ${MAX_FOCUS_MINUTES} minutes`;
    }
    const now = Date.now();
    if (endTime.getTime() <= now) {
        return 'Focus session has already ended';
    }
    if (startTime.getTime() > now + MAX_FOCUS_SCHEDULE_AHEAD_MS) {
        return 'Focus sessions can only be scheduled within the next 14 days';
    }
    return null;
}

function parseFocusWindow(startIso: string, duration: number): { startTime: Date; endTime: Date } | { error: string } {
    if (!Number.isFinite(duration) || duration < MIN_FOCUS_MINUTES || duration > MAX_FOCUS_MINUTES) {
        return { error: `Duration must be between ${MIN_FOCUS_MINUTES} and ${MAX_FOCUS_MINUTES} minutes` };
    }
    const startTime = new Date(startIso);
    if (!Number.isFinite(startTime.getTime())) {
        return { error: 'Invalid session start time' };
    }
    const endTime = new Date(startTime.getTime() + duration * 60 * 1000);
    const validationError = validateFocusWindow(startTime, endTime);
    if (validationError) return { error: validationError };
    return { startTime, endTime };
}

export const load: PageServerLoad = async ({ locals: { getAuthenticatedSupabase, getUser, session }, setHeaders, url }) => {
    // Disable server caching for fresh data
    setHeaders({
        'cache-control': 'no-cache, no-store, must-revalidate'
    });

    const user = await getUser();

    if (!user || !session) {
        throw redirect(303, `/login?next=${encodeURIComponent(url.pathname + url.search)}`);
    }

    const supabase = await getAuthenticatedSupabase();
    const hasProAccess = await userHasProAccess(user.id);

    // Expand focus automations into blocking sessions for next 7 days
    // This ensures coverage whether user opened the app or not
    const automationExpansionFailed = hasProAccess ? await (async () => {
        try {
            // Fetch enabled automations
            const { data: automations } = await supabase
                .from('focus_automations')
                .select('id, title, time, duration_minutes, days_of_week')
                .eq('user_id', user.id)
                .eq('enabled', true)
                .limit(MAX_FOCUS_PAGE_AUTOMATIONS + 1);

            if (!automations || automations.length === 0) return false;

            const now = new Date();
            const { data: profile } = await supabase
                .from('profiles')
                .select('timezone')
                .eq('id', user.id)
                .maybeSingle();
            const timeZone = normalizeTimeZone(profile?.timezone);

            const sessionsToCreate: any[] = [];
            const horizon = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
            const { data: existingSessions, error: existingSessionsError } = await supabase
                .from('blocking_sessions')
                .select('title, start_time')
                .eq('user_id', user.id)
                .gte('start_time', now.toISOString())
                .lte('start_time', horizon.toISOString())
                .limit(MAX_EXISTING_EXPANSION_SESSIONS + 1);
            if (existingSessionsError) throw existingSessionsError;
            if ((existingSessions?.length ?? 0) > MAX_EXISTING_EXPANSION_SESSIONS) {
                throw new Error('Too many sessions to expand safely');
            }
            const existingKeys = new Set((existingSessions || []).map((session) =>
                `${session.title}\u0000${Math.floor(new Date(session.start_time).getTime() / 60000)}`
            ));

            for (const automation of automations) {
                const durationMinutes = Number(automation.duration_minutes);
                if (!Number.isInteger(durationMinutes) || durationMinutes < MIN_FOCUS_MINUTES || durationMinutes > MAX_FOCUS_MINUTES) {
                    continue;
                }
                const starts = recurringFocusStarts(
                    now,
                    automation.days_of_week,
                    automation.time,
                    timeZone,
                    MAX_FOCUS_PAGE_EXPANSIONS - sessionsToCreate.length
                );
                for (const startTime of starts) {
                    const key = `${automation.title}\u0000${Math.floor(startTime.getTime() / 60000)}`;
                    if (existingKeys.has(key)) continue;
                    const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);
                    sessionsToCreate.push({
                        id: recurringFocusSessionId(automation.id, startTime),
                        automation_id: automation.id,
                        user_id: user.id,
                        title: automation.title,
                        start_time: startTime.toISOString(),
                        end_time: endTime.toISOString(),
                        is_active: true,
                        device_scheduled: false
                    });
                    existingKeys.add(key);
                }
            }

            if (sessionsToCreate.length > 0) {
                const { error: insertError } = await supabase
                    .from('blocking_sessions')
                    .upsert(sessionsToCreate, { onConflict: 'id', ignoreDuplicates: true });
                if (insertError) throw insertError;
            }
            return false;
        } catch {
            console.warn('[focus] automation expansion failed');
            return true;
        }
    })() : false;

    // Fetch active sessions (started but not ended)
    const now = new Date().toISOString();
    const { data: activeSessions, error: activeSessionsError } = await supabase
        .from('blocking_sessions')
        .select('id, title, start_time, end_time, is_active, device_scheduled')
        .eq('user_id', session.user.id)
        .eq('is_active', true)
        .lte('start_time', now)
        .gte('end_time', now)
        .order('start_time', { ascending: false })
        .limit(MAX_FOCUS_PAGE_SESSIONS);

    // Fetch scheduled sessions (upcoming)
    const { data: scheduledSessions, error: scheduledSessionsError } = await supabase
        .from('blocking_sessions')
        .select('id, title, start_time, end_time, is_active, device_scheduled')
        .eq('user_id', session.user.id)
        .eq('is_active', true)
        .gt('start_time', now)
        .order('start_time', { ascending: true })
        .limit(MAX_FOCUS_PAGE_SESSIONS);

    // Fetch automations
    const { data: automations, error: automationsError } = await supabase
        .from('focus_automations')
        .select('id, title, time, duration_minutes, days_of_week, enabled')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false })
        .limit(MAX_FOCUS_PAGE_AUTOMATIONS);

    // Fetch accepted friends (for invite dropdown)
    const { data: friendships, error: friendshipsError } = await supabase
        .from('friendships')
        .select('id, requester_id, addressee_id')
        .or(`requester_id.eq.${session.user.id},addressee_id.eq.${session.user.id}`)
        .eq('status', 'accepted')
        .limit(MAX_FOCUS_PAGE_FRIENDSHIPS);

    const friendIds = friendships?.map(f =>
        f.requester_id === session.user.id ? f.addressee_id : f.requester_id
    ) || [];

    let friends: any[] = [];
    let friendProfilesError: unknown = null;
    if (friendIds.length > 0) {
        const { data: friendProfiles, error } = await supabase
            .from('profiles')
            .select('id, username, full_name')
            .in('id', friendIds.slice(0, MAX_FOCUS_PAGE_FRIENDSHIPS));
        friendProfilesError = error;

        friends = friendProfiles?.map(p => ({
            id: p.id,
            displayName: cleanDisplayName(p.full_name)
                || cleanDisplayName(p.username)
                || 'Resin user'
        })) || [];
    }

    // Fetch shared focus sessions
    const { data: sharedSessions, error: sharedSessionsError } = await supabase
        .from('shared_focus_sessions')
        .select('id, title, start_time, end_time, status, collaborator_id')
        .or(`initiator_id.eq.${session.user.id},collaborator_id.eq.${session.user.id}`)
        .neq('status', 'declined')
        .order('created_at', { ascending: false })
        .limit(MAX_FOCUS_PAGE_SESSIONS);

    // Count active, recently-seen devices for protection confidence.
    const nowMs = Date.now();
    const activeDeviceCutoff = new Date(nowMs - ACTIVE_DEVICE_WINDOW_MS).toISOString();
    const latestActiveSessionStartMs = (activeSessions || [])
        .map((activeSession) => new Date(activeSession.start_time).getTime())
        .filter(Number.isFinite)
        .reduce((latest, startMs) => Math.max(latest, startMs), 0);
    const protectionConfirmationCutoff = new Date(Math.max(
        nowMs - ACTIVE_DEVICE_WINDOW_MS,
        latestActiveSessionStartMs
    )).toISOString();
    const { count: deviceCount, error: deviceCountError } = await supabase
        .from('device_tokens')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', session.user.id)
        .eq('is_active', true)
        .gte('last_used_at', activeDeviceCutoff);
    const { count: iosDeviceCount, error: iosDeviceCountError } = await supabase
        .from('device_tokens')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', session.user.id)
        .eq('device_type', 'ios')
        .eq('is_active', true)
        .gte('last_used_at', protectionConfirmationCutoff);
    const { count: extensionDeviceCount, error: extensionDeviceCountError } = await supabase
        .from('device_tokens')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', session.user.id)
        .eq('device_type', 'extension')
        .eq('is_active', true)
        .gte('last_used_at', protectionConfirmationCutoff);

    if (deviceCountError || iosDeviceCountError || extensionDeviceCountError) {
        console.warn('[focus] Device count unavailable');
    }

    // Fetch user's focus groups
    const { data: userGroups, error: userGroupsError } = await supabase
        .from('focus_group_members')
        .select(`
            group_id,
            role,
            joined_at,
            focus_groups (
                id,
                name,
                description,
                created_by,
                created_at
            )
        `)
        .eq('user_id', session.user.id)
        .order('joined_at', { ascending: false })
        .limit(MAX_FOCUS_PAGE_GROUPS);

    const groups = (userGroups || []).map((ug: any) => ({
        ...ug.focus_groups,
        userRole: ug.role,
        joinedAt: ug.joined_at
    }));

    return {
        activeSessions: activeSessions || [],
        scheduledSessions: scheduledSessions || [],
        automations: automations || [],
        friends: friends || [],
        sharedSessions: sharedSessions || [],
        deviceCount: deviceCount || 0,
        iosDeviceCount: iosDeviceCount || 0,
        extensionDeviceCount: extensionDeviceCount || 0,
        deviceStatusUnavailable: Boolean(deviceCountError || iosDeviceCountError || extensionDeviceCountError),
        focusDataLoadFailed: Boolean(
            automationExpansionFailed || activeSessionsError || scheduledSessionsError || automationsError ||
            friendshipsError || friendProfilesError || sharedSessionsError || userGroupsError
        ),
        groups: groups || []
    };
};

export const actions: Actions = {
    scheduleSession: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return { success: false, error: 'Unauthorized' };
        if (!(await userHasProAccess(user.id))) {
            return { success: false, error: 'Resin Pro is required to schedule web focus protection.' };
        }

        const supabase = await getAuthenticatedSupabase();

        const data = await request.formData();
        const title = sanitizeFocusTitle(data.get('title')?.toString());
        const startIso = data.get('start_iso')?.toString() || '';
        const duration = parseFocusDuration(data.get('duration'), 30);

        if (!title || !startIso) {
            return { success: false, error: 'Missing required fields' };
        }

        const focusWindow = parseFocusWindow(startIso, duration);
        if ('error' in focusWindow) {
            return { success: false, error: focusWindow.error };
        }
        const { startTime, endTime } = focusWindow;
        const sessionId = crypto.randomUUID();

        try {
            const { data: tokens, error: tokensError } = await supabase
                .from('device_tokens')
                .select('token')
                .eq('user_id', user.id)
                .eq('device_type', 'ios')
                .eq('is_active', true)
                .limit(MAX_FOCUS_PAGE_PUSH_TOKENS + 1);

            if (tokensError) throw tokensError;
            if ((tokens?.length ?? 0) > MAX_FOCUS_PAGE_PUSH_TOKENS) {
                return { success: false, error: 'Too many registered devices to schedule protection safely.' };
            }

            const { data: insertedSession, error } = await supabase
                .from('blocking_sessions')
                .insert({
                    id: sessionId,
                    user_id: user.id,
                    title: title,
                    start_time: startTime.toISOString(),
                    end_time: endTime.toISOString(),
                    is_active: true,
                    device_scheduled: false
                })
                .select('id, title, start_time, end_time, is_active, device_scheduled')
                .single();

            if (error) throw error;

            // Send silent push notification to iOS devices
            if (tokens && tokens.length > 0) {
                await sendIOSPushesWithCleanup(supabase, user.id, tokens, {
                        title: 'Focus session',
                        body: 'Your protection window is ready.',
                        pushType: 'background',
                        data: {
                            type: 'focus_session_start',
                            sessionId: sessionId,
                            startTime: startTime.toISOString(),
                            endTime: endTime.toISOString()
                        }
                    });
            }

            return { success: true, session: insertedSession };
        } catch {
            return focusActionFailure('schedule session', 'Could not schedule protection right now.');
        }
    },

    cancelSession: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });

        const supabase = await getAuthenticatedSupabase();

        const data = await request.formData();
        const sessionId = data.get('sessionId')?.toString();

        if (!sessionId) return fail(400, { error: 'Missing session ID' });
        if (!SESSION_ID_RE.test(sessionId)) return fail(400, { error: 'Invalid session ID' });

        try {
            const { data: ownedSession, error: lookupError } = await supabase
                .from('blocking_sessions')
                .select('id')
                .eq('id', sessionId)
                .eq('user_id', user.id)
                .maybeSingle();

            if (lookupError) throw lookupError;
            if (!ownedSession) return fail(404, { error: 'Session not found or insufficient permissions' });

            const { data: tokens, error: tokensError } = await supabase
                .from('device_tokens')
                .select('token')
                .eq('user_id', user.id)
                .eq('device_type', 'ios')
                .eq('is_active', true)
                .limit(MAX_FOCUS_PAGE_PUSH_TOKENS + 1);

            if (tokensError) throw tokensError;
            if ((tokens?.length ?? 0) > MAX_FOCUS_PAGE_PUSH_TOKENS) {
                return fail(413, { error: 'Too many registered devices to cancel protection safely.' });
            }

            const { error: activeBlockError } = await supabase
                .from('active_blocks')
                .delete()
                .eq('session_id', sessionId)
                .eq('user_id', user.id);
            if (activeBlockError) throw activeBlockError;

            const { count, error } = await supabase
                .from('blocking_sessions')
                .delete({ count: 'exact' })
                .eq('id', sessionId)
                .eq('user_id', user.id);

            if (error) throw error;
            if (!count || count === 0) return fail(404, { error: 'Session not found or insufficient permissions' });

            // Notify device to sync
            if (tokens && tokens.length > 0) {
                await sendIOSPushesWithCleanup(supabase, user.id, tokens, {
                        title: 'Focus Session Cancelled',
                        body: 'A scheduled focus session was removed.',
                        data: { type: 'sync_blocking', sessionId }
                    });
            }

            return { success: true };
        } catch {
            console.error('[focus] cancel session failed');
            return fail(500, { error: 'Could not remove that focus session right now.' });
        }
    },

    createAutomation: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return { success: false, error: 'Unauthorized' };
        if (!(await userHasProAccess(user.id))) {
            return { success: false, error: 'Resin Pro is required to create web focus routines.' };
        }

        const supabase = await getAuthenticatedSupabase();

        const data = await request.formData();
        const title = sanitizeFocusTitle(data.get('title')?.toString());
        const time = data.get('time')?.toString() || '';
        const duration = parseFocusDuration(data.get('duration'), 25);
        const daysOfWeek = normalizeFocusDays(data.get('daysOfWeek'));
        const timeZone = parseFocusTimeZone(data.get('timezone'));

        if (!title || !TIME_RE.test(time) || !daysOfWeek || !timeZone || !Number.isInteger(duration) || duration < MIN_FOCUS_MINUTES || duration > MAX_FOCUS_MINUTES) {
            return { success: false, error: 'Routine details are invalid' };
        }

        try {
            const { data: updatedProfile, error: profileError } = await supabase
                .from('profiles')
                .update({ timezone: timeZone, updated_at: new Date().toISOString() })
                .eq('id', user.id)
                .select('id')
                .maybeSingle();
            if (profileError || !updatedProfile) throw profileError ?? new Error('Profile not found');

            const { data: automation, error } = await supabase
                .from('focus_automations')
                .insert({
                    user_id: user.id,
                    title: title,
                    time: time,
                    duration_minutes: duration,
                    days_of_week: daysOfWeek,
                    enabled: true
                })
                .select('id, title, time, duration_minutes, days_of_week, enabled')
                .single();

            if (error) throw error;

            return { success: true, automation };
        } catch {
            return focusActionFailure('create automation', 'Could not create that routine right now.');
        }
    },

    deleteAutomation: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return { success: false, error: 'Unauthorized' };

        const supabase = await getAuthenticatedSupabase();

        const data = await request.formData();
        const automationId = data.get('automationId')?.toString();

        if (!automationId || !SESSION_ID_RE.test(automationId)) return { success: false, error: 'Invalid automation ID' };

        try {
            const { data: automation, error: lookupError } = await supabase
                .from('focus_automations')
                .select('id')
                .eq('id', automationId)
                .eq('user_id', user.id)
                .maybeSingle();
            if (lookupError) throw lookupError;
            if (!automation) return { success: false, error: 'Automation not found or insufficient permissions' };

            const now = new Date();
            const horizon = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
            const { data: scheduledSessions, error: sessionsError } = await supabase
                .from('blocking_sessions')
                .select('id, start_time, automation_id')
                .eq('user_id', user.id)
                .gte('start_time', now.toISOString())
                .lte('start_time', horizon.toISOString())
                .limit(MAX_EXISTING_EXPANSION_SESSIONS + 1);
            if (sessionsError) throw sessionsError;
            if ((scheduledSessions?.length ?? 0) > MAX_EXISTING_EXPANSION_SESSIONS) {
                return { success: false, error: 'Too many scheduled sessions to remove this routine safely.' };
            }

            const generatedSessionIds = (scheduledSessions ?? [])
                .filter((scheduledSession) => {
                    const start = new Date(scheduledSession.start_time);
                    return scheduledSession.automation_id === automationId || (
                        Number.isFinite(start.getTime()) &&
                        scheduledSession.id === recurringFocusSessionId(automationId, start)
                    );
                })
                .map((scheduledSession) => scheduledSession.id);

            const { data: tokens, error: tokensError } = await supabase
                .from('device_tokens')
                .select('token')
                .eq('user_id', user.id)
                .eq('device_type', 'ios')
                .eq('is_active', true)
                .limit(MAX_FOCUS_PAGE_PUSH_TOKENS + 1);
            if (tokensError) throw tokensError;
            if ((tokens?.length ?? 0) > MAX_FOCUS_PAGE_PUSH_TOKENS) {
                return { success: false, error: 'Too many registered devices to remove this routine safely.' };
            }

            if (generatedSessionIds.length > 0) {
                const { error: activeBlockError } = await supabase
                    .from('active_blocks')
                    .delete()
                    .eq('user_id', user.id)
                    .in('session_id', generatedSessionIds);
                if (activeBlockError) throw activeBlockError;

                const { error: sessionsDeleteError } = await supabase
                    .from('blocking_sessions')
                    .delete()
                    .eq('user_id', user.id)
                    .in('id', generatedSessionIds);
                if (sessionsDeleteError) throw sessionsDeleteError;
            }

            const { count, error } = await supabase
                .from('focus_automations')
                .delete({ count: 'exact' })
                .eq('id', automationId)
                .eq('user_id', user.id);

            if (error) throw error;
            if (!count || count === 0) return { success: false, error: 'Automation not found or insufficient permissions' };

            if (tokens && tokens.length > 0 && generatedSessionIds.length > 0) {
                await sendIOSPushesWithCleanup(supabase, user.id, tokens, {
                    title: 'Focus Routine Removed',
                    body: 'Upcoming protection windows for this routine were removed.',
                    data: { type: 'sync_blocking' }
                });
            }

            return { success: true };
        } catch {
            return focusActionFailure('delete automation', 'Could not remove that routine right now.');
        }
    },

    updateSession: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return { success: false, error: 'Unauthorized' };
        if (!(await userHasProAccess(user.id))) {
            return { success: false, error: 'Resin Pro is required to update web focus protection.' };
        }

        const supabase = await getAuthenticatedSupabase();

        const data = await request.formData();
        const sessionId = data.get('sessionId')?.toString();
        const title = sanitizeFocusTitle(data.get('title')?.toString());
        const startIso = data.get('start_iso')?.toString() || '';
        const duration = parseFocusDuration(data.get('duration'), 30);

        if (!sessionId || !title || !startIso) {
            return { success: false, error: 'Missing required fields' };
        }
        if (!SESSION_ID_RE.test(sessionId)) {
            return { success: false, error: 'Invalid session ID' };
        }

        const focusWindow = parseFocusWindow(startIso, duration);
        if ('error' in focusWindow) {
            return { success: false, error: focusWindow.error };
        }
        const { startTime, endTime } = focusWindow;

        try {
            const { data: previousSession, error: lookupError } = await supabase
                .from('blocking_sessions')
                .select('title, start_time, end_time, device_scheduled')
                .eq('id', sessionId)
                .eq('user_id', user.id)
                .single();

            if (lookupError || !previousSession) throw lookupError || new Error('Session not found');

            const { data: tokens, error: tokensError } = await supabase
                .from('device_tokens')
                .select('token')
                .eq('user_id', user.id)
                .eq('device_type', 'ios')
                .eq('is_active', true)
                .limit(MAX_FOCUS_PAGE_PUSH_TOKENS + 1);

            if (tokensError) throw tokensError;
            if ((tokens?.length ?? 0) > MAX_FOCUS_PAGE_PUSH_TOKENS) {
                return { success: false, error: 'Too many registered devices to update protection safely.' };
            }

            const { data: updatedSession, error } = await supabase
                .from('blocking_sessions')
                .update({
                    title: title,
                    start_time: startTime.toISOString(),
                    end_time: endTime.toISOString(),
                    device_scheduled: false
                })
                .eq('id', sessionId)
                .eq('user_id', user.id)
                .select('id, title, start_time, end_time, is_active, device_scheduled')
                .single();

            if (error) throw error;

            const { error: activeBlockError } = await supabase
                .from('active_blocks')
                .update({
                    server_start_time: startTime.toISOString(),
                    server_end_time: endTime.toISOString()
                })
                .eq('session_id', sessionId)
                .eq('user_id', user.id)
                .is('cancelled_by_user_at', null);

            if (activeBlockError) {
                await supabase
                    .from('blocking_sessions')
                    .update({
                        title: previousSession.title,
                        start_time: previousSession.start_time,
                        end_time: previousSession.end_time,
                        device_scheduled: previousSession.device_scheduled
                    })
                    .eq('id', sessionId)
                    .eq('user_id', user.id);
                throw activeBlockError;
            }

            // Send push notification to device
            if (tokens && tokens.length > 0) {
                await sendIOSPushesWithCleanup(supabase, user.id, tokens, {
                        title: 'Focus Session Updated',
                        body: `Focus protection updated for ${startTime.toLocaleTimeString()}`,
                        data: { type: 'sync_blocking', sessionId }
                    });
            }

            return { success: true, session: updatedSession };
        } catch {
            return focusActionFailure('update session', 'Could not update protection right now.');
        }
    },

    makeRecurring: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return { success: false, error: 'Unauthorized' };
        if (!(await userHasProAccess(user.id))) {
            return { success: false, error: 'Resin Pro is required to create web focus routines.' };
        }

        const supabase = await getAuthenticatedSupabase();

        const data = await request.formData();
        const sessionId = data.get('sessionId')?.toString();
        const daysOfWeek = normalizeFocusDays(data.get('daysOfWeek'));
        const timeZone = parseFocusTimeZone(data.get('timezone'));

        if (!sessionId || !SESSION_ID_RE.test(sessionId) || !daysOfWeek || !timeZone) {
            return { success: false, error: 'Recurring session details are invalid' };
        }

        try {
            // Fetch the session to get its details
            const { data: blockingSession, error: fetchError } = await supabase
                .from('blocking_sessions')
                .select('title, start_time, end_time')
                .eq('id', sessionId)
                .eq('user_id', user.id)
                .single();

            if (fetchError || !blockingSession) throw fetchError || new Error('Session not found');
            const safeTitle = sanitizeFocusTitle(blockingSession.title) || 'Focus session';

            // Extract time from start_time
            const startDate = new Date(blockingSession.start_time);
            const timeStr = timeStringInTimeZone(startDate, timeZone);

            // Calculate duration in minutes
            const durationMinutes = Math.round(
                (new Date(blockingSession.end_time).getTime() - new Date(blockingSession.start_time).getTime()) / 60000
            );
            if (!Number.isInteger(durationMinutes) || durationMinutes < MIN_FOCUS_MINUTES || durationMinutes > MAX_FOCUS_MINUTES) {
                return { success: false, error: 'Invalid session duration' };
            }

            const { data: tokens, error: tokensError } = await supabase
                .from('device_tokens')
                .select('token')
                .eq('user_id', user.id)
                .eq('device_type', 'ios')
                .eq('is_active', true)
                .limit(MAX_FOCUS_PAGE_PUSH_TOKENS + 1);

            if (tokensError) throw tokensError;
            if ((tokens?.length ?? 0) > MAX_FOCUS_PAGE_PUSH_TOKENS) {
                return { success: false, error: 'Too many registered devices to create this routine safely.' };
            }

            const { data: updatedProfile, error: profileError } = await supabase
                .from('profiles')
                .update({ timezone: timeZone, updated_at: new Date().toISOString() })
                .eq('id', user.id)
                .select('id')
                .maybeSingle();
            if (profileError || !updatedProfile) throw profileError ?? new Error('Profile not found');

            // Create automation
            const { data: automation, error } = await supabase
                .from('focus_automations')
                .insert({
                    user_id: user.id,
                    title: safeTitle,
                    time: timeStr,
                    duration_minutes: durationMinutes,
                    days_of_week: daysOfWeek,
                    enabled: true
                })
                .select('id, title, time, duration_minutes, days_of_week, enabled')
                .single();

            if (error) throw error;

            // Expand automation into blocking_sessions for next 7 days
            const now = new Date();
            const sessionsToCreate: any[] = [];
            const starts = recurringFocusStarts(now, daysOfWeek, timeStr, timeZone, MAX_FOCUS_PAGE_EXPANSIONS);
            for (const startTime of starts) {
                        const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);
                        sessionsToCreate.push({
                            id: recurringFocusSessionId(automation.id, startTime),
                            automation_id: automation.id,
                            user_id: user.id,
                            title: safeTitle,
                            start_time: startTime.toISOString(),
                            end_time: endTime.toISOString(),
                            is_active: true,
                            device_scheduled: false
                        });
            }

            if (sessionsToCreate.length > 0) {
                const { error: expansionError } = await supabase
                    .from('blocking_sessions')
                    .upsert(sessionsToCreate, { onConflict: 'id', ignoreDuplicates: true });
                if (expansionError) {
                    await supabase
                        .from('focus_automations')
                        .delete()
                        .eq('id', automation.id)
                        .eq('user_id', user.id);
                    throw expansionError;
                }
            }

            // Send push notification to device
            if (tokens && tokens.length > 0) {
                await sendIOSPushesWithCleanup(supabase, user.id, tokens, {
                        title: 'Focus Routine Created',
                        body: `Focus protection will repeat on ${daysOfWeek.split(',').map(d => d.trim().slice(0, 3)).join(', ')}`,
                        data: { type: 'sync_blocking' }
                    });
            }

            return { success: true, automation };
        } catch {
            return focusActionFailure('create recurring session', 'Could not make that session recurring right now.');
        }
    },

    inviteFriendToFocus: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return { success: false, error: 'Unauthorized' };
        if (!(await userHasProAccess(user.id))) {
            return { success: false, error: 'Resin Pro is required to schedule shared focus from the web.' };
        }

        const supabase = await getAuthenticatedSupabase();

        const data = await request.formData();
        const collaboratorId = data.get('collaboratorId')?.toString();
        const title = sanitizeFocusTitle(data.get('title')?.toString());
        const startIso = data.get('start_iso')?.toString() || '';
        const duration = parseFocusDuration(data.get('duration'), 30);

        if (!collaboratorId || !SESSION_ID_RE.test(collaboratorId) || collaboratorId === user.id) {
            return { success: false, error: 'Invalid collaborator' };
        }
        if (!title || !startIso) {
            return { success: false, error: 'Missing required fields' };
        }

        try {
            // Verify friendship exists
            const { data: friendship, error: friendError } = await supabase
                .from('friendships')
                .select('id')
                .or(`and(requester_id.eq.${user.id},addressee_id.eq.${collaboratorId}),and(requester_id.eq.${collaboratorId},addressee_id.eq.${user.id})`)
                .eq('status', 'accepted')
                .single();

            if (friendError || !friendship) {
                return { success: false, error: 'Friendship not found or not accepted' };
            }

            // Create shared focus session
            const focusWindow = parseFocusWindow(startIso, duration);
            if ('error' in focusWindow) {
                return { success: false, error: focusWindow.error };
            }
            const { startTime, endTime } = focusWindow;

            const { data: tokens, error: tokensError } = await adminClient
                .from('device_tokens')
                .select('token')
                .eq('user_id', collaboratorId)
                .eq('device_type', 'ios')
                .eq('is_active', true)
                .limit(MAX_FOCUS_PAGE_PUSH_TOKENS + 1);

            if (tokensError) throw tokensError;
            if ((tokens?.length ?? 0) > MAX_FOCUS_PAGE_PUSH_TOKENS) {
                return { success: false, error: 'Your friend has too many registered devices to send this invite safely.' };
            }

            const { data: sharedSession, error } = await adminClient
                .from('shared_focus_sessions')
                .insert({
                    initiator_id: user.id,
                    collaborator_id: collaboratorId,
                    title: title,
                    start_time: startTime.toISOString(),
                    end_time: endTime.toISOString(),
                    status: 'pending'
                })
                .select('id, title, start_time, end_time, status, collaborator_id')
                .single();

            if (error) throw error;

            // Send push notification to collaborator
            if (tokens && tokens.length > 0) {
                await sendIOSPushesWithCleanup(supabase, collaboratorId, tokens, {
                        title: 'Focus Session Invite',
                        body: `A friend invited you to focus at ${startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
                        data: { type: 'focus_invite' }
                    });
            }

            return { success: true, session: sharedSession };
        } catch {
            return focusActionFailure('invite friend to focus', 'Could not send that focus invite right now.');
        }
    },

    acceptSharedFocus: async ({ request, locals: { getUser } }) => {
        const user = await getUser();
        if (!user) return { success: false, error: 'Unauthorized' };
        if (!(await userHasProAccess(user.id))) {
            return { success: false, error: 'Resin Pro is required to accept shared focus from the web.' };
        }

        const data = await request.formData();
        const sharedSessionId = data.get('sharedSessionId')?.toString();

        if (!sharedSessionId || !SESSION_ID_RE.test(sharedSessionId)) {
            return { success: false, error: 'Invalid session ID' };
        }

        try {
            // Fetch shared session
            const { data: sharedSession, error: fetchError } = await adminClient
                .from('shared_focus_sessions')
                .select('id, initiator_id, collaborator_id, title, start_time, end_time, status')
                .eq('id', sharedSessionId)
                .eq('collaborator_id', user.id)
                .single();

            if (fetchError || !sharedSession) throw fetchError || new Error('Session not found');
            const safeTitle = sanitizeFocusTitle(sharedSession.title) || 'Focus session';

            if (sharedSession.status !== 'pending') {
                return { success: false, error: 'This focus invite is no longer pending.' };
            }
            if (!(await userHasProAccess(sharedSession.initiator_id))) {
                return { success: false, error: 'This focus invite is no longer available.' };
            }
            const nowIso = new Date().toISOString();
            const startTime = new Date(sharedSession.start_time);
            const endTime = new Date(sharedSession.end_time);
            const focusWindowError = validateFocusWindow(startTime, endTime);
            if (focusWindowError) {
                return { success: false, error: focusWindowError };
            }

            const participantIds = [sharedSession.initiator_id, sharedSession.collaborator_id];
            const { data: protectionTokens, error: protectionTokensError } = await adminClient
                .from('device_tokens')
                .select('token, user_id')
                .in('user_id', participantIds)
                .eq('device_type', 'ios')
                .eq('is_active', true)
                .limit(MAX_FOCUS_PAGE_PUSH_TOKENS * participantIds.length + 1);

            if (protectionTokensError) throw protectionTokensError;
            const tokensByUser = new Map(participantIds.map((participantId) => [
                participantId,
                (protectionTokens ?? []).filter((token) => token.user_id === participantId)
            ]));
            if (Array.from(tokensByUser.values()).some((tokens) => tokens.length > MAX_FOCUS_PAGE_PUSH_TOKENS)) {
                return { success: false, error: 'Too many registered devices to accept this focus safely.' };
            }

            // Create blocking sessions for both users
            const { data: initiatorSession, error: initiatorError } = await adminClient
                .from('blocking_sessions')
                .insert({
                    user_id: sharedSession.initiator_id,
                    title: safeTitle,
                    start_time: sharedSession.start_time,
                    end_time: sharedSession.end_time,
                    is_active: true,
                    device_scheduled: false
                })
                .select('id, start_time, end_time')
                .single();

            if (initiatorError) throw initiatorError;

            const { data: collaboratorSession, error: collaboratorError } = await adminClient
                .from('blocking_sessions')
                .insert({
                    user_id: sharedSession.collaborator_id,
                    title: safeTitle,
                    start_time: sharedSession.start_time,
                    end_time: sharedSession.end_time,
                    is_active: true,
                    device_scheduled: false
                })
                .select('id, start_time, end_time')
                .single();

            if (collaboratorError) {
                await adminClient
                    .from('blocking_sessions')
                    .delete()
                    .eq('id', initiatorSession.id)
                    .eq('user_id', sharedSession.initiator_id);
                throw collaboratorError;
            }

            // Update shared session with session IDs and status
            const { data: claimedSession, error: updateError } = await adminClient
                .from('shared_focus_sessions')
                .update({
                    status: 'scheduled',
                    initiator_blocking_session_id: initiatorSession.id,
                    collaborator_blocking_session_id: collaboratorSession.id
                })
                .eq('id', sharedSessionId)
                .eq('collaborator_id', user.id)
                .eq('status', 'pending')
                .gt('end_time', nowIso)
                .select('id')
                .maybeSingle();

            if (updateError || !claimedSession) {
                await Promise.all([
                    adminClient
                        .from('blocking_sessions')
                        .delete()
                        .eq('id', initiatorSession.id)
                        .eq('user_id', sharedSession.initiator_id),
                    adminClient
                        .from('blocking_sessions')
                        .delete()
                        .eq('id', collaboratorSession.id)
                        .eq('user_id', sharedSession.collaborator_id)
                ]);

                if (updateError) throw updateError;
                return { success: false, error: 'This focus invite is no longer pending or has expired.' };
            }

            // Send push notification to initiator
            const initiatorTokens = tokensByUser.get(sharedSession.initiator_id) ?? [];
            const collaboratorTokens = tokensByUser.get(sharedSession.collaborator_id) ?? [];

            if (initiatorTokens && initiatorTokens.length > 0) {
                await sendIOSPushesWithCleanup(adminClient, sharedSession.initiator_id, initiatorTokens, {
                        title: 'Focus Session Accepted',
                        body: `Your friend accepted the focus session at ${new Date(sharedSession.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
                        data: { type: 'focus_accepted' }
                    });
            }

            await Promise.all([
                sendIOSPushesWithCleanup(adminClient, sharedSession.initiator_id, initiatorTokens, {
                    title: 'Focus protection',
                    body: 'Your protection state changed.',
                    pushType: 'background',
                    data: {
                        type: 'focus_session_start',
                        sessionId: initiatorSession.id,
                        startTime: initiatorSession.start_time,
                        endTime: initiatorSession.end_time
                    }
                }),
                sendIOSPushesWithCleanup(adminClient, sharedSession.collaborator_id, collaboratorTokens, {
                    title: 'Focus protection',
                    body: 'Your protection state changed.',
                    pushType: 'background',
                    data: {
                        type: 'focus_session_start',
                        sessionId: collaboratorSession.id,
                        startTime: collaboratorSession.start_time,
                        endTime: collaboratorSession.end_time
                    }
                })
            ]);

            return { success: true };
        } catch {
            return focusActionFailure('accept shared focus', 'Could not accept that shared focus right now.');
        }
    },

    declineSharedFocus: async ({ request, locals: { getUser } }) => {
        const user = await getUser();
        if (!user) return { success: false, error: 'Unauthorized' };

        const data = await request.formData();
        const sharedSessionId = data.get('sharedSessionId')?.toString();

        if (!sharedSessionId || !SESSION_ID_RE.test(sharedSessionId)) {
            return { success: false, error: 'Invalid session ID' };
        }

        try {
            const { data: sharedSession } = await adminClient
                .from('shared_focus_sessions')
                .select('collaborator_id')
                .eq('id', sharedSessionId)
                .single();

            if (sharedSession?.collaborator_id !== user.id) {
                return { success: false, error: 'Unauthorized' };
            }

            const { data: declinedSession, error } = await adminClient
                .from('shared_focus_sessions')
                .update({ status: 'declined' })
                .eq('id', sharedSessionId)
                .eq('collaborator_id', user.id)
                .eq('status', 'pending')
                .select('id')
                .maybeSingle();

            if (error) throw error;
            if (!declinedSession) {
                return { success: false, error: 'This shared focus invite is no longer pending.' };
            }

            return { success: true };
        } catch {
            return focusActionFailure('decline shared focus', 'Could not decline that invite right now.');
        }
    },

    completeSharedFocus: async ({ request, locals: { getUser } }) => {
        const user = await getUser();
        if (!user) return { success: false, error: 'Unauthorized' };

        const data = await request.formData();
        const sharedSessionId = data.get('sharedSessionId')?.toString();

        if (!sharedSessionId || !SESSION_ID_RE.test(sharedSessionId)) {
            return { success: false, error: 'Invalid session ID' };
        }

        try {
            // Fetch current shared session
            const { data: sharedSession } = await adminClient
                .from('shared_focus_sessions')
                .select('id, initiator_id, collaborator_id, status, end_time, initiator_completed, collaborator_completed')
                .eq('id', sharedSessionId)
                .or(`initiator_id.eq.${user.id},collaborator_id.eq.${user.id}`)
                .single();

            if (!sharedSession) throw new Error('Session not found');

            const isInitiator = user.id === sharedSession.initiator_id;
            if (!isInitiator && user.id !== sharedSession.collaborator_id) {
                return { success: false, error: 'Unauthorized' };
            }

            // Update completion status
            const updateData = isInitiator
                ? { initiator_completed: true }
                : { collaborator_completed: true };

            if (sharedSession.status !== 'scheduled') {
                return { success: false, error: 'This shared focus is not active anymore.' };
            }

            const endTime = new Date(sharedSession.end_time);
            if (!Number.isFinite(endTime.getTime())) {
                throw new Error('Shared focus has an invalid end time');
            }
            if (endTime.getTime() > Date.now()) {
                return { success: false, error: 'This shared focus can only be completed after it ends.' };
            }

            const { data: updatedSession, error: updateError } = await adminClient
                .from('shared_focus_sessions')
                .update(updateData)
                .eq('id', sharedSessionId)
                .eq('initiator_id', sharedSession.initiator_id)
                .eq('collaborator_id', sharedSession.collaborator_id)
                .eq('status', 'scheduled')
                .select('initiator_completed, collaborator_completed')
                .maybeSingle();

            if (updateError) throw updateError;
            if (!updatedSession) {
                return { success: false, error: 'This shared focus is not active anymore.' };
            }

            // Check if both completed
            const bothCompleted = (isInitiator ? true : updatedSession.initiator_completed) &&
                                 (!isInitiator ? true : updatedSession.collaborator_completed);

            if (bothCompleted) {
                // Update status and award stones to both users
                const { count: completedCount, error: statusError } = await adminClient
                    .from('shared_focus_sessions')
                    .update({ status: 'completed' }, { count: 'exact' })
                    .eq('id', sharedSessionId)
                    .eq('initiator_id', sharedSession.initiator_id)
                    .eq('collaborator_id', sharedSession.collaborator_id)
                    .eq('status', 'scheduled');

                if (statusError) throw statusError;
                if (!completedCount) return { success: true, bothCompleted: true };

                const { error: rewardError } = await adminClient.rpc('increment_profile_stones_server', {
                    p_user_ids: [sharedSession.initiator_id, sharedSession.collaborator_id],
                    p_stones_delta: 5
                });
                if (rewardError) {
                    const { error: rollbackError } = await adminClient
                        .from('shared_focus_sessions')
                        .update({ status: 'scheduled' })
                        .eq('id', sharedSessionId)
                        .eq('status', 'completed');
                    throw rollbackError || rewardError;
                }
            }

            return { success: true, bothCompleted };
        } catch {
            return focusActionFailure('complete shared focus', 'Could not complete that shared focus right now.');
        }
    },

    cancelSharedFocus: async ({ request, locals: { getUser } }) => {
        const user = await getUser();
        if (!user) return { success: false, error: 'Unauthorized' };

        const data = await request.formData();
        const sharedSessionId = data.get('sharedSessionId')?.toString();

        if (!sharedSessionId || !SESSION_ID_RE.test(sharedSessionId)) {
            return { success: false, error: 'Invalid session ID' };
        }

        try {
            // Fetch shared session
            const { data: sharedSession, error: fetchError } = await adminClient
                .from('shared_focus_sessions')
                .select('initiator_id, collaborator_id, initiator_blocking_session_id, collaborator_blocking_session_id, status')
                .eq('id', sharedSessionId)
                .or(`initiator_id.eq.${user.id},collaborator_id.eq.${user.id}`)
                .single();

            if (fetchError || !sharedSession) throw fetchError || new Error('Session not found');

            if (user.id !== sharedSession.initiator_id && user.id !== sharedSession.collaborator_id) {
                return { success: false, error: 'Unauthorized' };
            }

            const participantIds = [sharedSession.initiator_id, sharedSession.collaborator_id];
            const { data: protectionTokens, error: protectionTokensError } = await adminClient
                .from('device_tokens')
                .select('token, user_id')
                .in('user_id', participantIds)
                .eq('device_type', 'ios')
                .eq('is_active', true)
                .limit(MAX_FOCUS_PAGE_PUSH_TOKENS * participantIds.length + 1);

            if (protectionTokensError) throw protectionTokensError;
            const tokensByUser = new Map(participantIds.map((participantId) => [
                participantId,
                (protectionTokens ?? []).filter((token) => token.user_id === participantId)
            ]));
            if (Array.from(tokensByUser.values()).some((tokens) => tokens.length > MAX_FOCUS_PAGE_PUSH_TOKENS)) {
                return { success: false, error: 'Too many registered devices to cancel this focus safely.' };
            }

            // Claim cancellation before deleting either participant's blocking session.
            const { data: canceledSession, error: updateError } = await adminClient
                .from('shared_focus_sessions')
                .update({ status: 'canceled' })
                .eq('id', sharedSessionId)
                .eq('initiator_id', sharedSession.initiator_id)
                .eq('collaborator_id', sharedSession.collaborator_id)
                .in('status', ['pending', 'scheduled'])
                .select('id')
                .maybeSingle();

            if (updateError) throw updateError;
            if (!canceledSession) {
                return { success: false, error: 'This shared focus is not active anymore.' };
            }

            const initiatorBlockingSessionId = typeof sharedSession.initiator_blocking_session_id === 'string'
                ? sharedSession.initiator_blocking_session_id
                : null;
            const collaboratorBlockingSessionId = typeof sharedSession.collaborator_blocking_session_id === 'string'
                ? sharedSession.collaborator_blocking_session_id
                : null;
            const blockingSessionIds = [initiatorBlockingSessionId, collaboratorBlockingSessionId]
                .filter((sessionId): sessionId is string => Boolean(sessionId));

            if (blockingSessionIds.length > 0) {
                const { error: cleanupError } = await adminClient
                    .from('blocking_sessions')
                    .delete()
                    .in('id', blockingSessionIds);

                if (cleanupError) {
                    const { error: rollbackError } = await adminClient
                        .from('shared_focus_sessions')
                        .update({ status: sharedSession.status })
                        .eq('id', sharedSessionId)
                        .eq('status', 'canceled');
                    if (rollbackError) throw rollbackError;
                    throw cleanupError;
                }
            }

            // Notify other participant
            const otherUserId = user.id === sharedSession.initiator_id
                ? sharedSession.collaborator_id
                : sharedSession.initiator_id;
            const otherUserTokens = tokensByUser.get(otherUserId) ?? [];
            const otherBlockingSessionId = otherUserId === sharedSession.initiator_id
                ? initiatorBlockingSessionId
                : collaboratorBlockingSessionId;

            if (otherUserTokens.length > 0) {
                await sendIOSPushesWithCleanup(adminClient, otherUserId, otherUserTokens, {
                        title: 'Focus Session Canceled',
                        body: 'A shared focus session was canceled.',
                        data: {
                            type: 'focus_canceled',
                            ...(otherBlockingSessionId ? { sessionId: otherBlockingSessionId } : {})
                        }
                    });
            }

            await Promise.all([
                sendIOSPushesWithCleanup(
                    adminClient,
                    sharedSession.initiator_id,
                    tokensByUser.get(sharedSession.initiator_id) ?? [],
                    {
                        title: 'Focus protection',
                        body: 'Your protection state changed.',
                        pushType: 'background',
                        data: {
                            type: 'sync_blocking',
                            ...(initiatorBlockingSessionId ? { sessionId: initiatorBlockingSessionId } : {})
                        }
                    }
                ),
                sendIOSPushesWithCleanup(
                    adminClient,
                    sharedSession.collaborator_id,
                    tokensByUser.get(sharedSession.collaborator_id) ?? [],
                    {
                        title: 'Focus protection',
                        body: 'Your protection state changed.',
                        pushType: 'background',
                        data: {
                            type: 'sync_blocking',
                            ...(collaboratorBlockingSessionId ? { sessionId: collaboratorBlockingSessionId } : {})
                        }
                    }
                )
            ]);

            return { success: true };
        } catch {
            return focusActionFailure('cancel shared focus', 'Could not cancel that shared focus right now.');
        }
    },

    refresh: async ({ locals: { getUser } }) => {
        // This action is called by the client to refresh data
        // SvelteKit will automatically invalidate the page data
        const user = await getUser();
        if (!user) return { success: false };
        return { success: true };
    }
};
