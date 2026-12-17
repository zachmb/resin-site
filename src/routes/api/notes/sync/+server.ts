/**
 * POST /api/notes/sync
 *
 * Receives notes from the iOS app and persists them to Supabase.
 * All Supabase logic lives here — the iOS app is a dumb HTTP client.
 *
 * Authentication: shared RESIN_SYNC_KEY secret (set in environment)
 *
 * Request body (JSON):
 * {
 *   email:    string          — user's email; used to find/create their Supabase account
 *   api_key:  string          — must match RESIN_SYNC_KEY env var
 *   signed_transaction: string — account-bound StoreKit proof for Pro note sync
 *   notes: Array<{
 *     id:            string   — UUID from iOS SQLite (used for idempotent upsert)
 *     text:          string   — note body text
 *     created_at:    string   — ISO 8601 timestamp
 *     updated_at?:   string   — ISO 8601 local edit timestamp
 *     stored_urls?:  string[] — bookmarked URLs
 *     rich_text_html?: string — HTML formatted version (optional)
 *     group_id?:     string   — note group UUID (optional)
 *     title?:        string   — first-line title (optional, derived on server if absent)
 *   }>
 * }
 *
 * Response (200):
 * {
 *   synced:  number   — count of notes upserted
 *   skipped: number   — notes that already existed and were not overwritten
 * }
 */

import { json } from '@sveltejs/kit'
import { adminClient, isValidResinSyncKey, normalizeEmail, resolveExistingUserIdByEmail } from '$lib/server/auth'
import { appAccountTokenForEmail, verifyProEntitlement } from '$lib/server/storekit'
import { readBoundedJsonBody, RequestBodyError } from '$lib/server/requestBody'
import type { RequestEvent } from '@sveltejs/kit'

const MAX_SYNC_NOTES = 250
const MAX_DELETED_NOTES = 250
const MAX_NOTE_TEXT_CHARS = 20_000
const MAX_RICH_TEXT_HTML_CHARS = 100_000
const MAX_STORED_URLS = 25
const MAX_URL_CHARS = 2_000
const MAX_REQUEST_BODY_LENGTH = 8_000_000
const MAX_CLIENT_CLOCK_SKEW_MS = 10 * 60 * 1000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const RFC3339_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/i
const DANGEROUS_HTML_RE = /<\s*script\b|on[a-z]+\s*=|javascript:/i
const NO_STORE_HEADERS = {
    'Cache-Control': 'no-store, max-age=0',
    Pragma: 'no-cache'
}
const ALLOWED_BROWSER_ORIGINS = new Set([
    'https://noteresin.com',
    'https://www.noteresin.com',
    'http://localhost:5173',
    'http://127.0.0.1:5173'
])

function corsPreflightHeaders(request: Request): HeadersInit {
    const origin = request.headers.get('origin') ?? ''
    const headers: Record<string, string> = {
        ...NO_STORE_HEADERS,
        Vary: 'Origin'
    }
    if (ALLOWED_BROWSER_ORIGINS.has(origin)) {
        headers['Access-Control-Allow-Origin'] = origin
    }
    return headers
}

interface NotePayload {
    id: string
    text: string
    created_at: string
    updated_at?: string
    stored_urls?: string[]
    rich_text_html?: string
    group_id?: string
    title?: string
}

interface SyncRequestBody {
    email: string
    api_key: string
    signed_transaction: string
    notes: NotePayload[]
    deleted_notes?: DeletedNotePayload[]
}

interface DeletedNotePayload {
    id: string
    deleted_at: string
}

function logSyncIssue(scope: string, error: unknown) {
    const issue = error as { code?: unknown; name?: unknown; message?: unknown; status?: unknown }
    console.error(`[notes/sync] ${scope}`, {
        code: typeof issue?.code === 'string' ? issue.code : undefined,
        name: typeof issue?.name === 'string' ? issue.name : undefined,
        status: typeof issue?.status === 'number' || typeof issue?.status === 'string' ? issue.status : undefined,
        hasMessage: typeof issue?.message === 'string' && issue.message.length > 0
    })
}

