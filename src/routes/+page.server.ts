import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { syncStonesFromNotes, recordDailyActivity } from '$lib/services/gamification';
import { userHasProAccess } from '$lib/server/auth';
import { dateStringInTimezone, dayBoundsInTimezone, weekdayIndexInTimezone } from '$lib/server/timezone';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_HOME_TODAY_TASKS = 100;
const MAX_HOME_WEEK_SESSIONS = 500;
const MAX_HOME_WEEK_TASKS = 1000;
const MAX_HOME_AUTOMATIONS = 50;
const MAX_NOTE_CONTENT_CHARS = 20_000;
const MAX_AUTOMATION_TITLE_LENGTH = 120;
const MIN_AUTOMATION_DURATION_MINUTES = 1;
const MAX_AUTOMATION_DURATION_MINUTES = 480;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/g;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const AUTOMATION_DAY_LABELS = new Map([
    ['mon', 'Mon'], ['tue', 'Tue'], ['wed', 'Wed'], ['thu', 'Thu'],
    ['fri', 'Fri'], ['sat', 'Sat'], ['sun', 'Sun']
]);

const logHomeIssue = (scope: string, error: unknown) => {
    const issue = error as { code?: unknown; name?: unknown; message?: unknown };
    console.error(scope, {
        code: typeof issue?.code === 'string' ? issue.code : undefined,
        name: typeof issue?.name === 'string' ? issue.name : undefined,
        hasMessage: typeof issue?.message === 'string' && issue.message.length > 0
    });
};

const extractTitle = (content: string) => {
    if (!content || !content.trim()) return '';
    const lines = content.split('\n');
    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed && trimmed !== '#') {
            return trimmed.replace(/^#+\s*/, '').substring(0, 60);
        }
    }
    return '';
};

const parseNoteContent = (data: FormData) => {
    const content = data.get('content');
    if (typeof content !== 'string' || !content.trim()) {
        return { error: 'Note content cannot be empty' } as const;
    }
    if (content.length > MAX_NOTE_CONTENT_CHARS) {
        return { error: `Note content must be ${MAX_NOTE_CONTENT_CHARS.toLocaleString()} characters or fewer` } as const;
    }
    return { content } as const;
};

const runNoteSideEffects = async (userId: string) => {
    const results = await Promise.allSettled([
        syncStonesFromNotes(userId),
        recordDailyActivity(userId)
    ]);
    if (results.some((result) => result.status === 'rejected')) {
        console.warn('[home] Note saved but profile sync was incomplete');
    }
};

function normalizeAutomationDays(value: string): string {
    const days = value
        .split(',')
        .map((day) => AUTOMATION_DAY_LABELS.get(day.trim().slice(0, 3).toLowerCase()))
        .filter((day): day is string => Boolean(day));
    return Array.from(new Set(days)).join(',');
}

const insertNote = async (supabase: any, row: { user_id: string; title: string; content: string; created_at: string }) => {
    const now = new Date().toISOString();

    const insertResult = await supabase
        .from('amber_sessions')
        .insert({
            user_id: row.user_id,
            raw_text: row.content,
            display_title: row.title,
            status: 'draft',
            created_at: row.created_at,
            updated_at: now
        })
        .select('id');

    if (insertResult.error) {
        console.error('[home] Insert failed');
        throw insertResult.error;
    }

    // Check if the insert actually returned an ID
    if (!insertResult.data || insertResult.data.length === 0) {
        throw new Error('Insert failed to return ID (RLS may have blocked it)');
    }

    // Return the inserted row with the data we know
    return {
        data: {
            id: insertResult.data[0].id,
            user_id: row.user_id,
            raw_text: row.content,
            content: row.content,
            display_title: row.title,
            status: 'draft',
            created_at: row.created_at,
            updated_at: now
        },
        error: null
    };
};

