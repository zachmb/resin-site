<script lang="ts">
    import { onMount } from "svelte";
    import { createSupabaseClient } from "$lib/db/client";
    import { Clock, Users, Play, Plus } from "lucide-svelte";

    let { groupId = "", groupName = "" } = $props<{
        groupId?: string;
        groupName?: string;
    }>();

    let sessions: any[] = $state([]);
    let participants: Record<string, any[]> = $state({});
    let showCreateForm = $state(false);
    let sessionTitle = $state("");
    let sessionDuration = $state("45");
    let sessionStartTime = $state("");
    let loading = $state(false);
    let userSessions: Record<string, boolean> = $state({});
    let currentUserId: string | null = $state(null);

    const supabase = createSupabaseClient();

    onMount(async () => {
        const { data } = await supabase.auth.getUser();
        currentUserId = data.user?.id ?? null;
        await loadSessions();
    });

    async function loadSessions() {
        if (!groupId) return;

        try {
            const { data } = await supabase
                .from("group_focus_sessions")
                .select("id, title, start_time, duration_minutes, status")
                .eq("group_id", groupId)
                .gte("start_time", new Date().toISOString())
                .order("start_time", { ascending: true })
                .limit(10);

            if (data) {
                sessions = data;
                await loadParticipants();
            }
        } catch (error) {
            console.error("Error loading sessions");
        }
    }

    async function loadParticipants() {
        for (const session of sessions) {
            try {
                const { data } = await supabase
                    .from("group_session_participants")
                    .select("user_id")
                    .eq("session_id", session.id)
                    .is("left_at", null);

                if (data) {
                    participants[session.id] = data;
                    // Reflect whether the current user is already an active participant
                    // so the Join/Leave button shows the correct state after a reload.
                    userSessions[session.id] = !!currentUserId
                        && data.some((p: { user_id: string }) => p.user_id === currentUserId);
                }
            } catch (error) {
            console.error("Error loading participants");
            }
        }
    }

    async function createSession() {
        if (!sessionTitle || !sessionStartTime || !groupId) return;

        loading = true;
        try {
            const { data: session } = await supabase
                .from("group_focus_sessions")
                .insert({
                    group_id: groupId,
                    title: sessionTitle,
                    start_time: new Date(sessionStartTime).toISOString(),
                    duration_minutes: parseInt(sessionDuration),
                    status: "scheduled"
                })
                .select("id, title, start_time, duration_minutes, status")
                .single();

            if (session) {
                sessionTitle = "";
                sessionStartTime = "";
                sessionDuration = "45";
                showCreateForm = false;
                await loadSessions();
            }
        } catch (error) {
            console.error("Error creating session");
        } finally {
            loading = false;
        }
    }

    async function joinSession(sessionId: string) {
        try {
            const { data: user } = await supabase.auth.getUser();
            if (!user.user) return;

            // Re-activate an existing row if the user joined before (and left),
            // otherwise insert — never create duplicate participant rows.
            const { data: existing } = await supabase
                .from("group_session_participants")
                .select("id")
                .eq("session_id", sessionId)
                .eq("user_id", user.user.id)
                .maybeSingle();

            if (existing) {
                await supabase
                    .from("group_session_participants")
                    .update({ left_at: null })
                    .eq("id", existing.id);
            } else {
                await supabase.from("group_session_participants").insert({
                    session_id: sessionId,
                    user_id: user.user.id
                });
            }

            userSessions[sessionId] = true;
            await loadParticipants();
        } catch (error) {
            console.error("Error joining session");
        }
    }

    async function leaveSession(sessionId: string) {
        try {
            const { data: user } = await supabase.auth.getUser();
            if (!user.user) return;

            await supabase
                .from("group_session_participants")
                .update({ left_at: new Date().toISOString() })
                .eq("session_id", sessionId)
                .eq("user_id", user.user.id);

            userSessions[sessionId] = false;
            await loadParticipants();
        } catch (error) {
            console.error("Error leaving session");
        }
    }

    function formatTime(dateString: string) {
        return new Date(dateString).toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
            month: "short",
            day: "numeric"
        });
    }
