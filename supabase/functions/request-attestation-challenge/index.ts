/**
 * Edge Function: request-attestation-challenge
 *
 * Generates a one-time nonce for iOS App Attest.
 * This prevents replay attacks by ensuring each attestation uses a unique, time-limited nonce.
 *
 * Endpoint: POST /functions/v1/request-attestation-challenge
 *
 * Request:
 * - Requires Authorization header with valid JWT
 *
 * Response:
 * {
 *   "nonce": "a1b2c3d4e5f6g7h8...",
 *   "expires_in": 300
 * }
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const MAX_ACTIVE_CHALLENGES = 5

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
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !supabaseKey) {
      console.error('[attestation-challenge] Supabase configuration is missing')
      return new Response(
        JSON.stringify({ error: 'Service unavailable' }),
        { status: 503, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }

    const supabase = createClient(supabaseUrl, supabaseKey)

    // 1. Verify request is authenticated
    const authHeader = req.headers.get('Authorization') ?? ''
    const token = parseBearerToken(authHeader)
    if (!token) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized: missing Authorization header' }),
        { status: 401, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }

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

    const nowIso = new Date().toISOString()
    const { error: expiredCleanupError } = await supabase
      .from('attestation_challenges')
      .delete()
      .eq('user_id', userId)
      .lte('expires_at', nowIso)

    const { error: consumedCleanupError } = await supabase
      .from('attestation_challenges')
      .delete()
      .eq('user_id', userId)
      .not('consumed_at', 'is', null)

    if (expiredCleanupError || consumedCleanupError) {
      console.error('[attestation-challenge] Stale challenge cleanup error')
      return new Response(
        JSON.stringify({ error: 'Failed to create challenge' }),
        { status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }

    const { count: activeChallengeCount, error: challengeCountError } = await supabase
      .from('attestation_challenges')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('consumed_at', null)
      .gt('expires_at', nowIso)

    if (challengeCountError) {
      console.error('[attestation-challenge] Challenge count error')
      return new Response(
        JSON.stringify({ error: 'Failed to create challenge' }),
        { status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }
    if ((activeChallengeCount ?? 0) >= MAX_ACTIVE_CHALLENGES) {
      return new Response(
        JSON.stringify({ error: 'Too many active challenges; retry after an existing challenge expires' }),
        { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '300', ...corsHeaders } }
      )
    }

    // 2. Generate a cryptographically random nonce (32 bytes = 64 hex chars)
    const nonceBuffer = crypto.getRandomValues(new Uint8Array(32))
    const nonce = Array.from(nonceBuffer)
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000) // 5 minutes

    // 3. Store nonce in database (linked to user)
    const { error: insertError } = await supabase
      .from('attestation_challenges')
      .insert({
        user_id: userId,
        nonce: nonce,
        expires_at: expiresAt.toISOString(),
      })

    if (insertError) {
      console.error('[attestation-challenge] Insert error')
      return new Response(
        JSON.stringify({ error: 'Failed to create challenge' }),
        { status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
      )
    }

    console.log('[attestation-challenge] Generated challenge')

    // 4. Return nonce to client
    return new Response(
      JSON.stringify({
        nonce: nonce,
        expires_in: 300, // 5 minutes in seconds
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      }
    )
  } catch {
    console.error('[attestation-challenge] Error')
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