export const load: PageServerLoad = async ({ locals: { supabase, getUser } }) => {
    const user = await getUser();

    if (!user) {
        return {
            profile: null,
            recentNotes: [],
            todayTasks: [],
            weeklyStats: null,
            automations: [],
        };
    }

    const userId = user.id;
    const now = new Date();

    const { data: profile } = await supabase
        .from('profiles')
        .select('id, total_stones, current_streak, extension_enabled, web_onboarded, timezone')
        .eq('id', userId)
        .single();

    const timeZone = typeof profile?.timezone === 'string' ? profile.timezone : 'UTC';
    const dayBounds = dayBoundsInTimezone(now, timeZone);
    const startOfDay = dayBounds.start.toISOString();
    const endOfDay = dayBounds.end.toISOString();

    // Week boundaries for heatmap
    const startOfWeek = dayBoundsInTimezone(now, timeZone, -6).start;

    // 2. Recent Notes (amber_sessions)
    const { data: recentNotes } = await supabase
        .from('amber_sessions')
        .select('id, display_title, title, raw_text, content, status, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(6);

    // 3. Today's Tasks
    const { data: todayTasks } = await supabase
        .from('amber_tasks')
        .select(`
            id,
            session_id,
            title,
            description,
            requires_focus,
            start_time,
            end_time,
            amber_sessions!inner(user_id)
        `)
        .eq('amber_sessions.user_id', userId)
        .gte('start_time', startOfDay)
        .lt('start_time', endOfDay)
        .order('start_time', { ascending: true })
        .limit(MAX_HOME_TODAY_TASKS);

    // 4. All sessions this week (for heatmap + stats)
    const { data: weekSessions } = await supabase
        .from('amber_sessions')
        .select('id, display_title, status, created_at')
        .eq('user_id', userId)
        .gte('created_at', startOfWeek.toISOString())
        .order('created_at', { ascending: true })
        .limit(MAX_HOME_WEEK_SESSIONS);

    // 5. All tasks this week (for focus minutes)
    const { data: weekTasks } = await supabase
        .from('amber_tasks')
        .select('id, title, estimated_minutes, requires_focus, start_time, end_time, amber_sessions!inner(user_id)')
        .eq('amber_sessions.user_id', userId)
        .gte('start_time', startOfWeek.toISOString())
        .order('start_time', { ascending: true })
        .limit(MAX_HOME_WEEK_TASKS);

    // 6. Recent feedback (for taste insights)
    const { data: feedback } = await supabase
        .from('amber_task_feedback')
        .select('rating, comments, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(20);

    // 7. Focus automations
    const { data: automations } = await supabase
        .from('focus_automations')
        .select('id, title, time, duration_minutes, days_of_week, enabled')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(MAX_HOME_AUTOMATIONS);

    // Build weekly stats
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const heatmap: { day: string; date: string; sessions: number; focusMinutes: number }[] = [];
    for (let i = 6; i >= 0; i--) {
        const dayStart = dayBoundsInTimezone(now, timeZone, -i).start;
        const dateStr = dateStringInTimezone(dayStart, timeZone);
        const daySessions = (weekSessions || []).filter((s: any) =>
            typeof s.created_at === 'string' && dateStringInTimezone(new Date(s.created_at), timeZone) === dateStr
        );
        const dayTasks = (weekTasks || []).filter((t: any) =>
            typeof t.start_time === 'string' && dateStringInTimezone(new Date(t.start_time), timeZone) === dateStr
        );
        const focusMins = dayTasks.reduce((sum: number, t: any) => sum + (t.estimated_minutes || 0), 0);
        heatmap.push({
            day: dayNames[weekdayIndexInTimezone(dayStart, timeZone)],
            date: dateStr,
            sessions: daySessions.length,
            focusMinutes: focusMins,
        });
    }

    const totalFocusMinutes = heatmap.reduce((s, d) => s + d.focusMinutes, 0);
    const totalSessions = (weekSessions || []).length;
    const scheduledPlans = (weekSessions || []).filter((s: any) => s.status === 'scheduled').length;

    // Extract taste signals from feedback
    const feelingCounts: Record<string, number> = {};
    const enjoyedThings: string[] = [];
    for (const fb of (feedback || [])) {
        const comments = fb.comments || '';
        const feelingMatch = comments.match(/feeling:(\S+)/);
        if (feelingMatch) {
            feelingCounts[feelingMatch[1]] = (feelingCounts[feelingMatch[1]] || 0) + 1;
        }
        const enjoyedMatch = comments.match(/enjoyed:(.+)/);
        if (enjoyedMatch) {
            enjoyedThings.push(enjoyedMatch[1].trim());
        }
    }

    const avgRating = (feedback || []).length > 0
        ? (feedback || []).reduce((s: number, f: any) => s + (f.rating || 0), 0) / (feedback || []).length
        : 0;

    const weeklyStats = {
        heatmap,
        totalFocusMinutes,
        totalSessions,
        scheduledPlans,
        avgRating: Math.round(avgRating * 10) / 10,
        topFeeling: Object.entries(feelingCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null,
        feelingCounts,
        enjoyedThings: enjoyedThings.slice(0, 5),
        feedbackCount: (feedback || []).length,
    };

    // Check if user has visited the web app before
    const isNewUser = !profile?.web_onboarded;

    // Fetch user's focus groups
    const { data: userGroups } = await supabase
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
        .eq('user_id', userId)
        .order('joined_at', { ascending: false })
        .limit(5);

    const groups = (userGroups || []).map((ug: any) => ({
        ...ug.focus_groups,
        userRole: ug.role,
        joinedAt: ug.joined_at
    }));

    // Burnout risk detection: check if last 5 feedback entries contain "Drained" or "Frustrated"
    let burnoutRisk = false;
    if (feedback && feedback.length >= 3) {
        const recentFeedback = feedback.slice(0, 5);
        const drainedOrFrustratedCount = recentFeedback.filter((f: any) => {
            const comments = f.comments || '';
            return comments.includes('feeling:Drained') || comments.includes('feeling:Frustrated');
        }).length;
        burnoutRisk = drainedOrFrustratedCount >= 3;
    }

    return {
        profile,
        recentNotes: recentNotes || [],
        todayTasks: (todayTasks || []).map(({ amber_sessions: _owner, ...task }: any) => task),
        weeklyStats,
        automations: automations || [],
        isNewUser,
        groups: groups || [],
        burnoutRisk,
    };
};

export const actions: Actions = {
    quickNote: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        const supabase = await getAuthenticatedSupabase();

        const data = await request.formData();
        const noteInput = parseNoteContent(data);
        if ('error' in noteInput) return fail(400, { error: noteInput.error });
        const { content } = noteInput;

        const title = extractTitle(content);
        const { data: note, error } = await insertNote(supabase, {
            user_id: user.id,
            title: title,
            content: content,
            created_at: new Date().toISOString()
        });

        if (error) {
            logHomeIssue('[home] quickNote create failed', error);
            return fail(500, { error: 'Failed to create note' });
        }

        await runNoteSideEffects(user.id);

        return { success: true, noteId: note.id, redirectTo: `/notes?id=${note.id}` };
    },

    quickSchedule: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        const supabase = await getAuthenticatedSupabase();

        const data = await request.formData();
        const noteInput = parseNoteContent(data);
        if ('error' in noteInput) return fail(400, { error: noteInput.error });
        const { content } = noteInput;

        const title = extractTitle(content);
        const { data: note, error } = await insertNote(supabase, {
            user_id: user.id,
            title: title,
            content: content,
            created_at: new Date().toISOString()
        });

        if (error) {
            logHomeIssue('[home] quickSchedule create failed', error);
            return fail(500, { error: 'Failed to create note' });
        }

        await runNoteSideEffects(user.id);

        return { success: true, noteId: note.id, redirectTo: `/amber` };
    },

    createAutomation: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        if (!(await userHasProAccess(user.id))) {
            return fail(402, { error: 'Resin Pro is required to create web focus routines.' });
        }
        const supabase = await getAuthenticatedSupabase();

        const data = await request.formData();
        const title = (data.get('title')?.toString() || '')
            .replace(CONTROL_CHARS_RE, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, MAX_AUTOMATION_TITLE_LENGTH);
        const time = data.get('time')?.toString().trim() || '';
        const duration = Number(data.get('duration'));
        const daysOfWeek = normalizeAutomationDays(data.get('daysOfWeek')?.toString() || '');

        if (!title || !TIME_RE.test(time) || !daysOfWeek) {
            return fail(400, { error: 'Invalid routine details' });
        }
        if (
            !Number.isInteger(duration) ||
            duration < MIN_AUTOMATION_DURATION_MINUTES ||
            duration > MAX_AUTOMATION_DURATION_MINUTES
        ) {
            return fail(400, { error: 'Invalid routine duration' });
        }

        try {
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
            console.error('Error creating automation');
            return fail(500, { error: 'Failed to create automation' });
        }
    },

    deleteAutomation: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        const supabase = await getAuthenticatedSupabase();

        const data = await request.formData();
        const automationId = data.get('automationId')?.toString();

        if (!automationId || !UUID_RE.test(automationId)) return fail(400, { error: 'Invalid automation ID' });

        try {
            const { error } = await supabase
                .from('focus_automations')
                .delete()
                .eq('id', automationId)
                .eq('user_id', user.id);

            if (error) throw error;

            return { success: true };
        } catch (err) {
            logHomeIssue('[home] delete automation failed', err);
            return fail(500, { error: 'Failed to delete automation' });
        }
    },

    markWebOnboarded: async ({ locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        const supabase = await getAuthenticatedSupabase();

        try {
            const { error } = await supabase
                .from('profiles')
                .update({ web_onboarded: true })
                .eq('id', user.id);

            if (error) throw error;
            return { success: true };
        } catch (err) {
            logHomeIssue('[home] mark web onboarded failed', err);
            return fail(500, { error: 'Failed to update onboarding state' });
        }
    }
};