</script>

<div class="space-y-4">
    <div class="flex items-center justify-between">
        <h3 class="font-medium text-resin-charcoal flex items-center gap-2">
            <Play size={16} strokeWidth={1.5} class="text-resin-muted" />
            Group focus sessions
        </h3>
        <button
            onclick={() => (showCreateForm = !showCreateForm)}
            class="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-resin-charcoal rounded-lg hover:bg-resin-forest transition-colors"
        >
            <Plus size={16} strokeWidth={1.5} /> New session
        </button>
    </div>

    {#if showCreateForm}
        <div class="p-4 bg-resin-paper rounded-xl border border-resin-charcoal/8 space-y-3">
            <input
                type="text"
                placeholder="Session title"
                bind:value={sessionTitle}
                class="w-full px-3 py-2 text-sm rounded-lg border border-resin-charcoal/8 bg-white focus:outline-none focus:border-resin-amber/40"
            />
            <input
                type="datetime-local"
                bind:value={sessionStartTime}
                class="w-full px-3 py-2 text-sm rounded-lg border border-resin-charcoal/8 bg-white focus:outline-none focus:border-resin-amber/40"
            />
            <select
                bind:value={sessionDuration}
                class="w-full px-3 py-2 text-sm rounded-lg border border-resin-charcoal/8 bg-white focus:outline-none focus:border-resin-amber/40"
            >
                <option value="25">25 minutes (Pomodoro)</option>
                <option value="45">45 minutes</option>
                <option value="60">1 hour</option>
                <option value="90">1.5 hours</option>
                <option value="120">2 hours</option>
            </select>
            <div class="flex gap-2">
                <button
                    onclick={createSession}
                    disabled={loading}
                    class="flex-1 px-3 py-2 text-xs font-medium bg-resin-charcoal text-white rounded-lg hover:bg-resin-forest disabled:opacity-50 transition-colors"
                >
                    {loading ? "Creating…" : "Create session"}
                </button>
                <button
                    onclick={() => (showCreateForm = false)}
                    class="flex-1 px-3 py-2 text-xs font-medium border border-resin-charcoal/8 rounded-lg hover:bg-resin-raised transition-colors"
                >
                    Cancel
                </button>
            </div>
        </div>
    {/if}

    {#if sessions.length > 0}
        <div class="space-y-2">
            {#each sessions as session (session.id)}
                <div class="p-3 bg-resin-paper rounded-lg border border-resin-charcoal/8 hover:border-resin-charcoal/16 transition-colors">
                    <div class="flex items-start justify-between gap-3">
                        <div class="flex-1 min-w-0">
                            <h4 class="font-medium text-sm text-resin-charcoal">{session.title}</h4>
                            <div class="flex items-center gap-4 mt-1.5 text-xs tabular-nums text-resin-muted">
                                <span class="flex items-center gap-1">
                                    <Clock size={16} strokeWidth={1.5} />
                                    {formatTime(session.start_time)}
                                </span>
                                <span>{session.duration_minutes} min</span>
                                <span class="flex items-center gap-1">
                                    <Users size={16} strokeWidth={1.5} />
                                    {participants[session.id]?.length || 0} joined
                                </span>
                            </div>
                        </div>
                        <button
                            onclick={() => {
                                if (userSessions[session.id]) {
                                    leaveSession(session.id);
                                } else {
                                    joinSession(session.id);
                                }
                            }}
                            class="px-3 py-1.5 text-xs font-medium rounded-lg transition-colors {userSessions[session.id]
                                ? 'bg-resin-raised text-resin-secondary hover:bg-resin-error/8 hover:text-resin-error'
                                : 'bg-resin-charcoal text-white hover:bg-resin-forest'}"
                        >
                            {userSessions[session.id] ? "Leave" : "Join"}
                        </button>
                    </div>
                </div>
            {/each}
        </div>
    {:else}
        <p class="text-xs text-resin-muted py-4 text-center">
            No upcoming sessions. Create one to get started.
        </p>
    {/if}
</div>
