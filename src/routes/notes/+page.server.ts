import { redirect, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { deleteCalendarEvent, getGoogleAccessToken, runActivationPipeline } from '$lib/services/amber';
import { syncStonesFromNotes, recordDailyActivity } from '$lib/services/gamification';
import { userHasProAccess } from '$lib/server/auth';

const MAX_NOTES_PAGE_NOTES = 500;
const MAX_NOTE_CONTENT_CHARS = 20_000;
const MAX_NOTE_TITLE_CHARS = 120;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const parseNoteInput = (data: FormData, contentField = 'content') => {
    const content = data.get(contentField);
    const rawTitle = data.get('title');

    if (typeof content !== 'string') {
        return { error: 'Note content is required' } as const;
    }
    if (content.length > MAX_NOTE_CONTENT_CHARS) {
        return { error: `Note content must be ${MAX_NOTE_CONTENT_CHARS.toLocaleString()} characters or fewer` } as const;
    }
    if (rawTitle !== null && typeof rawTitle !== 'string') {
        return { error: 'Invalid note title' } as const;
    }
    if (rawTitle && rawTitle.length > MAX_NOTE_TITLE_CHARS) {
        return { error: `Note title must be ${MAX_NOTE_TITLE_CHARS} characters or fewer` } as const;
    }

    const providedTitle = rawTitle
        ? rawTitle.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
        : '';
    return { content, providedTitle } as const;
};

const extractTitle = (content: string) => {
    if (!content || !content.trim()) return null;
    const lines = content.split('\n');
    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed && trimmed !== '#') {
            // Strip markdown headers and limit length
            return trimmed.replace(/^#+\s*/, '').substring(0, 60);
        }
    }
    return null;
};

const normalizeNote = (note: any) => ({
    id: note.id,
    title: note.display_title ?? note.title ?? '',
    content: note.raw_text ?? note.content ?? '',
    status: note.status,
    created_at: note.created_at,
    updated_at: note.updated_at
});


const isMissingColumnError = (error: any) => {
    if (!error) return false;
    return error.code === 'PGRST204' || String(error.message || '').includes("Could not find");
};

const logDbIssue = (scope: string, error: any) => {
    console.error(scope, {
        code: error?.code,
        name: error?.name,
        hasMessage: Boolean(error?.message)
    });
};

const removePlanProtection = async (
    supabase: any,
    userId: string,
    sessionId: string
) => {
    const { error: blockingError } = await supabase
        .from('blocking_sessions')
        .delete()
        .eq('id', sessionId)
        .eq('user_id', userId);
    if (blockingError) throw blockingError;

    const { error: activeBlockError } = await supabase
        .from('active_blocks')
        .update({ cancelled_by_user_at: new Date().toISOString() })
        .eq('session_id', sessionId)
        .eq('user_id', userId)
        .is('cancelled_by_user_at', null);
    if (activeBlockError) throw activeBlockError;
};

const removePlanSideEffects = async (
    supabase: any,
    userId: string,
    sessionId: string,
    tasks: any[]
) => {
    await removePlanProtection(supabase, userId, sessionId);

    const calendarEventIds = Array.from(new Set(
        tasks
            .map((task: any) => task.calendar_event_id)
            .filter((eventId: unknown): eventId is string => typeof eventId === 'string' && eventId.length > 0)
    ));
    if (calendarEventIds.length === 0) return;

    const accessToken = await getGoogleAccessToken(userId);
    const deletionResults = await Promise.all(
        calendarEventIds.map((eventId) => deleteCalendarEvent(accessToken, eventId))
    );
    if (deletionResults.some((deleted) => !deleted)) {
        throw new Error('Calendar event deletion failed');
    }
};

