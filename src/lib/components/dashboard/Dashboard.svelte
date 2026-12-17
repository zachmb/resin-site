<script lang="ts">
    import { onMount } from "svelte";
    import { fade } from "svelte/transition";
    import { enhance } from "$app/forms";
    import { goto, invalidateAll } from "$app/navigation";
    import { createSupabaseClient } from "$lib/db/client";
    import ResinShieldCard from "$lib/components/focus/ResinShieldCard.svelte";
    import {
        ArrowRight,
        BatteryLow,
        CalendarDays,
        Check,
        ChevronRight,
        CloudRain,
        Flame,
        Leaf,
        LoaderCircle,
        Pencil,
        Plus,
        Star,
        X,
        Zap,
    } from "lucide-svelte";

    let {
        session = null,
        profile,
        recentNotes = [],
        todayTasks = [],
        weeklyStats = null,
        automations = [],
        isNewUser = false,
        groups = [],
        burnoutRisk = false,
    } = $props<{
        session?: any;
        profile: any;
        recentNotes: any[];
        todayTasks: any[];
        weeklyStats: any;
        automations: any[];
        isNewUser?: boolean;
        groups?: any[];
        burnoutRisk?: boolean;
    }>();

    let composeText = $state("");
    // Compose focus mode: once the user starts typing a thought, the composer
    // rises to the top and the surrounding dashboard clears out for more room.
    let composeActive = $derived(composeText.trim().length > 0);
    let mainEl = $state<HTMLElement>();
    let prevComposeActive = false;
    const COLLAPSE_TRANSITION =
        "max-height 0.4s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s cubic-bezier(0.22, 1, 0.36, 1), margin 0.4s cubic-bezier(0.22, 1, 0.36, 1), transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)";

    // Animate the surrounding dashboard (tasks, timeline, banners) out of the way
    // as the user starts composing, then smoothly restore it if they clear the box.
    // Measures each block's real height so the collapse/expand is smooth and the
    // normal (non-composing) render is left completely untouched.
    $effect(() => {
        const active = composeActive;
        const root = mainEl;
        if (!root) return;
        if (active === prevComposeActive) return;
        prevComposeActive = active;

        const reduceMotion =
            typeof window !== "undefined" &&
            window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

        const items = Array.from(
            root.querySelectorAll<HTMLElement>(".compose-collapse"),
        );
        for (const item of items) {
            const el = item as HTMLElement & { __restoreTimer?: number };
            // Cancel any pending restore so a re-collapse can't be undone mid-flight.
            if (el.__restoreTimer) {
                clearTimeout(el.__restoreTimer);
                el.__restoreTimer = undefined;
            }
            item.style.transition = reduceMotion ? "none" : COLLAPSE_TRANSITION;
            if (active) {
                item.style.overflow = "hidden";
                item.style.maxHeight = item.scrollHeight + "px";
                void item.offsetHeight; // lock current height before collapsing
                item.style.maxHeight = "0px";
                item.style.opacity = "0";
                item.style.marginTop = "0px";
                item.style.marginBottom = "0px";
                item.style.transform = "translateY(-6px)";
                item.style.pointerEvents = "none";
            } else {
                item.style.opacity = "";
                item.style.marginTop = "";
                item.style.marginBottom = "";
                item.style.transform = "";
                item.style.pointerEvents = "";
                // Drop all inline overrides so natural layout returns. Use a timed
                // clear (not transitionend) so it fires even when the block's height
                // didn't change and no transition event is emitted.
                const clear = () => {
                    item.style.maxHeight = "";
                    item.style.overflow = "";
                    item.style.transition = "";
                    el.__restoreTimer = undefined;
                };
                if (reduceMotion) {
                    clear();
                } else {
                    item.style.maxHeight = item.scrollHeight + "px";
                    el.__restoreTimer = window.setTimeout(clear, 520);
                }
            }
        }
    });
    let showAddAutomation = $state(false);
    let autoTitle = $state("");
    let autoTime = $state("");
    let autoDuration = $state("25");
    let savingNote = $state(false);
    let savingAmber = $state(false);
    let successNote = $state(false);
    let successAmber = $state(false);
    let navigatingToAmber = $state(false);
    let startingFocus = $state(false);
    const NOTE_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    let autoDays = $state<Record<string, boolean>>({
        Mon: false,
        Tue: false,
        Wed: false,
        Thu: false,
        Fri: false,
        Sat: false,
        Sun: false,
    });

    // Focus goal tracking
    let weeklyFocusGoal = $state<number>(300); // Default 5 hours in minutes
    let showGoalEditor = $state(false);
    let editGoalValue = $state("300");

    // Profile sync state
    let syncedProfile = $state<any>(null);

    // Onboarding banner
    // `localStorage` isn't reactive, so a `$derived(...)` won't update when the user dismisses.
    // Use state and flip it immediately on X.
    let showBanner = $state(false);

    // AI Activation state (from extension)
    let aiStatus = $state<'idle' | 'scheduling' | 'success' | 'error'>('idle');
    let aiMessage = $state("");

    onMount(() => {
        // Try to load from localStorage first (fastest), fallback to server data
        const cachedProfile = localStorage.getItem('resin_profile');
        if (cachedProfile) {
            try {
                const parsedProfile = JSON.parse(cachedProfile);
                if (parsedProfile?.id === profile?.id) {
                    syncedProfile = parsedProfile;
                } else {
                    localStorage.removeItem('resin_profile');
                    syncedProfile = profile;
                }
            } catch {
                localStorage.removeItem('resin_profile');
                syncedProfile = profile; // Fallback if cache is corrupted
            }
        } else {
            syncedProfile = profile;
        }

        // Load weekly focus goal from localStorage
        const savedGoal = localStorage.getItem('weeklyFocusGoal');
        if (savedGoal) {
            weeklyFocusGoal = parseInt(savedGoal);
            editGoalValue = savedGoal;
        }

        showBanner = isNewUser && !localStorage.getItem('resin_onboarded');

        // Subscribe to real-time profile updates (for iOS sync)
        const supabase = createSupabaseClient();
        let pollInterval: ReturnType<typeof setInterval> | null = null;

        // Immediate background refresh on page load (non-blocking)
        const refreshProfileImmediately = async () => {
            if (supabase && profile?.id) {
                try {
                    const { data, error } = await supabase
                        .from('profiles')
                        .select('id, total_stones, current_streak, updated_at')
                        .eq('id', profile.id)
                        .single();

                    if (!error && data) {
                        // Update only if values actually changed
                        if (data.total_stones !== syncedProfile?.total_stones ||
                            data.current_streak !== syncedProfile?.current_streak) {
                            syncedProfile = { ...syncedProfile, ...data };
                            // Cache the fresh data for next visit
                            localStorage.setItem('resin_profile', JSON.stringify(syncedProfile));
                        }
                    }
                } catch (err) {
                    // Silent error, we already have cached data
                }
            }
        };

        // Fire immediate background refresh (doesn't block page load)
        refreshProfileImmediately();

        // Fallback: periodically refresh profile for stones/streak sync (every 30 seconds)
        const setupPolling = () => {
            pollInterval = setInterval(async () => {
                if (supabase && profile?.id) {
                    try {
                        const { data, error } = await supabase
                            .from('profiles')
                            .select('id, total_stones, current_streak, updated_at')
                            .eq('id', profile.id)
                            .single();

                        if (!error && data) {
                            // Only update if values changed
                            if (data.total_stones !== syncedProfile?.total_stones ||
                                data.current_streak !== syncedProfile?.current_streak) {
                                syncedProfile = { ...syncedProfile, ...data };
                                // Cache the fresh data
                                localStorage.setItem('resin_profile', JSON.stringify(syncedProfile));
                            }
                        }
                    } catch (err) {
                        // Silent error, polling is a fallback
                    }
                }
            }, 30000); // Poll every 30 seconds
        };

        if (supabase && profile?.id) {
            // Set up real-time subscription
            const subscription = supabase
                .channel(`profiles:${profile.id}`)
                .on(
                    'postgres_changes',
                    {
                        event: 'UPDATE',
                        schema: 'public',
                        table: 'profiles',
                        filter: `id=eq.${profile.id}`
                    },
                    (payload) => {
                        // Update profile data when iOS syncs (stones, streak, etc)
                        if (payload.new?.id === profile?.id) {
                            syncedProfile = payload.new;
                            // Cache the fresh data
                            localStorage.setItem('resin_profile', JSON.stringify(payload.new));
                        }
                    }
                )
                .subscribe((status) => {
                    if (status === 'SUBSCRIBED') {
                        console.log('[Dashboard] Real-time sync connected');
                    }
                });

            // Set up polling as fallback
            setupPolling();

            // Real-time AI Activation Listeners (from extension content script)
            const handleAIStarted = (e: any) => {
                aiStatus = 'scheduling';
                aiMessage = "Scheduling your focus plan…";
            };

            const handleAISuccess = async (e: any) => {
                aiStatus = 'success';
                aiMessage = "Your plan is ready";
                
                // Refresh data to show new plan
                await invalidateAll();
                
                // Clear success message after 5 seconds
                setTimeout(() => {
                    if (aiStatus === 'success') aiStatus = 'idle';
                }, 5000);
            };

            const handleAIError = (e: any) => {
                aiStatus = 'error';
                const raw = e.detail?.error;
                // Only show short, human messages; never surface raw codes/JSON/stack text.
                const looksTechnical = !raw || raw.length > 120 || /[{}<>]|https?:\/\/|status\s*\d|Error:/i.test(raw);
                aiMessage = looksTechnical
                    ? "Couldn't schedule this right now — your note is saved, try again."
                    : raw;
                
                // Clear error message after 8 seconds
                setTimeout(() => {
                    if (aiStatus === 'error') aiStatus = 'idle';
                }, 8000);
            };

            window.addEventListener('resin:ai_started', handleAIStarted);
            window.addEventListener('resin:ai_success', handleAISuccess);
            window.addEventListener('resin:ai_error', handleAIError);

            return () => {
                supabase.removeChannel(subscription);
                if (pollInterval) clearInterval(pollInterval);
                window.removeEventListener('resin:ai_started', handleAIStarted);
                window.removeEventListener('resin:ai_success', handleAISuccess);
                window.removeEventListener('resin:ai_error', handleAIError);
            };
        }
    });

    const dismissBanner = async () => {
        localStorage.setItem('resin_onboarded', '1');
        showBanner = false;
        // Mark as onboarded in database
        try {
            await fetch('?/markWebOnboarded', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
            });
        } catch {
            console.error('Failed to mark web onboarded');
        }
    };

    const focusFirstThought = () => {
        const composer = document.getElementById('first-thought-composer') as HTMLTextAreaElement | null;
        composer?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        window.setTimeout(() => composer?.focus(), 450);
    };

    const formatTime = (dateString: string) => {
        return new Date(dateString).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    const formatDate = (date: Date) => {
        return date.toLocaleDateString("en-US", {
            weekday: "long",
            month: "short",
            day: "numeric",
        });
    };

    const feelingIcons: Record<string, typeof Zap> = {
        "Flow State": Zap,
        Proud: Star,
        Relieved: Leaf,
        Energized: Flame,
        Drained: BatteryLow,
        Frustrated: CloudRain,
    };

    let today = new Date();

    function heatLevel(minutes: number): number {
        if (minutes === 0) return 0;
        if (minutes < 30) return 1;
        if (minutes < 60) return 2;
        if (minutes < 120) return 3;
        return 4;
    }

    // One hue, sequential: more focus = more amber. Empty days sit on the raised neutral.
    const heatColors = [
        "bg-[#EFE9DF]",
        "bg-resin-amber/20",
        "bg-resin-amber/40",
        "bg-resin-amber/65",
        "bg-resin-amber/90",
    ];

    const formatDaysOfWeek = (days: string): string => {
        if (!days) return "";
        const dayMap: Record<string, string> = {
            Mon: "Mon",
            Tue: "Tue",
            Wed: "Wed",
            Thu: "Thu",
            Fri: "Fri",
            Sat: "Sat",
            Sun: "Sun",
        };
        return days
            .split(",")
            .map((d) => dayMap[d.trim()] || d.trim())
            .join(", ");
    };

    const getDaysForSubmit = (): string => {
        return Object.entries(autoDays)
            .filter(([_, checked]) => checked)
            .map(([day]) => day)
            .join(",");
    };
</script>

<main
    bind:this={mainEl}
    class="w-full h-full min-h-screen pt-28 pb-32 px-4 sm:px-6 relative z-10 flex flex-col max-w-6xl mx-auto"
    class:is-composing={composeActive}
>
    <!-- AI status notification -->
    {#if aiStatus !== 'idle'}
        <div
            transition:fade={{ duration: 180 }}
            class="fixed top-24 left-1/2 -translate-x-1/2 z-[100] w-full max-w-md px-4 pointer-events-none"
        >
            <div class="pointer-events-auto flex items-center gap-4 rounded-2xl border p-4 shadow-[0_8px_24px_rgba(0,0,0,0.06)]
                {aiStatus === 'error' ? 'border-[#B4473C]/20 bg-[#FBF1EE]' : 'border-[rgba(37,35,31,0.08)] bg-[#FDFBF7]'}"
                role={aiStatus === 'error' ? 'alert' : 'status'}
                aria-live={aiStatus === 'error' ? 'assertive' : 'polite'}
            >
                {#if aiStatus === 'scheduling'}
                    <div class="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#EFE9DF] text-[#7B7266]">
                        <LoaderCircle size={18} strokeWidth={1.5} class="animate-spin" />
                    </div>
                {:else}
                    <div class="grid h-10 w-10 shrink-0 place-items-center rounded-lg
                        {aiStatus === 'success' ? 'bg-resin-forest/10 text-resin-forest' : 'bg-[#B4473C]/10 text-[#B4473C]'}"
                    >
                        {#if aiStatus === 'success'}
                            <Check size={18} strokeWidth={1.5} />
                        {:else}
                            <X size={18} strokeWidth={1.5} />
                        {/if}
                    </div>
                {/if}

                <div class="flex-1">
                    <p class="text-sm font-medium text-resin-charcoal">{aiMessage}</p>
                    {#if aiStatus === 'success'}
                        <a href="/amber" class="text-xs font-medium text-resin-forest hover:underline">View timeline</a>
                    {/if}
                </div>

                <button
                    onclick={() => aiStatus = 'idle'}
                    aria-label="Dismiss"
                    class="grid h-8 w-8 place-items-center rounded-lg text-[#7B7266] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#EFE9DF] hover:text-resin-charcoal"
                >
                    <X size={16} strokeWidth={1.5} />
                </button>
            </div>
        </div>
    {/if}

    <!-- Header -->
    <div
        class="compose-collapse flex flex-col md:flex-row md:items-end justify-between mb-10 gap-6"
    >
        <div>
            {#if !session}
            <h1 class="font-serif text-4xl font-normal text-resin-charcoal">
                Welcome to Resin
            </h1>
            {:else}
            <h1 class="font-serif text-4xl font-normal text-resin-charcoal">
                Dashboard
            </h1>
            {/if}
            <p class="mt-1 text-sm text-[#5E554A]">
                {formatDate(today)}
            </p>
        </div>

        <div class="flex items-end gap-6">
            <!-- Quick focus -->
            <div>
                <p class="mb-2 text-xs text-[#7B7266]">Quick focus</p>
                <button
                    onclick={async () => {
                        if (startingFocus) return;
                        startingFocus = true;
                        try {
                            const res = await fetch("/api/focus", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                    title: "Quick Focus Block",
                                    durationMinutes: 60,
                                }),
                            });
                            const data = await res.json();
                            if (data.status === "success") {
                                await goto("/focus");
                            }
                        } catch {
                            console.error("Failed to start focus session");
                        } finally {
                            startingFocus = false;
                        }
                    }}
                    disabled={startingFocus}
                    class="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-[10px] bg-resin-charcoal px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-resin-forest active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
                    title="Start a 1-hour focus block"
                >
                    {#if startingFocus}
                        <LoaderCircle size={16} strokeWidth={1.5} class="animate-spin" />
                        Starting…
                    {:else}
                        Start 1h
                    {/if}
                </button>
            </div>

            <div class="h-10 w-px bg-[rgba(37,35,31,0.08)]"></div>

            <a href="/rewards" class="group">
                <p class="mb-1 text-xs text-[#7B7266] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-resin-charcoal">
                    Stones
                </p>
                <p class="text-2xl font-medium tabular-nums text-resin-charcoal">
                    {syncedProfile?.total_stones || syncedProfile?.stones || 0}
                </p>
            </a>
            <div class="h-10 w-px bg-[rgba(37,35,31,0.08)]"></div>
            <a href="/rewards" class="group">
                <p class="mb-1 text-xs text-[#7B7266] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-resin-charcoal">
                    Streak
                </p>
                <p class="text-2xl font-medium tabular-nums text-resin-charcoal">
                    {syncedProfile?.current_streak || 0}d
                </p>
            </a>
            {#if weeklyStats?.avgRating > 0}
                <div class="h-10 w-px bg-[rgba(37,35,31,0.08)]"></div>
                <div>
                    <p class="mb-1 text-xs text-[#7B7266]">
                        Avg rating
                    </p>
                    <p class="text-2xl font-medium tabular-nums text-resin-charcoal">
                        {weeklyStats.avgRating}/5
                    </p>
                </div>
            {/if}
        </div>
    </div>

    {#if showBanner}
        <section transition:fade={{ duration: 300 }} class="compose-collapse mb-8 overflow-hidden rounded-[20px] border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
            <div class="grid lg:grid-cols-[1.15fr_.85fr]">
                <div class="p-6 md:p-8">
                    <p class="mb-3 text-xs text-[#7B7266]">Your first minute</p>
                    <h2 class="max-w-xl font-serif text-3xl font-normal leading-tight text-resin-charcoal">
                        Start with the thought taking up the most space
                    </h2>
                    <p class="mt-3 max-w-xl text-sm leading-6 text-[#5E554A]">
                        Don’t organize anything yet. Capture the messy version, then Resin will help turn it into a next move.
                    </p>
                    <div class="mt-6 flex flex-wrap items-center gap-3">
                        <button type="button" onclick={focusFirstThought} class="inline-flex h-11 items-center gap-2 rounded-[10px] bg-resin-charcoal px-5 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-resin-forest active:scale-[0.98]">
                            Capture my first thought
                            <ArrowRight size={16} strokeWidth={1.5} />
                        </button>
                        <button type="button" onclick={dismissBanner} class="h-11 rounded-[10px] px-3 text-sm text-[#5E554A] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-resin-charcoal">
                            I know my way around
                        </button>
                    </div>
                </div>
                <div class="border-t border-[rgba(37,35,31,0.08)] bg-[#EFE9DF]/60 p-6 md:p-8 lg:border-l lg:border-t-0">
                    <p class="text-xs text-[#7B7266]">One calm loop</p>
                    <div class="mt-4 grid gap-4">
                        <div class="flex items-center gap-3"><span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#FDFBF7] text-xs font-medium tabular-nums text-resin-charcoal">1</span><div><strong class="block text-sm font-medium text-resin-charcoal">Capture</strong><small class="text-xs text-[#5E554A]">Write the unsorted thought</small></div></div>
                        <div class="flex items-center gap-3"><span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#FDFBF7] text-xs font-medium tabular-nums text-resin-charcoal">2</span><div><strong class="block text-sm font-medium text-resin-charcoal">Shape</strong><small class="text-xs text-[#5E554A]">Turn it into clear steps</small></div></div>
                        <div class="flex items-center gap-3"><span class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#FDFBF7] text-xs font-medium tabular-nums text-resin-charcoal">3</span><div><strong class="block text-sm font-medium text-resin-charcoal">Begin</strong><small class="text-xs text-[#5E554A]">Protect one focused block</small></div></div>
                    </div>
                </div>
            </div>
        </section>
    {/if}

    <!-- Quick compose -->
    <section class="compose-shell mb-8">
        <div
            class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
        >
            <textarea
                id="first-thought-composer"
                bind:value={composeText}
                class:compose-tall={composeActive}
                placeholder="New note"
                class="w-full resize-none rounded-[10px] border border-[rgba(37,35,31,0.08)] bg-[#F5F0E8]/60 p-4 text-resin-charcoal placeholder-[#7B7266] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-resin-forest/40 focus:outline-none focus:ring-2 focus:ring-resin-forest/15"
                rows="3"
            ></textarea>
            <div class="flex items-center justify-end gap-3 mt-4">
                {#if composeText.trim()}
                    <button
                        type="button"
                        disabled={savingNote}
                        onclick={async () => {
                            if (savingNote) return;
                            savingNote = true;
                            const content = composeText;
                            try {
                                const formData = new FormData();
                                formData.append('content', content);

                                const res = await fetch('/?/quickNote', {
                                    method: 'POST',
                                    body: formData
                                });

                                if (!res.ok) {
                                    throw new Error('Quick note save failed');
                                }

                                const result = await res.json();
                                if (typeof result.noteId !== 'string' || !NOTE_ID_RE.test(result.noteId)) {
                                    throw new Error('Quick note response was invalid');
                                }

                                localStorage.removeItem('resin_cache_notes_data');
                                localStorage.removeItem('resin_cache_amber_data');
                                await invalidateAll();
                                successNote = true;
                                composeText = "";
                                await goto(`/notes?id=${encodeURIComponent(result.noteId)}`);
                            } catch {
                                console.error('Quick note save failed');
                            } finally {
                                successNote = false;
                                savingNote = false;
                            }
                        }}
                        class="inline-flex h-10 min-w-[120px] items-center justify-center gap-2 rounded-[10px] border border-[rgba(37,35,31,0.08)] bg-[#EFE9DF] px-5 text-sm font-medium text-resin-charcoal transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#E7E0D4] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-90"
                    >
                        {#if savingNote}
                            <LoaderCircle size={16} strokeWidth={1.5} class="animate-spin" />
                        {:else if successNote}
                            <Check size={16} strokeWidth={1.5} />
                        {/if}
                        {successNote ? "Saving…" : "Save note"}
                    </button>
                    <form
                        method="POST"
                        action="/?/quickSchedule"
                        use:enhance={() => {
                            savingAmber = true;
                            return async ({ result }) => {
                                if (result.type === "success") {
                                    successAmber = true;
                                    if (typeof window !== 'undefined') {
                                        localStorage.removeItem('resin_cache_notes_data');
                                        localStorage.removeItem('resin_cache_amber_data');
                                    }
                                    await invalidateAll();
                                    setTimeout(() => {
                                        savingAmber = false;
                                        successAmber = false;
                                        composeText = "";
                                        const data = result.type === 'success' ? result.data : null;
                                        const redirectTo =
                                            typeof (data as any)?.redirectTo === 'string'
                                                ? (data as any).redirectTo
                                                : "/amber";
                                        goto(redirectTo);
                                    }, 800);
                                } else {
                                    savingAmber = false;
                                }
                            };
                        }}
                    >
                        <input
                            type="hidden"
                            name="content"
                            value={composeText}
                        />
                        <button
                            type="submit"
                            disabled={savingAmber}
                            class="inline-flex h-10 min-w-[160px] items-center justify-center gap-2 rounded-[10px] bg-resin-amber px-5 text-sm font-medium text-resin-charcoal transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#BC7539] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-90"
                        >
                            {#if savingAmber}
                                <LoaderCircle size={16} strokeWidth={1.5} class="animate-spin" />
                            {:else if successAmber}
                                <Check size={16} strokeWidth={1.5} />
                            {/if}
                            {successAmber
                                ? "Scheduling…"
                                : "Schedule in Amber"}
                        </button>
                    </form>
                {:else}
                    <a
                        href="/notes"
                        class="inline-flex h-10 items-center justify-center rounded-[10px] border border-[rgba(37,35,31,0.08)] bg-[#EFE9DF] px-5 text-sm font-medium text-resin-charcoal transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#E7E0D4] active:scale-[0.98]"
                    >
                        Save note
                    </a>
                    <button
                        onclick={async () => {
                            navigatingToAmber = true;
                            // Show loading state for 300ms then navigate
                            await new Promise(resolve => setTimeout(resolve, 300));
                            goto('/amber');
                        }}
                        disabled={navigatingToAmber}
                        class="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] bg-resin-amber px-5 text-sm font-medium text-resin-charcoal transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#BC7539] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-90"
                    >
                        {#if navigatingToAmber}
                            <LoaderCircle size={16} strokeWidth={1.5} class="animate-spin" />
                            Preparing…
                        {:else}
                            Schedule in Amber
                        {/if}
                    </button>
                {/if}
            </div>
        </div>
    </section>

    <!-- Weekly activity heatmap -->
    {#if weeklyStats}
        <section class="compose-collapse mb-8">
            <div
                class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
            >
                <div class="mb-6 flex items-baseline justify-between gap-4">
                    <h3 class="text-lg font-medium text-resin-charcoal">
                        This week
                    </h3>
                    <div class="flex items-center gap-4 text-xs tabular-nums text-[#7B7266]">
                        <span>{weeklyStats.totalFocusMinutes}m focused</span>
                        <span>{weeklyStats.totalSessions} sessions</span>
                    </div>
                </div>

                <!-- Focus goal -->
                <div class="mb-6 rounded-xl bg-[#EFE9DF]/60 p-4">
                    <div class="mb-2 flex items-center justify-between">
                        <span class="text-sm font-medium text-resin-charcoal">Weekly focus goal</span>
                        <button
                            onclick={() => showGoalEditor = !showGoalEditor}
                            class="inline-flex h-8 items-center gap-2 rounded-lg px-2 text-xs font-medium text-[#5E554A] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#EFE9DF] hover:text-resin-charcoal"
                        >
                            {#if showGoalEditor}
                                Done
                            {:else}
                                <Pencil size={16} strokeWidth={1.5} />
                                Edit
                            {/if}
                        </button>
                    </div>

                    {#if showGoalEditor}
                        <div class="mb-3 flex items-center gap-2">
                            <input
                                type="number"
                                bind:value={editGoalValue}
                                class="h-9 flex-1 rounded-lg border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] px-3 text-sm tabular-nums focus:border-resin-forest/40 focus:outline-none"
                                min="0"
                                max="1440"
                            />
                            <span class="px-2 text-xs text-[#5E554A]">minutes</span>
                            <button
                                onclick={() => {
                                    weeklyFocusGoal = parseInt(editGoalValue) || 300;
                                    showGoalEditor = false;
                                    localStorage.setItem('weeklyFocusGoal', weeklyFocusGoal.toString());
                                }}
                                class="h-9 rounded-lg bg-resin-charcoal px-4 text-xs font-medium text-white transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-resin-forest"
                            >
                                Save
                            </button>
                        </div>
                    {/if}

                    <div class="space-y-2">
                        <div class="flex items-baseline justify-between">
                            <span class="text-sm font-medium tabular-nums text-resin-charcoal">{weeklyStats.totalFocusMinutes} / {weeklyFocusGoal} min</span>
                            <span class="text-xs tabular-nums text-[#7B7266]">{Math.round((weeklyStats.totalFocusMinutes / weeklyFocusGoal) * 100)}%</span>
                        </div>
                        <div class="h-2 w-full overflow-hidden rounded-full bg-[rgba(37,35,31,0.08)]">
                            <div
                                class="h-2 rounded-full bg-resin-amber"
                                style="width: {Math.min((weeklyStats.totalFocusMinutes / weeklyFocusGoal) * 100, 100)}%"
                            ></div>
                        </div>
                        {#if weeklyStats.totalFocusMinutes >= weeklyFocusGoal}
                            <p class="text-xs font-medium text-resin-forest">Goal reached this week</p>
                        {:else}
                            <p class="text-xs tabular-nums text-[#7B7266]">{weeklyFocusGoal - weeklyStats.totalFocusMinutes}m to reach your goal</p>
                        {/if}
                    </div>
                </div>

                <div class="grid grid-cols-7 gap-2 sm:gap-3">
                    {#each weeklyStats.heatmap as day}
                        <div class="flex flex-col items-center gap-2">
                            <span class="text-xs text-[#7B7266]">{day.day}</span>
                            <div
                                class="flex aspect-square w-full cursor-default items-center justify-center rounded-lg {heatColors[
                                    heatLevel(day.focusMinutes)
                                ]}"
                                title="{day.focusMinutes}m focused, {day.sessions} session(s)"
                            >
                                {#if day.focusMinutes > 0}
                                    <span
                                        class="text-xs font-medium tabular-nums sm:text-sm {heatLevel(
                                            day.focusMinutes,
                                        ) >= 3
                                            ? 'text-resin-charcoal'
                                            : 'text-[#5E554A]'}"
                                        >{day.focusMinutes}m</span
                                    >
                                {/if}
                            </div>
                            <span class="text-[11px] tabular-nums text-[#7B7266]"
                                >{day.sessions}
                                {day.sessions === 1 ? "plan" : "plans"}</span
                            >
                        </div>
                    {/each}
                </div>
            </div>
        </section>
    {/if}

    <!-- Burnout risk banner -->
    {#if burnoutRisk}
        <section
            class="compose-collapse mb-8 rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#EFE9DF]/60 p-4"
            transition:fade={{ duration: 300 }}
        >
            <div class="flex items-center gap-3">
                <Leaf size={18} strokeWidth={1.5} class="shrink-0 text-[#5E554A]" />
                <div class="flex-1">
                    <p class="text-sm font-medium text-resin-charcoal">
                        You've been feeling drained lately
                    </p>
                    <p class="mt-1 text-xs text-[#5E554A]">
                        Consider a lighter focus session today
                    </p>
                </div>
            </div>
        </section>
    {/if}

    <div class="compose-collapse grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Left: focus, taste, timeline -->
        <div class="lg:col-span-7 space-y-6">
            <ResinShieldCard extensionInstalled={profile?.extension_enabled === true} />

            <!-- Focus groups -->
            {#if groups && groups.length > 0}
                <section
                    class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                >
                    <div class="mb-4 flex items-baseline justify-between gap-4">
                        <div>
                            <h3 class="text-lg font-medium text-resin-charcoal">
                                Your groups
                            </h3>
                            <p class="text-xs text-[#7B7266]">
                                Focus with others
                            </p>
                        </div>
                        <a
                            href="/groups"
                            class="text-sm font-medium text-[#5E554A] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-resin-charcoal"
                        >
                            View all
                        </a>
                    </div>

                    <div class="space-y-1">
                        {#each groups.slice(0, 3) as group}
                            <a
                                href="/groups/{group.id}"
                                class="flex items-center justify-between rounded-lg px-3 py-2 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#EFE9DF]"
                            >
                                <div>
                                    <p class="text-sm font-medium text-resin-charcoal">
                                        {group.name}
                                    </p>
                                    <p class="text-xs text-[#7B7266]">
                                        {group.userRole}
                                    </p>
                                </div>
                                <ChevronRight size={16} strokeWidth={1.5} class="text-[#7B7266]" />
                            </a>
                        {/each}
                    </div>
                </section>
            {/if}

            <!-- Taste insights -->
            {#if weeklyStats && (weeklyStats.topFeeling || weeklyStats.enjoyedThings.length > 0)}
                <section
                    class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                >
                    <div class="mb-4">
                        <h3 class="text-lg font-medium text-resin-charcoal">
                            Taste profile
                        </h3>
                        <p class="text-xs text-[#7B7266]">
                            What energizes you
                        </p>
                    </div>

                    {#if weeklyStats.topFeeling}
                        {@const FeelingIcon = feelingIcons[weeklyStats.topFeeling]}
                        <div class="mb-4 flex items-center gap-3 rounded-lg bg-[#EFE9DF]/60 p-4">
                            {#if FeelingIcon}
                                <FeelingIcon size={18} strokeWidth={1.5} class="shrink-0 text-[#5E554A]" />
                            {/if}
                            <div>
                                <p class="text-xs text-[#7B7266]">
                                    Most common feeling after sessions
                                </p>
                                <p class="text-lg font-medium text-resin-charcoal">
                                    {weeklyStats.topFeeling}
                                </p>
                            </div>
                        </div>
                    {/if}

                    {#if Object.keys(weeklyStats.feelingCounts).length > 1}
                        <div class="mb-4 flex flex-wrap gap-2">
                            {#each Object.entries(weeklyStats.feelingCounts) as [feeling, count]}
                                <div
                                    class="flex items-center gap-2 rounded-lg border border-[rgba(37,35,31,0.08)] px-3 py-1"
                                >
                                    <span class="text-xs font-medium text-[#5E554A]">{feeling}</span>
                                    <span class="text-xs tabular-nums text-[#7B7266]">{count}</span>
                                </div>
                            {/each}
                        </div>
                    {/if}

                    {#if weeklyStats.enjoyedThings.length > 0}
                        <div>
                            <p class="mb-2 text-xs text-[#7B7266]">
                                Things you've enjoyed
                            </p>
                            <ul class="space-y-2">
                                {#each weeklyStats.enjoyedThings as thing}
                                    <li class="border-l-2 border-[rgba(37,35,31,0.08)] pl-3 text-sm text-[#5E554A]">
                                        “{thing}”
                                    </li>
                                {/each}
                            </ul>
                        </div>
                    {/if}
                </section>
            {/if}

            <!-- Timeline -->
            <section
                class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
            >
                <div class="mb-6 flex items-baseline justify-between gap-4">
                    <h3 class="text-lg font-medium text-resin-charcoal">
                        Today's timeline
                    </h3>
                    <span class="text-xs tabular-nums text-[#7B7266]"
                        >{todayTasks.length} {todayTasks.length === 1 ? "event" : "events"}</span
                    >
                </div>

                {#if todayTasks.length > 0}
                    <div
                        class="relative before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-[rgba(37,35,31,0.08)]"
                    >
                        {#each todayTasks as task}
                            <a
                                href={task.session_id ? `/amber?sessionId=${task.session_id}` : '/amber'}
                                class="group relative block pb-6 pl-10 last:pb-0"
                            >
                                <div
                                    class="absolute left-0 top-1 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7]"
                                >
                                    <div
                                        class="h-2 w-2 rounded-full {task.requires_focus
                                            ? 'bg-resin-forest'
                                            : 'bg-[#7B7266]/40'}"
                                    ></div>
                                </div>
                                <div
                                    class="flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                >
                                    <div>
                                        <p class="mb-1 text-xs tabular-nums text-[#7B7266]">
                                            {formatTime(task.start_time)} – {formatTime(
                                                task.end_time,
                                            )}
                                        </p>
                                        <h4
                                            class="font-medium text-resin-charcoal transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-resin-forest"
                                        >
                                            {task.title}
                                        </h4>
                                    </div>
                                    {#if task.requires_focus}
                                        <span
                                            class="inline-flex items-center rounded-md bg-resin-forest/10 px-2 py-0.5 text-xs font-medium text-resin-forest"
                                            >Shield on</span
                                        >
                                    {/if}
                                </div>
                                {#if task.description}
                                    <p
                                        class="mt-2 line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-[#5E554A]"
                                    >
                                        {task.description}
                                    </p>
                                {/if}
                            </a>
                        {/each}
                    </div>
                {:else}
                    <div class="py-12 text-center">
                        <div
                            class="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-[#EFE9DF] text-[#7B7266]"
                        >
                            <CalendarDays size={18} strokeWidth={1.5} />
                        </div>
                        <p class="font-medium text-resin-charcoal">
                            Nothing scheduled yet
                        </p>
                        <p class="mt-1 text-xs text-[#5E554A]">
                            Activate a note from the app to see your day take
                            shape
                        </p>
                    </div>
                {/if}
            </section>
        </div>

        <!-- Right: daily routines, quick stats, recent notes -->
        <div class="lg:col-span-5 space-y-6">
            <!-- Forest and rewards -->
            <a
                href="/rewards"
                class="group block rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[rgba(37,35,31,0.16)]"
            >
                <div class="mb-4 flex items-center justify-between">
                    <h3 class="text-lg font-medium text-resin-charcoal">
                        Forest and rewards
                    </h3>
                    <ChevronRight size={18} strokeWidth={1.5} class="text-[#7B7266] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-resin-charcoal" />
                </div>

                <div class="grid grid-cols-2 gap-3">
                    <div class="rounded-lg bg-[#EFE9DF]/60 p-4">
                        <p class="mb-1 text-xs text-[#7B7266]">Stones</p>
                        <p class="text-2xl font-medium tabular-nums text-resin-charcoal">
                            {syncedProfile?.total_stones || syncedProfile?.stones || 0}
                        </p>
                    </div>
                    <div class="rounded-lg bg-[#EFE9DF]/60 p-4">
                        <p class="mb-1 text-xs text-[#7B7266]">Streak</p>
                        <p class="text-2xl font-medium tabular-nums text-resin-charcoal">
                            {syncedProfile?.current_streak || 0}d
                        </p>
                    </div>
                    {#if weeklyStats?.avgRating > 0}
                        <div class="rounded-lg bg-[#EFE9DF]/60 p-4">
                            <p class="mb-1 text-xs text-[#7B7266]">
                                Avg rating
                            </p>
                            <p class="text-2xl font-medium tabular-nums text-resin-charcoal">
                                {weeklyStats.avgRating}/5
                            </p>
                        </div>
                    {/if}
                    <div class="rounded-lg bg-[#EFE9DF]/60 p-4">
                        <p class="mb-1 text-xs text-[#7B7266]">
                            This week
                        </p>
                        <p class="text-2xl font-medium tabular-nums text-resin-charcoal">
                            {weeklyStats?.totalFocusMinutes || 0}m
                        </p>
                    </div>
                </div>

                <p class="mt-4 text-xs font-medium text-resin-forest">
                    View your forest
                </p>
            </a>

            <!-- Daily routines -->
            <section
                class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
            >
                <div class="mb-4 flex items-center justify-between">
                    <h3 class="text-lg font-medium text-resin-charcoal">
                        Daily routines
                    </h3>
                </div>

                {#if automations.length > 0}
                    <div class="mb-4 space-y-2">
                        {#each automations as automation}
                            <div
                                class="flex items-center justify-between rounded-lg bg-[#EFE9DF]/60 px-4 py-3"
                            >
                                <div>
                                    <p class="text-sm font-medium text-resin-charcoal">
                                        {automation.title}
                                    </p>
                                    <p class="text-xs tabular-nums text-[#7B7266]">
                                        {automation.time} · {automation.duration_minutes}m
                                        · {formatDaysOfWeek(
                                            automation.days_of_week,
                                        )}
                                    </p>
                                </div>
                                <form
                                    method="POST"
                                    action="?/deleteAutomation"
                                    use:enhance={() => {
                                        return async ({ result }) => {
                                            if (result.type === 'success') {
                                                await invalidateAll();
                                            }
                                        };
                                    }}
                                    class="inline"
                                >
                                    <input
                                        type="hidden"
                                        name="automationId"
                                        value={automation.id}
                                    />
                                    <button
                                        type="submit"
                                        aria-label="Delete routine"
                                        class="grid h-8 w-8 place-items-center rounded-lg text-[#7B7266] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#B4473C]/10 hover:text-[#B4473C]"
                                    >
                                        <X size={16} strokeWidth={1.5} />
                                    </button>
                                </form>
                            </div>
                        {/each}
                    </div>
                {/if}

                <button
                    onclick={() => {
                        showAddAutomation = !showAddAutomation;
                    }}
                    class="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] text-sm font-medium text-[#5E554A] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#EFE9DF] hover:text-resin-charcoal"
                >
                    <Plus size={16} strokeWidth={1.5} />
                    Add routine
                </button>

                {#if showAddAutomation}
                    <form
                        method="POST"
                        action="?/createAutomation"
                        use:enhance={() => {
                            return async ({ result }) => {
                                if (result.type === 'success') {
                                    await invalidateAll();
                                    showAddAutomation = false;
                                    autoTitle = '';
                                    autoTime = '';
                                    autoDuration = '25';
                                    autoDays = {
                                        Mon: false,
                                        Tue: false,
                                        Wed: false,
                                        Thu: false,
                                        Fri: false,
                                        Sat: false,
                                        Sun: false,
                                    };
                                }
                            };
                        }}
                        onsubmit={(e) => {
                            const daysString = getDaysForSubmit();
                            if (!daysString) {
                                e.preventDefault();
                                alert("Select at least one day");
                                return;
                            }
                            const input = e.currentTarget.querySelector(
                                'input[name="daysOfWeek"]',
                            ) as HTMLInputElement;
                            if (input) input.value = daysString;
                        }}
                        class="mt-4 space-y-3 rounded-xl bg-[#EFE9DF]/60 p-4"
                    >
                        <input
                            type="text"
                            name="title"
                            placeholder="Routine name"
                            bind:value={autoTitle}
                            required
                            class="h-10 w-full rounded-lg border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] px-3 text-sm placeholder-[#7B7266] focus:border-resin-forest/40 focus:outline-none"
                        />
                        <input
                            type="time"
                            name="time"
                            bind:value={autoTime}
                            required
                            class="h-10 w-full rounded-lg border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] px-3 text-sm focus:border-resin-forest/40 focus:outline-none"
                        />
                        <select
                            name="duration"
                            bind:value={autoDuration}
                            class="h-10 w-full rounded-lg border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] px-3 text-sm focus:border-resin-forest/40 focus:outline-none"
                        >
                            <option value="15">15 minutes</option>
                            <option value="25">25 minutes</option>
                            <option value="45">45 minutes</option>
                            <option value="60">60 minutes</option>
                            <option value="90">90 minutes</option>
                        </select>
                        <div class="grid grid-cols-4 gap-2">
                            {#each Object.keys(autoDays) as day}
                                <label
                                    class="flex cursor-pointer items-center gap-2 text-xs text-[#5E554A]"
                                >
                                    <input
                                        type="checkbox"
                                        bind:checked={autoDays[day]}
                                        class="h-4 w-4 rounded accent-[#365744]"
                                    />
                                    {day}
                                </label>
                            {/each}
                        </div>
                        <input type="hidden" name="daysOfWeek" value="" />
                        <div class="flex gap-2">
                            <button
                                type="submit"
                                class="h-10 flex-1 rounded-[10px] bg-resin-charcoal px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-resin-forest active:scale-[0.98]"
                            >
                                Create
                            </button>
                            <button
                                type="button"
                                onclick={() => {
                                    showAddAutomation = false;
                                }}
                                class="h-10 flex-1 rounded-[10px] border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] px-4 text-sm font-medium text-resin-charcoal transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#EFE9DF]"
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                {/if}
            </section>

            {#if weeklyStats}
                <div class="grid grid-cols-2 gap-3">
                    <a
                        href="/rewards"
                        class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-5 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[rgba(37,35,31,0.16)]"
                    >
                        <p class="text-xs text-[#7B7266]">
                            Plans this week
                        </p>
                        <p class="mt-1 text-2xl font-medium tabular-nums text-resin-charcoal">
                            {weeklyStats.scheduledPlans}
                        </p>
                    </a>
                    <a
                        href="/rewards"
                        class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-5 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[rgba(37,35,31,0.16)]"
                    >
                        <p class="text-xs text-[#7B7266]">
                            Focus time
                        </p>
                        <p class="mt-1 text-2xl font-medium tabular-nums text-resin-charcoal">
                            {Math.round(
                                (weeklyStats.totalFocusMinutes / 60) * 10,
                            ) / 10}h
                        </p>
                    </a>
                </div>
            {/if}

            <div class="flex items-baseline justify-between">
                <h3 class="text-lg font-medium text-resin-charcoal">
                    Recent notes
                </h3>
                <a
                    href="/notes"
                    class="text-sm font-medium text-[#5E554A] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-resin-charcoal"
                    >View all</a
                >
            </div>

            <div class="grid grid-cols-1 gap-3">
                {#each recentNotes as note}
                    <a
                        href="/notes?id={note.id}"
                        class="group rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-5 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[rgba(37,35,31,0.16)]"
                    >
                        <div class="mb-2 flex items-baseline justify-between">
                            <h4
                                class="truncate pr-4 font-medium text-resin-charcoal"
                            >
                                {note.display_title ||
                                    note.title ||
                                    "Untitled note"}
                            </h4>
                            <span class="whitespace-nowrap text-xs tabular-nums text-[#7B7266]">
                                {new Date(note.created_at).toLocaleDateString(
                                    [],
                                    { month: "short", day: "numeric" },
                                )}
                            </span>
                        </div>
                        <p
                            class="line-clamp-2 text-sm leading-relaxed text-[#5E554A]"
                        >
                            {note.raw_text || note.content || "…"}
                        </p>
                        <div class="mt-3 flex items-center gap-2">
                            {#if note.status === "scheduled"}
                                <span
                                    class="h-1.5 w-1.5 rounded-full bg-resin-forest"
                                ></span>
                                <span class="text-xs text-[#5E554A]">Active plan</span>
                            {:else}
                                <span
                                    class="h-1.5 w-1.5 rounded-full bg-[#7B7266]/40"
                                ></span>
                                <span class="text-xs text-[#7B7266]">Draft</span>
                            {/if}
                        </div>
                    </a>
                {/each}
            </div>
        </div>
    </div>
</main>

<style>
    :global {
        @keyframes spin {
            to {
                transform: rotate(360deg);
            }
        }

        @keyframes bounce {
            0%,
            100% {
                transform: translateY(0);
            }
            50% {
                transform: translateY(-4px);
            }
        }

        .animate-spin {
            animation: spin 1s linear infinite;
        }

        .animate-bounce {
            animation: bounce 0.6s ease-in-out;
        }
    }

    /* Composer grows to fill the space freed up when focus mode engages. */
    #first-thought-composer {
        transition: min-height 0.4s cubic-bezier(0.22, 1, 0.36, 1);
    }
    #first-thought-composer.compose-tall {
        min-height: min(62vh, 640px);
    }

    @media (prefers-reduced-motion: reduce) {
        #first-thought-composer {
            transition: none;
        }
    }
</style>
