<script lang="ts">
    import { Check, CalendarDays, History, Lock, NotebookPen, Timer, Map as MapIcon } from "lucide-svelte";
    import { fly } from "svelte/transition";
    import { cubicOut } from "svelte/easing";

    let { data } = $props();
    let profile = $derived(data.profile || {});
    let sessions = $derived(data.sessions || []);
    let totalFocusMinutes = $derived(data.totalFocusMinutes || 0);

    const dayStreak = $derived(profile.current_streak ?? 0);
    const longestStreak = $derived(profile.longest_streak ?? 0);
    const totalStones = $derived(profile.total_stones ?? 0);
    
    // Calculate focus hours
    const focusHours = $derived(Math.floor(totalFocusMinutes / 60));
    const focusMinutes = $derived(totalFocusMinutes % 60);

    // Fossil Rewards Catalogue
    type UnlockCondition = { type: 'always' } | { type: 'stones', amount: number } | { type: 'streak', days: number };
    
    interface FossilReward {
        id: string;
        displayName: string;
        flavour: string;
        unlock: UnlockCondition;
    }

    const fossilRewards: FossilReward[] = [
        { id: "fossil_footprint", displayName: "Dino Footprint", flavour: "Every journey starts with one step.", unlock: { type: 'always' } },
        { id: "fossil_trace", displayName: "Trace Fossil", flavour: "Proof you were here.", unlock: { type: 'stones', amount: 10 } },
        { id: "fossil_trilobite_flat", displayName: "Trilobite", flavour: "500 million years of persistence.", unlock: { type: 'stones', amount: 25 } },
        { id: "fossil_bone_rock", displayName: "Bone Fragment", flavour: "Fragments reveal the whole.", unlock: { type: 'stones', amount: 50 } },
        { id: "fossil_lizard_octagon", displayName: "Stone Lizard", flavour: "Sealed in stone. Perfectly preserved.", unlock: { type: 'stones', amount: 75 } },
        { id: "fossil_ammonite", displayName: "Ammonite", flavour: "A perfect spiral. A perfect system.", unlock: { type: 'stones', amount: 100 } },
        { id: "fossil_trilobite_outline", displayName: "Ancient Trilobite", flavour: "Rare and precise.", unlock: { type: 'stones', amount: 200 } },
        { id: "fossil_column_broken", displayName: "Broken Column", flavour: "Empires crumble. Habits endure.", unlock: { type: 'stones', amount: 300 } },
        { id: "fossil_ammonite_brush", displayName: "Excavation", flavour: "Patience uncovers everything.", unlock: { type: 'streak', days: 7 } },
        { id: "fossil_triceratops", displayName: "Triceratops Skull", flavour: "Three horns. Three weeks. Unbreakable.", unlock: { type: 'streak', days: 14 } },
        { id: "fossil_trex_rock", displayName: "T-Rex in Rock", flavour: "Buried for 65 million years. Unearthed today.", unlock: { type: 'streak', days: 21 } },
        { id: "fossil_trex_flat", displayName: "T-Rex Skull", flavour: "Apex. Every day.", unlock: { type: 'streak', days: 30 } },
        { id: "fossil_trex_cartoon", displayName: "Legendary T-Rex", flavour: "Only the most relentless survive.", unlock: { type: 'stones', amount: 500 } },
        { id: "fossil_dragonfly_amber", displayName: "Amber Dragonfly", flavour: "Frozen in time. A relic of discipline.", unlock: { type: 'stones', amount: 1000 } }
    ];

    function isUnlocked(reward: FossilReward): boolean {
        switch (reward.unlock.type) {
            case 'always': return true;
            case 'stones': return totalStones >= reward.unlock.amount;
            case 'streak': return longestStreak >= reward.unlock.days;
        }
    }

    function getUnlockLabel(reward: FossilReward): string {
        switch (reward.unlock.type) {
            case 'always': return "Started with this";
            case 'stones': return `Requires ${reward.unlock.amount} stones`;
            case 'streak': return `Requires ${reward.unlock.days}-day streak`;
        }
    }
</script>

<svelte:head>
    <title>Rewards | Resin</title>
</svelte:head>