const hasAcceptedFriendship = async (supabase: any, userId: string, friendId: string) => {
    const { data, error } = await supabase
        .from('friendships')
        .select('id')
        .eq('status', 'accepted')
        .or(`and(requester_id.eq.${userId},addressee_id.eq.${friendId}),and(requester_id.eq.${friendId},addressee_id.eq.${userId})`)
        .maybeSingle();

    if (error) {
        logDbIssue('[notes] Friendship lookup failed', error);
        return false;
    }
    return Boolean(data);
};

const insertNote = async (supabase: any, row: { user_id: string; title: string; content: string; created_at: string }) => {
    const now = new Date().toISOString();
    // Insert into amber_sessions with status='draft' for saved notes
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
        return { data: null, error: insertResult.error };
    }

    // Check if the insert actually returned an ID (detects RLS or DB errors)
    if (!insertResult.data || insertResult.data.length === 0) {
        return { data: null, error: new Error('Insert failed to return ID') };
    }

    // Return the inserted row with known data
    return {
        data: {
            id: insertResult.data[0].id,
            user_id: row.user_id,
            raw_text: row.content,
            display_title: row.title,
            status: 'draft',
            created_at: row.created_at,
            updated_at: now
        },
        error: null
    };
};

const updateNoteRow = async (supabase: any, row: { id: string; user_id: string; title: string; content: string }) => {
    const now = new Date().toISOString();

    // First check if note exists before updating
    const checkResult = await supabase
        .from('amber_sessions')
        .select('id, raw_text')
        .eq('id', row.id)
        .eq('user_id', row.user_id)
        .single();

    const updateResult = await supabase
        .from('amber_sessions')
        .update({
            raw_text: row.content,
            display_title: row.title,
            updated_at: now,
            source_updated_at: now
        })
        .eq('id', row.id)
        .eq('user_id', row.user_id)
        .select('id');

    if (updateResult.error) {
        logDbIssue('[updateNoteRow] Update error', updateResult.error);
        return { data: null, error: updateResult.error };
    }

    // Check if any rows were actually updated (detects RLS silent failures)
    if (!updateResult.data || updateResult.data.length === 0) {
        console.error(`[updateNoteRow] No rows updated - RLS likely blocked it`);
        return { data: null, error: new Error('RLS blocked update (no rows matched policy)') };
    }

    // Add delay to ensure database has committed
    await new Promise(resolve => setTimeout(resolve, 50));

    // Verify the update actually worked by fetching the updated row
    const verifyResult = await supabase
        .from('amber_sessions')
        .select('raw_text, display_title')
        .eq('id', row.id)
        .eq('user_id', row.user_id)
        .single();

    if (verifyResult.error || !verifyResult.data) {
        logDbIssue('[updateNoteRow] Verification fetch failed', verifyResult.error);
        return { data: null, error: new Error('Failed to verify update') };
    }

    // Verify the content actually changed
    if (verifyResult.data.raw_text !== row.content) {
        console.error('[updateNoteRow] Content mismatch after save', {
            sentLength: row.content.length,
            storedLength: verifyResult.data.raw_text?.length
        });
        return { data: null, error: new Error('Update verification failed - content not saved') };
    }

    // Return the updated row with known data
    return {
        data: {
            id: updateResult.data[0].id,
            user_id: row.user_id,
            raw_text: row.content,
            display_title: row.title,
            updated_at: now
        },
        error: null
    };
};

export const load: PageServerLoad = async ({ locals: { getUser, getAuthenticatedSupabase }, setHeaders }) => {
    const user = await getUser();
    if (!user) throw redirect(303, '/login');

    setHeaders({
        'cache-control': 'no-cache, no-store, must-revalidate',
        'pragma': 'no-cache',
        'expires': '0'
    });

    const supabase = await getAuthenticatedSupabase();
    const userId = user.id;

    // Fetch notes directly server-side - most reliable approach
    let notes: any[] = [];
    try {
        const { data: rawNotes, error: notesError } = await supabase
            .from('amber_sessions')
            .select('id, display_title, raw_text, status, created_at, updated_at')
            .eq('user_id', userId)
            .order('updated_at', { ascending: false })
            .limit(MAX_NOTES_PAGE_NOTES);

        if (notesError) {
            logDbIssue('[notes:load] Error fetching notes', notesError);
        } else {
            notes = (rawNotes || []).map(normalizeNote);
        }
    } catch {
        console.error('[notes:load] Unexpected error');
    }

    // Fetch profile with resilience
    let profile: any = null;
    try {
        const { data: profileData } = await supabase
            .from('profiles')
            .select('username, full_name, avatar_url, total_stones, current_streak')
            .eq('id', userId)
            .single();
        profile = profileData;
    } catch (err) {
        // Non-critical, profile will be null
    }

    return {
        notes,
        sharedWithMe: [],
        friends: [],
        connections: {},
        profile,
        shouldFetchData: false
    };
};

