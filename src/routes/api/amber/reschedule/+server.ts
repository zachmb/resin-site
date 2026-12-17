import { json } from '@sveltejs/kit';
import { getGoogleAccessToken, updateCalendarEvent } from '$lib/services/amber';
import type { RequestEvent } from '@sveltejs/kit';
import { readBoundedJsonBody, RequestBodyError } from '$lib/server/requestBody';
import { adminClient } from '$lib/server/auth';
import { browserCorsHeaders, browserCorsOptions } from '$lib/server/browserCors';

const MIN_TASK_WINDOW_MS = 60 * 1000;
const MAX_TASK_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_REQUEST_BODY_LENGTH = 8_000;
const MAX_JWT_LENGTH = 8192;
const JWT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RFC3339_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/i;
const TIMEZONE_RE = /^[A-Za-z0-9_+\-/.]{1,64}$/;
const NO_STORE_HEADERS = {
    'Cache-Control': 'no-store, max-age=0',
    Pragma: 'no-cache'
};

function responseHeaders(request: Request): HeadersInit {
    return browserCorsHeaders(request);
}

function validTimezone(value: unknown): string | null {
    if (typeof value !== 'string' || !TIMEZONE_RE.test(value)) return null;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date());
        return value;
    } catch {
        return null;
    }
}

function logRescheduleIssue(scope: string, error: unknown) {
    const issue = error as { code?: unknown; name?: unknown; message?: unknown; status?: unknown };
    console.error(`[api/amber/reschedule] ${scope}`, {
        code: typeof issue?.code === 'string' ? issue.code : undefined,
        name: typeof issue?.name === 'string' ? issue.name : undefined,
        status: typeof issue?.status === 'number' || typeof issue?.status === 'string' ? issue.status : undefined,
        hasMessage: typeof issue?.message === 'string' && issue.message.length > 0
    });
}

async function updateSessionBlockWindow(
    sessionId: string,
    userId: string,
    startTime: string,
    endTime: string
): Promise<void> {
    const [{ error: blockingSessionError }, { error: activeBlockError }] = await Promise.all([
        adminClient
            .from('blocking_sessions')
            .update({ start_time: startTime, end_time: endTime, updated_at: new Date().toISOString() })
            .eq('id', sessionId)
            .eq('user_id', userId)
            .eq('is_active', true),
        adminClient
            .from('active_blocks')
            .update({ server_start_time: startTime, server_end_time: endTime })
            .eq('session_id', sessionId)
            .eq('user_id', userId)
            .is('cancelled_by_user_at', null)
    ]);

    if (blockingSessionError) throw blockingSessionError;
    if (activeBlockError) throw activeBlockError;
}

