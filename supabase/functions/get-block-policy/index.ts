/**
 * Edge Function: get-block-policy
 *
 * Server-authoritative endpoint that returns the current blocking policy for a user.
 * Clients NEVER decide when blocking is over; they request this function.
 *
 * This is the "Root" of the Resin system — all blocking decisions flow from here.
 *
 * Endpoint: POST /functions/v1/get-block-policy
 *
 * Request body:
 * {
 *   "user_id": "uuid",
 *   "categories_requested": ["youtube", "reddit"],  // optional; if omitted, return all active blocks
 *   "platform": "ios" | "extension" | "web",
 *   "device_id": "string"  // optional client identifier; not persisted
 * }
 *
 * Response:
 * {
 *   "user_id": "uuid",
 *   "timestamp": "2026-03-19T14:30:00Z",
 *   "blocks": [
 *     {
 *       "id": "uuid",
 *       "category_id": "youtube",
 *       "is_active": true,
 *       "server_start_time": "2026-03-19T14:30:00Z",
 *       "server_end_time": "2026-03-19T16:30:00Z",
 *       "seconds_remaining": 3600
 *     }
 *   ],
 *   "signature": "sha256(blocks_json.timestamp)"  // compatibility integrity checksum
 * }
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface BlockPolicy {
  id: string
  category_id: string
  is_active: boolean
  server_start_time: string
  server_end_time: string
  seconds_remaining: number
}

interface PolicyResponse {
  user_id: string
  timestamp: string
  blocks: BlockPolicy[]
  signature: string
}

// Initialize Supabase client with service role (bypasses RLS)
const supabaseUrl = Deno.env.get('SUPABASE_URL')!
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const supabase = createClient(supabaseUrl, supabaseKey)
const MAX_REQUEST_BODY_BYTES = 16_000
const MAX_POLICY_BLOCKS = 250
const MAX_ACTIVE_SESSIONS = 100
const MAX_BLOCK_WINDOW_MS = 24 * 60 * 60 * 1000
const MAX_FOCUS_WINDOW_MS = 24 * 60 * 60 * 1000
const ALLOWED_PLATFORMS = new Set(['ios', 'extension', 'web'])
const SAFE_CATEGORY_ID_RE = /^[a-z0-9_-]{1,64}$/
const SAFE_BLOCK_ID_RE = /^[-a-zA-Z0-9_:.]{1,160}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

async function handler(req: Request): Promise<Response> {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers: { 'Content-Type': 'application/json', Allow: 'POST, OPTIONS', ...corsHeaders } }
    )
  }

  try {
    // 1. Verify request is authenticated
    const authHeader = req.headers.get('Authorization') ?? ''
    const token = parseBearerToken(authHeader)
    if (!token) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized: missing Authorization header' }),
        { status: 401, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }

    // Ask Supabase Auth to verify the token so signing-key rotation and
    // asymmetric JWT algorithms do not break policy sync.
    const { data: { user }, error: userError } = await supabase.auth.getUser(token)
    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized: invalid token' }),
        { status: 401, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }

    const userId = user.id
    if (!userId || !UUID_RE.test(userId)) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized: no user ID in token' }),
        { status: 401, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }

    // 2. Parse request body
    let body: Record<string, unknown>
    try {
      body = await readBoundedJsonBody(req, MAX_REQUEST_BODY_BYTES)
    } catch (error) {
      const status = error instanceof Error && error.message === 'request_body_too_large' ? 413 : 400
      return new Response(
        JSON.stringify({ error: status === 413 ? 'Request body too large' : 'Invalid JSON body' }),
        { status, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }
    const { categories_requested, platform } = body as {
      categories_requested?: string[]
      platform?: string
    }
    const safePlatform = typeof platform === 'string' && ALLOWED_PLATFORMS.has(platform)
      ? platform
      : 'unknown'
    let requestedCategories: Set<string> | null = null
    if (categories_requested !== undefined) {
      if (!Array.isArray(categories_requested) || categories_requested.length === 0 || categories_requested.length > 50) {
        return new Response(
          JSON.stringify({ error: 'categories_requested must contain 1 to 50 unique category IDs' }),
          { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
        )
      }
      const normalizedCategories = categories_requested
        .filter((category): category is string => typeof category === 'string')
        .map((category) => category.trim().toLowerCase())
        .filter((category) => SAFE_CATEGORY_ID_RE.test(category))
      requestedCategories = new Set(normalizedCategories)
      if (requestedCategories.size !== categories_requested.length) {
        return new Response(
          JSON.stringify({ error: 'categories_requested contains invalid or duplicate category IDs' }),
          { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
        )
      }
    }

    // 3. Query active_blocks for this user
    const now = new Date()

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('extension_enabled, blocking_enabled, auto_block_sessions')
      .eq('id', userId)
      .maybeSingle()

    if (profileError || !profile) {
      console.error('[get-block-policy] profile settings error')
      return new Response(
        JSON.stringify({ error: 'Failed to load extension protection settings' }),
        { status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }

    const extensionBlockingEnabled =
      profile.extension_enabled === true && profile.blocking_enabled === true
    const autoBlockSessions = profile.auto_block_sessions === true

    const { data: blocks, error: blocksError } = extensionBlockingEnabled
      ? await supabase
        .from('active_blocks')
        .select('id, category_id, server_start_time, server_end_time')
        .eq('user_id', userId)
        .is('cancelled_by_user_at', null)
        .lte('server_start_time', now.toISOString())
        .gt('server_end_time', now.toISOString())
        .order('server_end_time', { ascending: false })
        .limit(MAX_POLICY_BLOCKS + 1)
      : { data: [], error: null }

    if (blocksError) {
      console.error('[get-block-policy] active_blocks error')
      return new Response(
        JSON.stringify({ error: 'Failed to load active protection state' }),
        { status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }
    if ((blocks?.length ?? 0) > MAX_POLICY_BLOCKS) {
      return new Response(
        JSON.stringify({ error: 'Active protection state exceeds the supported policy size' }),
        { status: 413, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }

    // 4. Query blocking_sessions for this user (Focus sessions)
    const { data: sessions, error: sessionsError } = autoBlockSessions
      ? await supabase
        .from('blocking_sessions')
        .select('id, start_time, end_time, title')
        .eq('user_id', userId)
        .eq('is_active', true)
        .lte('start_time', now.toISOString())
        .gt('end_time', now.toISOString())
        .order('end_time', { ascending: false })
        .limit(MAX_ACTIVE_SESSIONS + 1)
      : { data: [], error: null }

    if (sessionsError) {
      console.error('[get-block-policy] blocking_sessions error')
      return new Response(
        JSON.stringify({ error: 'Failed to load focus session state' }),
        { status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }
    if ((sessions?.length ?? 0) > MAX_ACTIVE_SESSIONS) {
      return new Response(
        JSON.stringify({ error: 'Active focus session state exceeds the supported policy size' }),
        { status: 413, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }

    // 5. Combine and compute active blocks
    const results: BlockPolicy[] = []
    let policyTruncated = false

    // A. Add explicit blocks from active_blocks table
    if (extensionBlockingEnabled && blocks) {
      for (const block of blocks) {
        if (results.length >= MAX_POLICY_BLOCKS) break
        if (
          typeof block.id !== 'string' ||
          !SAFE_BLOCK_ID_RE.test(block.id) ||
          typeof block.category_id !== 'string' ||
          !SAFE_CATEGORY_ID_RE.test(block.category_id)
        ) continue
        const startTime = new Date(block.server_start_time)
        const endTime = new Date(block.server_end_time)
        const blockWindowMs = endTime.getTime() - startTime.getTime()
        if (!Number.isFinite(blockWindowMs) || blockWindowMs <= 0 || blockWindowMs > MAX_BLOCK_WINDOW_MS) continue
        if (
          (!requestedCategories || requestedCategories.has(block.category_id)) &&
          !results.some(result => result.category_id === block.category_id)
        ) {
          results.push({
            id: block.id,
            category_id: block.category_id,
            is_active: true,
            server_start_time: block.server_start_time,
            server_end_time: block.server_end_time,
            seconds_remaining: Math.max(0, Math.floor((endTime.getTime() - now.getTime()) / 1000))
          })
        }
      }
    }

    // B. Add "Focus Mode" blocks from matching sessions 
    // (If a session is active, we block all major categories by default)
    if (extensionBlockingEnabled && sessions && sessions.length > 0) {
      const defaultCategories = ['youtube', 'social', 'video', 'news', 'shopping']
      for (const session of sessions) {
        if (typeof session.id !== 'string' || !UUID_RE.test(session.id)) continue
        const startTime = new Date(session.start_time)
        const endTime = new Date(session.end_time)
        const focusWindowMs = endTime.getTime() - startTime.getTime()
        if (!Number.isFinite(focusWindowMs) || focusWindowMs <= 0 || focusWindowMs > MAX_FOCUS_WINDOW_MS) continue
        const secondsRemaining = Math.max(0, Math.floor((endTime.getTime() - now.getTime()) / 1000))

        for (const cat of defaultCategories) {
          if (requestedCategories && !requestedCategories.has(cat)) continue

          const sessionPolicy = {
            id: `session-${session.id}-${cat}`,
            category_id: cat,
            is_active: true,
            server_start_time: session.start_time,
            server_end_time: session.end_time,
            seconds_remaining: secondsRemaining
          }
          const existingIndex = results.findIndex(result => result.category_id === cat)
          if (existingIndex === -1) {
            if (results.length < MAX_POLICY_BLOCKS) {
              results.push(sessionPolicy)
            } else {
              policyTruncated = true
            }
          } else if (endTime > new Date(results[existingIndex].server_end_time)) {
            // A shorter explicit block must not weaken a longer active focus session.
            results[existingIndex] = sessionPolicy
          }
        }
      }
    }

    if (policyTruncated) {
      return new Response(
        JSON.stringify({ error: 'Combined protection state exceeds the supported policy size' }),
        { status: 413, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }


    // 6. Log the policy request for audit trail
    const auditEvent = {
      num_blocks_returned: results.length,
    }

    if (results.length > 0) {
      const { error: auditError } = await supabase
        .from('block_audit_log')
        .insert({
          user_id: userId,
          event_type: 'policy_requested',
          event_details: auditEvent,
          platform: safePlatform
        })
      if (auditError) {
        console.error('[get-block-policy] Audit log error')
      }
    }

    // 7. Build response with server timestamp (never client-controlled)
    const response: PolicyResponse = {
      user_id: userId,
      timestamp: now.toISOString(),
      blocks: results,
      signature: ''  // Computed below
    }

    // HTTPS authenticates the response. Keep the legacy field as a checksum so
    // clients can reject truncated/corrupted payloads without reusing JWT_SECRET
    // as a policy-signing oracle.
    response.signature = await checksumPolicy(results, response.timestamp)

    console.log('[get-block-policy] Returning policy with', results.length, 'active blocks')

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...corsHeaders }
    })

  } catch {
    console.error('[get-block-policy] Unexpected error')
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
    )
  }
}

Deno.serve(handler)

function parseBearerToken(authHeader: string): string | null {
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9._-]+)$/)
  return match?.[1] ?? null
}

async function readBoundedJsonBody(req: Request, maxBytes: number): Promise<Record<string, unknown>> {
  const contentLength = Number(req.headers.get('content-length') ?? 0)
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error('request_body_too_large')
  }

  const rawBody = await req.text()
  if (rawBody.length > maxBytes) {
    throw new Error('request_body_too_large')
  }

  const parsed = JSON.parse(rawBody) as unknown
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('invalid_json_body')
  }

  return parsed as Record<string, unknown>
}

async function checksumPolicy(blocks: BlockPolicy[], timestamp: string): Promise<string> {
  const encoder = new TextEncoder()
  const digest = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(`${JSON.stringify(blocks)}.${timestamp}`)
  )
  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('')
}