export const actions: Actions = {
    createNote: async ({ locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });

        const userId = user.id;
        const supabase = await getAuthenticatedSupabase();

        const { data: newNote, error } = await insertNote(supabase, {
            user_id: userId,
            title: '',
            content: '',
            created_at: new Date().toISOString()
        });

        if (error) {
            logDbIssue('[createNote] Error creating note', error);
            return fail(500, { error: 'Could not create note' });
        }

        if (!newNote) {
            console.error('[createNote] No note returned from insert');
            return fail(500, { error: 'No note returned from database' });
        }

        try {
            // Trigger sync
            await syncStonesFromNotes(userId);
            await recordDailyActivity(userId);
        } catch {
            console.warn('[createNote] Sync error (non-blocking)');
        }

        const normalizedNote = normalizeNote(newNote);
        return {
            success: true,
            note: normalizedNote,
            isNew: true
        };
    },

    updateNote: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        const supabase = await getAuthenticatedSupabase();

        const userId = user.id;

        const data = await request.formData();
        const id = data.get('id');
        const noteInput = parseNoteInput(data);

        if (typeof id !== 'string' || !UUID_RE.test(id)) return fail(400, { error: 'Invalid note ID' });
        if ('error' in noteInput) return fail(400, { error: noteInput.error });
        const { content, providedTitle } = noteInput;

        // Use provided title if available, otherwise extract from content
        const title = providedTitle || extractTitle(content) || '';

        const { error } = await updateNoteRow(supabase, {
            id,
            user_id: userId,
            title,
            content
        });

        if (error) {
            logDbIssue('[notes] updateNote failed', error);
            return fail(500, { error: 'Could not save note' });
        }

        // Fire streak record in background (non-blocking)
        recordDailyActivity(userId).catch(err =>
            console.warn('[notes] Background streak update failed')
        );

        return { success: true, id, title, content };
    },

    saveNote: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        const supabase = await getAuthenticatedSupabase();

        const userId = user.id;

        const data = await request.formData();
        const id = data.get('id');
        const noteInput = parseNoteInput(data);

        if (id !== null && typeof id !== 'string') return fail(400, { error: 'Invalid note ID' });
        if (id && id !== 'mock' && !UUID_RE.test(id)) return fail(400, { error: 'Invalid note ID' });
        if ('error' in noteInput) return fail(400, { error: noteInput.error });
        const { content, providedTitle } = noteInput;

        // Use provided title if available, otherwise extract from content
        const title = providedTitle || extractTitle(content);

        if (id === 'mock' || !id) {
            // It's a new note
            const { data: newNote, error } = await insertNote(supabase, {
                user_id: userId,
                title: title || '',
                content,
                created_at: new Date().toISOString()
            });

            if (error) {
                logDbIssue('[notes] saveNote (insert) failed', error);
                return fail(500, { error: 'Could not create note' });
            }

            // Trigger syncs in background (non-blocking)
            syncStonesFromNotes(userId).catch(err =>
                console.warn('[notes] Background stone sync failed')
            );
            recordDailyActivity(userId).catch(err =>
                console.warn('[notes] Background streak update failed')
            );

            return { success: true, note: normalizeNote(newNote), isNew: true };
        } else {
            // Existing note
            const { data: updatedNote, error } = await updateNoteRow(supabase, {
                id,
                user_id: userId,
                title: title || '',
                content
            });

            if (error) {
                logDbIssue('[notes] saveNote (update) failed', error);
                return fail(500, {
                    error: 'Could not save note'
                });
            }

            // Fire streak update in background (non-blocking)
            recordDailyActivity(userId).catch(err =>
                console.warn('[notes] Background streak update failed')
            );

            const normalizedResult = normalizeNote(updatedNote);
            // Small delay to ensure database commit is complete
            // This prevents load function from seeing stale data due to transaction isolation
            await new Promise(resolve => setTimeout(resolve, 100));

            // Return with cache control to prevent caching stale data
            return {
                success: true,
                note: normalizedResult,
                isNew: false,
                timestamp: Date.now() // Add timestamp so client knows this is fresh
            };
        }
    },

    deleteNote: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        const supabase = await getAuthenticatedSupabase();

        const userId = user.id;

        const data = await request.formData();
        const id = data.get('id');

        if (typeof id !== 'string' || !UUID_RE.test(id)) return fail(400, { error: 'Invalid note ID' });

        const { data: note, error: lookupError } = await supabase
            .from('amber_sessions')
            .select('id, amber_tasks(calendar_event_id)')
            .eq('id', id)
            .eq('user_id', userId)
            .maybeSingle();
        if (lookupError) {
            logDbIssue('[deleteNote] Lookup failed', lookupError);
            return fail(500, { error: 'Could not delete note' });
        }
        if (!note) {
            return fail(403, { error: 'Could not delete note. Check your permissions.', code: 'RLS_SILENT_FAILURE' });
        }

        try {
            await removePlanSideEffects(
                supabase,
                userId,
                id,
                Array.isArray(note.amber_tasks) ? note.amber_tasks : []
            );
        } catch (cleanupError) {
            logDbIssue('[deleteNote] Plan cleanup failed', cleanupError);
            return fail(502, { error: 'Could not remove this plan from browser protection and Google Calendar. Please try again.' });
        }

        const { count, error } = await supabase
            .from('amber_sessions')
            .delete({ count: 'exact' })
            .eq('id', id)
            .eq('user_id', userId);

        // Check for explicit errors
        if (error) {
            logDbIssue('[deleteNote] Delete error', error);
            return fail(500, { error: 'Could not delete note' });
        }

        // Check RLS silent failure (count === 0 means no rows were affected)
        if (!count || count === 0) {
            console.warn('[deleteNote] RLS silent failure - no rows affected');
            return fail(403, { error: 'Could not delete note. Check your permissions.', code: 'RLS_SILENT_FAILURE' });
        }

        return { success: true, deletedId: id };
    },

    activateNote: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        const supabase = await getAuthenticatedSupabase();

        const userId = user.id;
        if (!(await userHasProAccess(userId))) {
            return fail(402, {
                error: 'AI scheduling on web requires Resin Pro. Your iPhone planning stays free — upgrade when you want laptop follow-through.',
                code: 'PRO_REQUIRED'
            });
        }

        const data = await request.formData();
        const noteInput = parseNoteInput(data, 'noteContent');
        if ('error' in noteInput) return fail(400, { error: noteInput.error });
        const { content, providedTitle } = noteInput;
        const timezone = data.get('timezone')?.toString().slice(0, 64) || 'UTC';

        if (!content || !content.trim()) return fail(400, { error: 'Note content cannot be empty' });

        // Save the note first to ensure we have a session record
        // Use provided title if available, otherwise extract from content
        const title = providedTitle || extractTitle(content);
        const rawSessionId = data.get('id');
        if (rawSessionId !== null && typeof rawSessionId !== 'string') {
            return fail(400, { error: 'Invalid note ID' });
        }
        let sessionId = rawSessionId || '';

        if (!sessionId || sessionId === 'mock') {
            const { data: newNote, error } = await insertNote(supabase, {
                user_id: userId,
                title: title || '',
                content,
                created_at: new Date().toISOString()
            });
            if (error || !newNote) return fail(500, { error: 'Could not save note before activation' });
            sessionId = newNote.id;
        } else if (!UUID_RE.test(sessionId)) {
            return fail(400, { error: 'Invalid note ID' });
        }

        try {
            const { data: claimedSession, error: claimError } = await supabase
                .from('amber_sessions')
                .update({
                    raw_text: content,
                    display_title: title || '',
                    status: 'processing',
                    intensity: 0.5,
                    updated_at: new Date().toISOString()
                })
                .eq('id', sessionId)
                .eq('user_id', userId)
                .in('status', ['draft', 'failed'])
                .select('id')
                .maybeSingle();

            if (claimError) {
                logDbIssue('[notes] Activation claim failed', claimError);
                return fail(500, { error: 'Could not start activation' });
            }
            if (!claimedSession) {
                return fail(409, { error: 'This note is already active or no longer editable' });
            }

            // Fire the background activation without awaiting
            // This will update the entry with full details once AI responds
            runActivationPipeline(userId, sessionId, content, {
                timezone
            }).catch(() => {
                console.error('[notes] Background activation failed');
            });

            return {
                success: true,
                message: 'Plan created! DeepSeek is generating your schedule...',
                sessionId: sessionId
            };
        } catch {
            console.error('[notes] Activation failed');
            return fail(500, { error: 'Activation failed' });
        }
    },

    cancelNote: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        const supabase = await getAuthenticatedSupabase();

        const userId = user.id;

        const data = await request.formData();
        const sessionId = data.get('id') as string;

        if (!sessionId) return fail(400, { error: 'Missing session ID' });
        if (!UUID_RE.test(sessionId)) return fail(400, { error: 'Invalid note ID' });

        const { data: note, error: lookupError } = await supabase
            .from('amber_sessions')
            .select('id, status, amber_tasks(start_time, end_time, calendar_event_id)')
            .eq('id', sessionId)
            .eq('user_id', userId)
            .single();

        if (lookupError || !note) {
            return fail(404, { error: 'Note not found or unauthorized' });
        }

        const alreadyCanceled = note.status === 'canceled';
        if (!alreadyCanceled && note.status !== 'scheduled') {
            return fail(409, { error: 'Only scheduled plans can be canceled' });
        }

        const tasks = Array.isArray(note.amber_tasks) ? note.amber_tasks : [];

        try {
            await removePlanSideEffects(supabase, userId, sessionId, tasks);
        } catch (cleanupError) {
            logDbIssue('[notes] Plan cleanup failed', cleanupError);
            return fail(502, { error: 'Could not remove this plan from browser protection and Google Calendar. Please try again.' });
        }

        if (!alreadyCanceled) {
            const { data: canceledNote, error } = await supabase
                .from('amber_sessions')
                .update({ status: 'canceled', updated_at: new Date().toISOString() })
                .eq('id', sessionId)
                .eq('user_id', userId)
                .eq('status', 'scheduled')
                .select('id')
                .maybeSingle();

            if (error) {
                logDbIssue('[notes] Cancel failed', error);
                return fail(500, { error: 'Could not cancel note' });
            }
            if (!canceledNote) {
                return fail(409, { error: 'Plan state changed before cancellation; refresh and try again' });
            }
        }

        return { success: true, alreadyCanceled, message: 'Note canceled' };
    },

    completeNote: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        const supabase = await getAuthenticatedSupabase();

        const userId = user.id;

        const data = await request.formData();
        const sessionId = data.get('id') as string;

        if (!sessionId) return fail(400, { error: 'Missing session ID' });
        if (!UUID_RE.test(sessionId)) return fail(400, { error: 'Invalid note ID' });

        const { data: note, error: lookupError } = await supabase
            .from('amber_sessions')
            .select('id, status')
            .eq('id', sessionId)
            .eq('user_id', userId)
            .single();

        if (lookupError || !note) {
            return fail(404, { error: 'Note not found or unauthorized' });
        }
        if (note.status === 'completed') {
            try {
                await removePlanProtection(supabase, userId, sessionId);
            } catch (cleanupError) {
                logDbIssue('[notes] Completed plan cleanup failed', cleanupError);
                return fail(502, { error: 'The plan is complete, but browser protection could not be disabled. Please try again.' });
            }
            return { success: true, alreadyCompleted: true, message: 'Note marked as completed' };
        }
        if (!['scheduled', 'accepted', 'active'].includes(note.status)) {
            return fail(409, { error: 'This note cannot be completed from its current state' });
        }

        try {
            await removePlanProtection(supabase, userId, sessionId);
        } catch (cleanupError) {
            logDbIssue('[notes] Plan completion cleanup failed', cleanupError);
            return fail(502, { error: 'Browser protection could not be disabled. Please try again before completing the plan.' });
        }

        const { data: completedNote, error } = await supabase
            .from('amber_sessions')
            .update({ status: 'completed', updated_at: new Date().toISOString() })
            .eq('id', sessionId)
            .eq('user_id', userId)
            .eq('status', note.status)
            .select('id')
            .maybeSingle();

        if (error) {
            logDbIssue('[notes] Complete failed', error);
            return fail(500, { error: 'Could not mark note as completed' });
        }
        if (!completedNote) {
            return fail(409, { error: 'Plan state changed before completion; refresh and try again' });
        }

        return { success: true, message: 'Note marked as completed' };
    },

    shareNote: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        const supabase = await getAuthenticatedSupabase();

        const userId = user.id;

        const data = await request.formData();
        const noteId = data.get('note_id') as string;
        const sharedWithId = data.get('shared_with_id') as string;

        if (!noteId || !sharedWithId) return fail(400, { error: 'Missing parameters' });
        if (!UUID_RE.test(noteId) || !UUID_RE.test(sharedWithId) || sharedWithId === userId) {
            return fail(400, { error: 'Invalid share target' });
        }
        if (!(await hasAcceptedFriendship(supabase, userId, sharedWithId))) {
            return fail(403, { error: 'Notes can only be shared with accepted friends' });
        }

        // Verify user owns this note
        const { data: note, error: noteError } = await supabase
            .from('amber_sessions')
            .select('id')
            .eq('id', noteId)
            .eq('user_id', userId)
            .single();

        if (noteError || !note) {
            return fail(403, { error: 'You do not own this note' });
        }

        const { error } = await supabase
            .from('shared_notes')
            .insert({
                note_id: noteId,
                owner_id: userId,
                shared_with_id: sharedWithId
            });

        if (error) {
            logDbIssue('[notes] Share failed', error);
            return fail(500, { error: 'Could not share note' });
        }

        return { success: true, message: 'Note shared' };
    },

    unshareNote: async ({ request, locals: { getAuthenticatedSupabase, getUser } }) => {
        const user = await getUser();
        if (!user) return fail(401, { error: 'Unauthorized' });
        const supabase = await getAuthenticatedSupabase();

        const userId = user.id;

        const data = await request.formData();
        const noteId = data.get('note_id') as string;
        const sharedWithId = data.get('shared_with_id') as string;

        if (!noteId || !sharedWithId) return fail(400, { error: 'Missing parameters' });
        if (!UUID_RE.test(noteId) || !UUID_RE.test(sharedWithId)) {
            return fail(400, { error: 'Invalid share target' });
        }

        const { error } = await supabase
            .from('shared_notes')
            .delete()
            .eq('note_id', noteId)
            .eq('owner_id', userId)
            .eq('shared_with_id', sharedWithId);

        if (error) {
            logDbIssue('[notes] Unshare failed', error);
            return fail(500, { error: 'Could not unshare note' });
        }

        return { success: true, message: 'Note unshared' };
    }
};