export const POST = async ({ request, setHeaders }: RequestEvent) => {
    const headers = responseHeaders(request);
    setHeaders({
        'cache-control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'pragma': 'no-cache',
        'expires': '0'
    });

    const authHeader = request.headers.get('authorization') ?? '';
    const jwt = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!jwt || jwt.length > MAX_JWT_LENGTH || !JWT_RE.test(jwt)) {
        return json({ error: 'Missing or invalid Authorization header' }, { status: 401, headers });
    }

    // 1. Authenticate user
    const { data: { user }, error: userError } = await adminClient.auth.getUser(jwt);
    if (userError || !user) {
        return json({ error: 'Invalid or expired token' }, { status: 401, headers });
    }

    try {
        // 2. Parse request body
        const body = await readBoundedJsonBody<{
            task_id?: unknown;
            new_start_time?: unknown;
            new_end_time?: unknown;
            timezone?: unknown;
        }>(request, MAX_REQUEST_BODY_LENGTH);
        const { task_id, new_start_time, new_end_time, timezone: clientTimezone } = body;

        if (!task_id || !new_start_time || !new_end_time) {
            return json(
                { error: 'Missing required fields: task_id, new_start_time, new_end_time' },
                { status: 400, headers }
            );
        }
        if (typeof task_id !== 'string' || !UUID_RE.test(task_id)) {
            return json({ error: 'Invalid task' }, { status: 400, headers });
        }
        if (typeof new_start_time !== 'string' || typeof new_end_time !== 'string') {
            return json({ error: 'Invalid task time' }, { status: 400, headers });
        }
        const safeNewStartTime = new_start_time.trim();
        const safeNewEndTime = new_end_time.trim();
        if (!RFC3339_TIMESTAMP_RE.test(safeNewStartTime) || !RFC3339_TIMESTAMP_RE.test(safeNewEndTime)) {
            return json({ error: 'Task times must include an explicit timezone' }, { status: 400, headers });
        }
        const newStart = new Date(safeNewStartTime);
        const newEnd = new Date(safeNewEndTime);
        const windowMs = newEnd.getTime() - newStart.getTime();
        if (!Number.isFinite(newStart.getTime()) || !Number.isFinite(newEnd.getTime())) {
            return json({ error: 'Invalid task time' }, { status: 400, headers });
        }
        if (windowMs < MIN_TASK_WINDOW_MS || windowMs > MAX_TASK_WINDOW_MS) {
            return json({ error: 'Task window must be between 1 minute and 24 hours' }, { status: 400, headers });
        }
        const canonicalNewStartTime = newStart.toISOString();
        const canonicalNewEndTime = newEnd.toISOString();

        // 3. Fetch task then verify session ownership
        const { data: taskData, error: taskError } = await adminClient
            .from('amber_tasks')
            .select('id, title, calendar_event_id, start_time, end_time, session_id')
            .eq('id', task_id)
            .maybeSingle();

        if (taskError || !taskData || !(taskData as any).session_id) {
            return json({ error: 'Task not found' }, { status: 404, headers });
        }

        const sessionId = (taskData as any).session_id as string;
        const { data: sessionData, error: sessionError } = await adminClient
            .from('amber_sessions')
            .select('id, user_id, status')
            .eq('id', sessionId)
            .maybeSingle();

        if (sessionError || !sessionData) {
            return json({ error: 'Session not found' }, { status: 404, headers });
        }

        if (sessionData.user_id !== user.id) {
            return json({ error: 'Permission denied' }, { status: 403, headers });
        }
        if (sessionData.status !== 'scheduled') {
            return json({ error: 'Only scheduled sessions can be rescheduled' }, { status: 409, headers });
        }

        // 4. Determine timezone from profile
        const { data: profile, error: profileError } = await adminClient
            .from('profiles')
            .select('timezone')
            .eq('id', user.id)
            .maybeSingle();
        if (profileError) {
            logRescheduleIssue('profile_lookup_warning', profileError);
        }

        const timezone = validTimezone(profile?.timezone) ?? validTimezone(clientTimezone) ?? 'UTC';

        const { data: sessionTasks, error: sessionTasksError } = await adminClient
            .from('amber_tasks')
            .select('id, start_time, end_time')
            .eq('session_id', sessionId);

        if (sessionTasksError || !sessionTasks) {
            logRescheduleIssue('session_tasks_lookup_failed', sessionTasksError);
            throw sessionTasksError ?? new Error('Session tasks lookup returned no rows');
        }

        const currentWindows = sessionTasks.map((task) => ({
            id: task.id,
            start: new Date(task.start_time),
            end: new Date(task.end_time)
        }));
        if (currentWindows.some(({ start, end }) =>
            !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start
        )) {
            return json({ error: 'Session contains an invalid task window' }, { status: 409, headers });
        }

        const oldSessionStart = new Date(Math.min(...currentWindows.map(({ start }) => start.getTime()))).toISOString();
        const oldSessionEnd = new Date(Math.max(...currentWindows.map(({ end }) => end.getTime()))).toISOString();
        const projectedWindows = currentWindows.map((task) => task.id === task_id
            ? { ...task, start: newStart, end: newEnd }
            : task
        );
        const newSessionStart = new Date(Math.min(...projectedWindows.map(({ start }) => start.getTime()))).toISOString();
        const newSessionEnd = new Date(Math.max(...projectedWindows.map(({ end }) => end.getTime()))).toISOString();

        try {
            await updateSessionBlockWindow(sessionId, user.id, newSessionStart, newSessionEnd);
        } catch (blockError) {
            logRescheduleIssue('blocking_window_update_failed', blockError);
            try {
                await updateSessionBlockWindow(sessionId, user.id, oldSessionStart, oldSessionEnd);
            } catch (rollbackError) {
                logRescheduleIssue('blocking_window_rollback_failed', rollbackError);
            }
            return json({ error: 'Failed to update the session blocking window' }, { status: 500, headers });
        }

        // 5. Update task times before changing the external Calendar event
        const { data: updatedTask, error: updateError } = await adminClient
            .from('amber_tasks')
            .update({
                start_time: canonicalNewStartTime,
                end_time: canonicalNewEndTime,
                updated_at: new Date().toISOString(),
            })
            .eq('id', task_id)
            .eq('session_id', sessionId)
            .select('id, title, description, estimated_minutes, sequence_order, start_time, end_time, requires_focus, requires_camera_verification, created_at, updated_at')
            .maybeSingle();

        if (updateError || !updatedTask) {
            logRescheduleIssue('task_update_failed', updateError);
            try {
                await updateSessionBlockWindow(sessionId, user.id, oldSessionStart, oldSessionEnd);
            } catch (rollbackError) {
                logRescheduleIssue('task_update_blocking_rollback_failed', rollbackError);
            }
            throw updateError ?? new Error('Task update returned no row');
        }

        // 6. Keep Calendar in sync only after the owned task update succeeds
        let calendar_warning = false;
        if (taskData.calendar_event_id) {
            try {
                const gToken = await getGoogleAccessToken(user.id);
                const success = await updateCalendarEvent(
                    gToken,
                    taskData.calendar_event_id,
                    taskData.title,
                    canonicalNewStartTime,
                    canonicalNewEndTime,
                    timezone
                );
                if (!success) {
                    calendar_warning = true;
                }
            } catch (calErr) {
                logRescheduleIssue('calendar_update_warning', calErr);
                calendar_warning = true;
            }
        }

        return json({
            success: true,
            task: updatedTask,
            calendar_warning,
        }, { headers });
    } catch (err) {
        if (err instanceof RequestBodyError) {
            return json({
                error: err.status === 413 ? 'Request body too large' : 'Invalid JSON body'
            }, { status: err.status, headers });
        }
        logRescheduleIssue('request_failed', err);
        return json({ error: 'Failed to reschedule task' }, { status: 500, headers });
    }
};

export const OPTIONS = async ({ request }: RequestEvent) => browserCorsOptions(request);