/** Extract first non-empty line, strip markdown heading markers, cap at 60 chars. */
function deriveTitle(text: string): string {
    const lines = text.split('\n')
    for (const line of lines) {
        const t = line.trim().replace(/^#+\s*/, '')
        if (t) return t.substring(0, 60)
    }
    return 'Untitled Note'
}

function parseValidDate(value: unknown, nowMs: number): string | null {
    if (typeof value !== 'string') return null
    const timestamp = value.trim()
    if (!RFC3339_TIMESTAMP_RE.test(timestamp)) return null
    const date = new Date(timestamp)
    const timestampMs = date.getTime()
    return Number.isFinite(timestampMs) && timestampMs <= nowMs + MAX_CLIENT_CLOCK_SKEW_MS
        ? date.toISOString()
        : null
}

function normalizeStoredUrls(value: unknown): string[] | null {
    if (value === undefined) return []
    if (!Array.isArray(value) || value.length > MAX_STORED_URLS) return null

    const urls: string[] = []
    for (const url of value) {
        if (typeof url !== 'string') return null
        const trimmed = url.trim()
        if (trimmed.length === 0 || trimmed.length > MAX_URL_CHARS) return null
        try {
            const parsed = new URL(trimmed)
            if (
                (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
                parsed.username.length > 0 ||
                parsed.password.length > 0
            ) return null
            urls.push(trimmed)
        } catch {
            return null
        }
    }
    return urls
}

function normalizeNotePayload(note: NotePayload, nowMs: number): NotePayload | null {
    if (!note || typeof note.id !== 'string' || !UUID_RE.test(note.id)) return null
    if (typeof note.text !== 'string') return null

    const text = note.text
    if (!text.trim() || text.length > MAX_NOTE_TEXT_CHARS) return null

    const createdAt = parseValidDate(note.created_at, nowMs)
    if (!createdAt) return null
    const updatedAt = note.updated_at === undefined ? undefined : parseValidDate(note.updated_at, nowMs)
    if (note.updated_at !== undefined && !updatedAt) return null
    if (updatedAt && Date.parse(updatedAt) < Date.parse(createdAt)) return null

    if (note.title !== undefined && (typeof note.title !== 'string' || note.title.trim().length > 120)) return null
    const title = typeof note.title === 'string' && note.title.trim()
        ? note.title.trim()
        : undefined
    if (note.rich_text_html !== undefined && (
        typeof note.rich_text_html !== 'string' ||
        note.rich_text_html.length > MAX_RICH_TEXT_HTML_CHARS ||
        DANGEROUS_HTML_RE.test(note.rich_text_html)
    )) return null
    const richTextHtml = typeof note.rich_text_html === 'string' ? note.rich_text_html : undefined
    const groupId = typeof note.group_id === 'string' && UUID_RE.test(note.group_id)
        ? note.group_id
        : undefined

    const storedUrls = normalizeStoredUrls(note.stored_urls)
    if (!storedUrls) return null

    return {
        id: note.id,
        text,
        created_at: createdAt,
        updated_at: updatedAt ?? undefined,
        stored_urls: storedUrls,
        rich_text_html: richTextHtml,
        group_id: groupId,
        title
    }
}

export const POST = async ({ request, setHeaders }: RequestEvent) => {
    setHeaders({
        'cache-control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'pragma': 'no-cache',
        'expires': '0'
    })

    // ── 1. Parse body ──────────────────────────────────────────────────────────
    let body: SyncRequestBody
    try {
        body = await readBoundedJsonBody<SyncRequestBody>(request, MAX_REQUEST_BODY_LENGTH)
    } catch (error) {
        const status = error instanceof RequestBodyError ? error.status : 400
        return json({
            error: status === 413 ? 'Request body too large' : 'Invalid JSON body'
        }, { status, headers: NO_STORE_HEADERS })
    }

    const { email, api_key, signed_transaction, notes, deleted_notes = [] } = body
    const validationNowMs = Date.now()

    // ── 2. Validate API key ────────────────────────────────────────────────────
    if (!isValidResinSyncKey(api_key)) {
        return json({ error: 'Invalid API key' }, { status: 401, headers: NO_STORE_HEADERS })
    }

    const normalizedEmail = normalizeEmail(email)
    if (!normalizedEmail) {
        return json({ error: 'Valid email required' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    if (!Array.isArray(notes) || !Array.isArray(deleted_notes)) {
        return json({ error: 'Notes and deleted notes must be arrays' }, { status: 400, headers: NO_STORE_HEADERS })
    }
    if (notes.length === 0 && deleted_notes.length === 0) {
        return json({
            synced: 0,
            skipped: 0,
            acknowledged_deletion_ids: [],
            conflicted_deletion_ids: [],
            conflicted_note_ids: []
        }, { headers: NO_STORE_HEADERS })
    }
    if (notes.length > MAX_SYNC_NOTES) {
        return json({ error: `Too many notes. Max ${MAX_SYNC_NOTES} per sync.` }, { status: 413, headers: NO_STORE_HEADERS })
    }
    if (deleted_notes.length > MAX_DELETED_NOTES) {
        return json({ error: `Too many deleted notes. Max ${MAX_DELETED_NOTES} per sync.` }, { status: 413, headers: NO_STORE_HEADERS })
    }

    const normalizedDeletions = deleted_notes.map((deletedNote) => {
        if (!deletedNote || typeof deletedNote.id !== 'string' || !UUID_RE.test(deletedNote.id)) return null
        const deletedAt = parseValidDate(deletedNote.deleted_at, validationNowMs)
        return deletedAt ? { id: deletedNote.id, deleted_at: deletedAt } : null
    })
    if (normalizedDeletions.some((deletedNote) => deletedNote === null)) {
        return json({ error: 'One or more deleted notes are invalid' }, { status: 400, headers: NO_STORE_HEADERS })
    }
    const uniqueDeletions = Array.from(new Map(
        normalizedDeletions.map((deletedNote) => [deletedNote!.id, deletedNote!])
    ).values())
    if (uniqueDeletions.length !== normalizedDeletions.length) {
        return json({ error: 'Duplicate deleted note IDs are not allowed' }, { status: 400, headers: NO_STORE_HEADERS })
    }
    const submittedNoteIds = new Set(notes.map((note) => note?.id).filter((id): id is string => typeof id === 'string'))
    if (uniqueDeletions.some((deletedNote) => submittedNoteIds.has(deletedNote.id))) {
        return json({ error: 'A note cannot be synced and deleted in the same request' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    // Verify the account-bound App Store proof before looking up the email so
    // the embedded sync key cannot be used as an account-existence oracle.
    const entitlement = await verifyProEntitlement(
        signed_transaction,
        appAccountTokenForEmail(normalizedEmail)
    )
    if (!entitlement.verified) {
        return json({
            error: 'Pro required',
            code: 'PRO_REQUIRED',
            message: 'Web note sync requires a verified Resin Pro subscription.'
        }, { status: 402, headers: NO_STORE_HEADERS })
    }

    // ── 3. Resolve the existing Supabase user by email ─────────────────────────
    let userId: string | null
    try {
        userId = await resolveExistingUserIdByEmail(normalizedEmail)
    } catch {
        return json({ error: 'Failed to resolve account' }, { status: 500, headers: NO_STORE_HEADERS })
    }
    if (!userId) {
        return json({
            error: 'No Resin web account exists for this email',
            code: 'ACCOUNT_NOT_FOUND'
        }, { status: 404, headers: NO_STORE_HEADERS })
    }

    const { data: entitlementProfile, error: entitlementError } = await adminClient
        .from('profiles')
        .select('account_type')
        .eq('id', userId)
        .maybeSingle()
    const accountType = typeof entitlementProfile?.account_type === 'string'
        ? entitlementProfile.account_type.toLowerCase()
        : 'free'
    const hasProAccess = accountType === 'pro' || accountType === 'premium' || accountType === 'paid'
    if (entitlementError || !hasProAccess) {
        return json({
            error: 'Pro required',
            code: 'PRO_REQUIRED',
            message: 'Web note sync requires Resin Pro.'
        }, { status: 402, headers: NO_STORE_HEADERS })
    }

    const deletionIds = uniqueDeletions.map((deletedNote) => deletedNote.id)
    let deletionTargetsById = new Map<string, {
        id: string
        user_id: string
        sync_source: string | null
        status: string | null
        source_updated_at: string | null
    }>()
    if (deletionIds.length > 0) {
        const { data: deletionTargets, error: deletionOwnershipError } = await adminClient
            .from('amber_sessions')
            .select('id, user_id, sync_source, status, source_updated_at')
            .in('id', deletionIds)
        if (deletionOwnershipError) {
            logSyncIssue('deletion_ownership_check_failed', deletionOwnershipError)
            return json({ error: 'Failed to verify deleted note ownership' }, { status: 500, headers: NO_STORE_HEADERS })
        }
        if ((deletionTargets ?? []).some((note) => note.user_id !== userId)) {
            return json({ error: 'Deleted note ownership conflict' }, { status: 409, headers: NO_STORE_HEADERS })
        }
        deletionTargetsById = new Map((deletionTargets ?? []).map((note) => [note.id, note]))
    }

    const acknowledgedDeletionIds: string[] = []
    const conflictedDeletionIds: string[] = []
    for (const deletedNote of uniqueDeletions) {
        const target = deletionTargetsById.get(deletedNote.id)
        if (!target) {
            acknowledgedDeletionIds.push(deletedNote.id)
            continue
        }

        const { data: deleted, error: deleteError } = await adminClient
            .from('amber_sessions')
            .delete()
            .eq('id', deletedNote.id)
            .eq('user_id', userId)
            .eq('sync_source', 'ios')
            .eq('status', 'draft')
            .or(`source_updated_at.is.null,source_updated_at.lte.${deletedNote.deleted_at}`)
            .select('id')
            .maybeSingle()
        if (deleteError) {
            logSyncIssue('delete_failed', deleteError)
            return json({ error: 'Failed to delete notes' }, { status: 500, headers: NO_STORE_HEADERS })
        }
        if (deleted) acknowledgedDeletionIds.push(deletedNote.id)
        else conflictedDeletionIds.push(deletedNote.id)
    }

    if (notes.length === 0) {
        return json({
            synced: 0,
            skipped: 0,
            acknowledged_deletion_ids: acknowledgedDeletionIds,
            conflicted_deletion_ids: conflictedDeletionIds,
            conflicted_note_ids: []
        }, { headers: NO_STORE_HEADERS })
    }

    // ── 4. Upsert notes into amber_sessions ────────────────────────────────────
    // We use the iOS-generated UUID as the primary key to make this idempotent.
    // Notes synced from iOS are stored as status='draft' (same as web notes).
    const now = new Date().toISOString()
    const validNotes = notes
        .map((note) => normalizeNotePayload(note, validationNowMs))
        .filter((note): note is NotePayload => note !== null)

    if (validNotes.length !== notes.length) {
        return json({ error: 'One or more notes are invalid' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    const uniqueNotes = Array.from(new Map(validNotes.map((note) => [note.id, note])).values())
    if (uniqueNotes.length !== validNotes.length) {
        return json({ error: 'Duplicate note IDs are not allowed' }, { status: 400, headers: NO_STORE_HEADERS })
    }
    const noteIds = uniqueNotes.map((note) => note.id)

    const { data: existingNotes, error: ownershipError } = await adminClient
        .from('amber_sessions')
        .select('id, user_id')
        .in('id', noteIds)

    if (ownershipError) {
        logSyncIssue('ownership_check_failed', ownershipError)
        return json({ error: 'Failed to verify note ownership' }, { status: 500, headers: NO_STORE_HEADERS })
    }

    const hasForeignNote = (existingNotes ?? []).some((note) => note.user_id !== userId)
    if (hasForeignNote) {
        return json({
            error: 'Note ownership conflict',
            code: 'NOTE_OWNERSHIP_CONFLICT'
        }, { status: 409, headers: NO_STORE_HEADERS })
    }

    const existingNoteIds = new Set((existingNotes ?? []).map((note) => note.id))
    const { data: iosOwnedNotes, error: sourceLookupError } = existingNoteIds.size > 0
        ? await adminClient
            .from('amber_sessions')
            .select('id, source_updated_at')
            .eq('user_id', userId)
            .eq('sync_source', 'ios')
            .in('id', [...existingNoteIds])
        : { data: [], error: null }
    if (sourceLookupError) {
        logSyncIssue('source_check_failed', sourceLookupError)
        return json({ error: 'Failed to verify note source' }, { status: 500, headers: NO_STORE_HEADERS })
    }
    const iosOwnedNoteIds = new Set((iosOwnedNotes ?? []).map((note) => note.id))
    const iosUpdatedAt = new Map((iosOwnedNotes ?? []).map((note) => [note.id, Date.parse(note.source_updated_at)]))
    const incomingUpdatedAt = new Map(uniqueNotes.map((note) => [
        note.id,
        Date.parse(note.updated_at ?? note.created_at)
    ]))
    const conflictedNoteIds = new Set(
        [...existingNoteIds].filter((id) => {
            if (!iosOwnedNoteIds.has(id)) return true
            const existingTimestamp = iosUpdatedAt.get(id)
            const incomingTimestamp = incomingUpdatedAt.get(id)
            return Number.isFinite(existingTimestamp) &&
                Number.isFinite(incomingTimestamp) &&
                incomingTimestamp! < existingTimestamp!
        })
    )

    const groupIds = Array.from(new Set(
        uniqueNotes
            .map((note) => note.group_id)
            .filter((id): id is string => Boolean(id))
    ))
    let ownedGroupIds = new Set<string>()

    if (groupIds.length > 0) {
        const { data: ownedGroups, error: groupLookupError } = await adminClient
            .from('note_groups')
            .select('id')
            .eq('user_id', userId)
            .in('id', groupIds)

        if (groupLookupError) {
            logSyncIssue('group_lookup_failed', groupLookupError)
            return json({ error: 'Failed to verify note groups' }, { status: 500, headers: NO_STORE_HEADERS })
        } else {
            ownedGroupIds = new Set((ownedGroups ?? []).map((group) => group.id))
        }
    }

    const rows = uniqueNotes.map((note) => ({
        id: note.id,
        user_id: userId,
        raw_text: note.text,
        title: note.title ?? deriveTitle(note.text),
        display_title: note.title ?? deriveTitle(note.text),  // compat until migration
        status: 'draft' as const,
        rich_text_html: note.rich_text_html ?? null,
        stored_urls: note.stored_urls ?? [],
        group_id: note.group_id && ownedGroupIds.has(note.group_id) ? note.group_id : null,
        created_at: note.created_at,
        updated_at: note.updated_at ?? now,
        sync_source: 'ios',
        source_updated_at: note.updated_at ?? note.created_at,
    })).filter((row) => !existingNoteIds.has(row.id) || iosOwnedNoteIds.has(row.id))

    if (rows.length === 0) {
        return json({
            synced: 0,
            skipped: notes.length,
            acknowledged_deletion_ids: acknowledgedDeletionIds,
            conflicted_deletion_ids: conflictedDeletionIds,
            conflicted_note_ids: [...conflictedNoteIds]
        }, { headers: NO_STORE_HEADERS })
    }

    // Never use an admin upsert for both new and existing rows: a conflicting
    // UUID created after the ownership check could otherwise be reassigned.
    const newRows = rows.filter((row) => !existingNoteIds.has(row.id))
    const existingRows = rows.filter((row) => {
        if (!existingNoteIds.has(row.id)) return false
        const existingTimestamp = iosUpdatedAt.get(row.id)
        const incomingTimestamp = Date.parse(row.updated_at)
        return !Number.isFinite(existingTimestamp) || incomingTimestamp > existingTimestamp!
    })
    let synced = 0

    if (newRows.length > 0) {
        const { data: inserted, error: insertError } = await adminClient
            .from('amber_sessions')
            .insert(newRows)
            .select('id')

        if (insertError) {
            logSyncIssue('insert_failed', insertError)
            return json({
                error: 'Failed to save notes',
                code: 'SYNC_SCHEMA_UNAVAILABLE'
            }, { status: 503, headers: NO_STORE_HEADERS })
        } else {
            synced += inserted?.length ?? newRows.length
        }
    }

    for (const row of existingRows) {
        const {
            id,
            user_id: _userId,
            status: _status,
            created_at: _createdAt,
            sync_source: _syncSource,
            ...updates
        } = row
        const { data: updated, error: updateError } = await adminClient
            .from('amber_sessions')
            .update(updates)
            .eq('id', id)
            .eq('user_id', userId)
            .eq('sync_source', 'ios')
            .or(`source_updated_at.is.null,source_updated_at.lt.${row.source_updated_at}`)
            .select('id')
            .maybeSingle()

        if (updateError) {
            logSyncIssue('update_failed', updateError)
            return json({ error: 'Failed to save notes' }, { status: 500, headers: NO_STORE_HEADERS })
        }
        if (updated) synced += 1
        else conflictedNoteIds.add(id)
    }

    return json({
        synced,
        skipped: notes.length - synced,
        acknowledged_deletion_ids: acknowledgedDeletionIds,
        conflicted_deletion_ids: conflictedDeletionIds,
        conflicted_note_ids: [...conflictedNoteIds],
    }, { headers: NO_STORE_HEADERS })
}

// Allow preflight CORS for the iOS URLSession requests
export const OPTIONS = async ({ request }: RequestEvent) => {
    return new Response(null, {
        status: 204,
        headers: {
            ...corsPreflightHeaders(request),
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
        },
    })
}
