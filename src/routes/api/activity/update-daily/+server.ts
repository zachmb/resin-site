import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { adminClient as supabase, getAuthenticatedUserId } from '$lib/server/auth';
import { readBoundedJsonBody, RequestBodyError } from '$lib/server/requestBody';
import { browserCorsHeaders, browserCorsOptions } from '$lib/server/browserCors';

const MAX_REQUEST_BODY_LENGTH = 16_000;
const MAX_DAILY_FOCUS_MINUTES = 24 * 60;
const MAX_DAILY_COUNT = 10_000;

function safeNonNegativeInteger(value: unknown, max: number): number | undefined {
    if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
    return Math.min(Math.max(Math.trunc(value), 0), max);
}

function sanitizeActivityUpdates(updates: Record<string, unknown> | undefined) {
    const safe: Record<string, number> = {};
    const focusMinutes = safeNonNegativeInteger(updates?.focus_minutes, MAX_DAILY_FOCUS_MINUTES);
    const amberPlansCompleted = safeNonNegativeInteger(updates?.amber_plans_completed, MAX_DAILY_COUNT);
    const notesCreated = safeNonNegativeInteger(updates?.notes_created, MAX_DAILY_COUNT);
    const stonesEarned = safeNonNegativeInteger(updates?.stones_earned, MAX_DAILY_COUNT);

    if (focusMinutes !== undefined) safe.focus_minutes = focusMinutes;
    if (amberPlansCompleted !== undefined) safe.amber_plans_completed = amberPlansCompleted;
    if (notesCreated !== undefined) safe.notes_created = notesCreated;
    if (stonesEarned !== undefined) safe.stones_earned = stonesEarned;
    return safe;
}

function responseHeaders(request: Request): HeadersInit {
    return browserCorsHeaders(request);
}

function dateInTimezone(timezone: unknown): string {
    const timeZone = typeof timezone === 'string' && timezone.length <= 100 ? timezone : 'UTC';
    try {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(new Date());
    } catch {
        return new Date().toISOString().slice(0, 10);
    }
}

/**
 * Update or create daily activity record for a user
 * Merges the provided updates with existing data
 */
export const POST: RequestHandler = async (event) => {
    const headers = responseHeaders(event.request);
    try {
        const userId = await getAuthenticatedUserId(event);
        if (!userId) return json({ error: 'Unauthorized' }, { status: 401, headers });

        let body: { updates?: Record<string, unknown> };
        try {
            body = await readBoundedJsonBody<{ updates?: Record<string, unknown> }>(
                event.request,
                MAX_REQUEST_BODY_LENGTH
            );
        } catch (error) {
            const status = error instanceof RequestBodyError ? error.status : 400;
            return json({
                error: status === 413 ? 'Request body too large' : 'Invalid JSON body'
            }, { status, headers });
        }
        const updates = sanitizeActivityUpdates(body?.updates);

        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('timezone')
            .eq('id', userId)
            .maybeSingle();

        if (profileError) {
            console.error('Error fetching activity timezone');
            return json({ error: 'Failed to update activity' }, { status: 500, headers });
        }

        const today = dateInTimezone(profile?.timezone);

        const response = await supabase.rpc('merge_daily_activity_server', {
            p_user_id: userId,
            p_activity_date: today,
            p_focus_minutes: updates.focus_minutes ?? null,
            p_amber_plans_completed: updates.amber_plans_completed ?? null,
            p_notes_created: updates.notes_created ?? null,
            p_stones_earned: updates.stones_earned ?? null
        });

        if (response.error) {
            console.error('Error updating activity');
            return json(
                { error: 'Failed to update activity' },
                { status: 500, headers }
            );
        }
        if (!response.data) {
            return json(
                { error: 'Activity record changed before it could be updated' },
                { status: 409, headers }
            );
        }

        return json({
            success: true,
            activity: response.data
        }, { headers });
    } catch {
        console.error('Error in activity update');
        return json(
            { error: 'Internal server error' },
            { status: 500, headers: responseHeaders(event.request) }
        );
    }
};

export const OPTIONS: RequestHandler = async ({ request }) => browserCorsOptions(request);