<div class="min-h-screen bg-[#F5F0E8] font-sans pt-24 pb-20">
    <div class="max-w-5xl mx-auto px-6">
        <!-- Header -->
        <header class="mb-12" in:fly={{ y: 8, duration: 400, easing: cubicOut }}>
            <p class="text-sm text-[#7B7266] mb-2">Rewards</p>
            <h1 class="text-4xl md:text-5xl font-serif font-normal text-resin-charcoal mb-3 tracking-[-0.02em]">
                Stones, streaks and fossils
            </h1>
            <p class="text-base text-[#5E554A] max-w-2xl leading-relaxed">
                Each finished focus session or saved note earns a stone. Stones and streaks unlock fossils for your collection.
            </p>
        </header>

        <!-- Stats -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
            <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                <p class="text-sm text-[#5E554A] mb-2">Current streak</p>
                <p class="flex items-baseline gap-1">
                    <span class="text-3xl font-medium text-resin-charcoal tabular-nums leading-none">{dayStreak}</span>
                    <span class="text-sm text-[#7B7266]">days</span>
                </p>
            </div>

            <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                <p class="text-sm text-[#5E554A] mb-2">Longest streak</p>
                <p class="flex items-baseline gap-1">
                    <span class="text-3xl font-medium text-resin-charcoal tabular-nums leading-none">{longestStreak}</span>
                    <span class="text-sm text-[#7B7266]">days</span>
                </p>
            </div>

            <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                <p class="text-sm text-[#5E554A] mb-2">Stones earned</p>
                <p class="text-3xl font-medium text-[#9A5F2B] tabular-nums leading-none">{totalStones}</p>
            </div>

            <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                <p class="text-sm text-[#5E554A] mb-2">Total focus time</p>
                <p class="flex items-baseline gap-1">
                    <span class="text-3xl font-medium text-resin-charcoal tabular-nums leading-none">{focusHours}</span>
                    <span class="text-sm text-[#7B7266] mr-1">h</span>
                    <span class="text-3xl font-medium text-resin-charcoal tabular-nums leading-none">{focusMinutes}</span>
                    <span class="text-sm text-[#7B7266]">m</span>
                </p>
            </div>
        </div>

        <!-- Layout Split -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">

            <!-- Left Column: Streak & Tips -->
            <div class="space-y-6 lg:col-span-1">

                <!-- Streak Card -->
                <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                    <h3 class="text-base font-medium text-resin-charcoal mb-2">Your streak</h3>

                    {#if dayStreak > 0}
                        <p class="text-sm text-[#5E554A] leading-relaxed mb-5">
                            You have focused <span class="font-medium text-resin-charcoal tabular-nums">{dayStreak} days</span> in a row. Your longest run is <span class="tabular-nums">{longestStreak}</span> days.
                        </p>
                        <div class="w-full bg-[#EFE9DF] rounded-full h-1.5 mb-2 overflow-hidden">
                            <div class="bg-resin-amber h-full w-full rounded-full origin-left" style="transform: scaleX({Math.min(1, dayStreak / (longestStreak || 1))})"></div>
                        </div>
                        <p class="text-xs text-[#7B7266] text-right tabular-nums">
                            {longestStreak - dayStreak > 0 ? `${longestStreak - dayStreak} days to beat your record` : 'This is your longest streak'}
                        </p>
                    {:else}
                        <p class="text-sm text-[#5E554A] leading-relaxed">
                            Finish a focus session or save a note to earn your first stone and start a streak.
                        </p>
                    {/if}
                </div>

                <!-- Tips -->
                <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                    <h3 class="text-base font-medium text-resin-charcoal mb-4">Ways to earn stones</h3>
                    <ul class="space-y-4">
                        <li class="flex items-start gap-3">
                            <NotebookPen size={16} strokeWidth={1.5} class="text-[#7B7266] mt-0.5 flex-shrink-0" />
                            <div>
                                <h4 class="text-sm font-medium text-resin-charcoal">Brain dumps</h4>
                                <p class="text-xs text-[#5E554A] mt-1 leading-relaxed">Saving a note earns a stone.</p>
                            </div>
                        </li>
                        <li class="flex items-start gap-3">
                            <Timer size={16} strokeWidth={1.5} class="text-[#7B7266] mt-0.5 flex-shrink-0" />
                            <div>
                                <h4 class="text-sm font-medium text-resin-charcoal">Focus sessions</h4>
                                <p class="text-xs text-[#5E554A] mt-1 leading-relaxed">Finish a session without breaking it to earn a stone.</p>
                            </div>
                        </li>
                        <li class="flex items-start gap-3">
                            <MapIcon size={16} strokeWidth={1.5} class="text-[#7B7266] mt-0.5 flex-shrink-0" />
                            <div>
                                <h4 class="text-sm font-medium text-resin-charcoal">Mind map</h4>
                                <p class="text-xs text-[#5E554A] mt-1 leading-relaxed">Drag notes into the mind map to group related ideas.</p>
                            </div>
                        </li>
                    </ul>
                </div>
            </div>

            <!-- Right Column: Recent Sessions History -->
            <div class="lg:col-span-2 rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 md:p-8 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                <div class="flex items-center gap-2 mb-6 pb-4 border-b border-[rgba(37,35,31,0.08)]">
                    <History size={18} strokeWidth={1.5} class="text-[#7B7266]" />
                    <h2 class="text-lg font-medium text-resin-charcoal">Session history</h2>
                </div>

                {#if sessions.length > 0}
                    <div class="space-y-2">
                        {#each sessions.slice(0, 8) as session}
                            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] hover:bg-[#EFE9DF]/50 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]">
                                <div class="flex items-center gap-3">
                                    <div class="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 {session.status === 'completed' ? 'bg-resin-forest text-white' : 'bg-[#EFE9DF] text-[#7B7266]'}">
                                        {#if session.status === 'completed'}
                                            <Check size={16} strokeWidth={1.5} />
                                        {:else}
                                            <CalendarDays size={16} strokeWidth={1.5} />
                                        {/if}
                                    </div>
                                    <div>
                                        <h4 class="font-medium text-resin-charcoal text-sm leading-tight mb-1">
                                            {session.display_title || 'Untitled session'}
                                        </h4>
                                        <div class="flex items-center gap-3 text-xs text-[#7B7266] tabular-nums">
                                            <span>
                                                {new Date(session.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                            </span>
                                            <span>
                                                {Math.max(1, Math.round(
                                                    (new Date(session.amber_tasks?.[0]?.end_time || session.created_at).getTime() -
                                                        new Date(session.amber_tasks?.[0]?.start_time || session.created_at).getTime()) /
                                                        60000
                                                ))} min
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <span class="self-start sm:self-auto text-xs capitalize {session.status === 'completed' ? 'text-resin-forest' : 'text-[#7B7266]'}">
                                    {session.status}
                                </span>
                            </div>
                        {/each}
                    </div>
                {:else}
                    <div class="flex flex-col items-center justify-center py-16 px-6 text-center rounded-xl border border-dashed border-[rgba(37,35,31,0.12)]">
                        <History size={18} strokeWidth={1.5} class="text-[#7B7266] mb-3" />
                        <h3 class="text-base font-medium text-resin-charcoal mb-1">No sessions yet</h3>
                        <p class="text-sm text-[#5E554A] max-w-sm leading-relaxed">
                            Finished focus sessions will show up here.
                        </p>
                    </div>
                {/if}
            </div>
        </div>

        <!-- Section: Fossil Collection -->
        <div class="mt-12">
            <div class="flex items-end justify-between mb-6 gap-4">
                <div>
                    <h2 class="text-2xl font-serif font-normal text-resin-charcoal">Fossil collection</h2>
                    <p class="text-sm text-[#5E554A] mt-1">
                        Fossils unlock as your stone count and longest streak grow.
                    </p>
                </div>
                <p class="hidden sm:block text-sm text-[#5E554A] tabular-nums">
                    <span class="font-medium text-resin-charcoal">{fossilRewards.filter(r => isUnlocked(r)).length} of {fossilRewards.length}</span> unlocked
                </p>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {#each fossilRewards as fossil}
                    {@const unlocked = isUnlocked(fossil)}
                    <div class="relative rounded-2xl p-4 border bg-[#FDFBF7] shadow-[0_1px_2px_rgba(0,0,0,0.05)] {unlocked ? 'border-[rgba(37,35,31,0.08)]' : 'border-[rgba(37,35,31,0.06)]'}">
                        {#if !unlocked}
                            <div class="absolute top-3 right-3 z-10 text-[#7B7266]">
                                <Lock size={16} strokeWidth={1.5} />
                            </div>
                        {/if}

                        <div class="relative w-full aspect-square mb-3 flex items-center justify-center rounded-xl {unlocked ? 'bg-[#F3DFC7]/40' : 'bg-[#EFE9DF]/60'}">
                            <img
                                src="/images/fossils/{fossil.id}.png"
                                alt={fossil.displayName}
                                class="w-24 h-24 object-contain max-w-full {unlocked ? 'drop-shadow-[0_4px_6px_rgba(0,0,0,0.12)]' : 'grayscale opacity-30'}"
                            />
                        </div>

                        <div class="text-center">
                            <h3 class="font-medium text-sm mb-1 leading-tight {unlocked ? 'text-resin-charcoal' : 'text-[#7B7266]'}">{fossil.displayName}</h3>
                            <p class="text-xs text-[#5E554A] leading-snug">
                                {#if unlocked}
                                    {fossil.flavour}
                                {:else}
                                    {getUnlockLabel(fossil)}
                                {/if}
                            </p>
                        </div>
                    </div>
                {/each}
            </div>
        </div>
    </div>
</div>
