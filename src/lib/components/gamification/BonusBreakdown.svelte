<script lang="ts">
    import { fly } from 'svelte/transition';
    import { cubicOut } from 'svelte/easing';
    import { X } from 'lucide-svelte';
    import type { BonusLineItem } from '$lib/state/rewards';
    import { ACHIEVEMENT_DEFINITIONS } from '$lib/data/achievements';

    let {
        baseStones = 0,
        bonusBreakdown = [] as BonusLineItem[],
        forestHealthGain = 0,
        newAchievements = [] as string[],
        visible = false
    }: {
        baseStones: number;
        bonusBreakdown: BonusLineItem[];
        forestHealthGain: number;
        newAchievements: string[];
        visible?: boolean;
    } = $props();

    const getAchievementName = (id: string) => {
        return ACHIEVEMENT_DEFINITIONS.find((a) => a.id === id)?.name || id;
    };

    const totalStones = $derived(baseStones + bonusBreakdown.reduce((sum, b) => sum + b.stones, 0));
</script>

{#if visible}
    <div
        class="mb-12 max-w-2xl mx-auto"
        in:fly={{ y: 8, duration: 400, easing: cubicOut }}
        out:fly={{ y: 8, duration: 200, easing: cubicOut }}
    >
        <div class="relative rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
            <!-- Header -->
            <div class="mb-4 pb-4 border-b border-[rgba(37,35,31,0.08)]">
                <h3 class="text-base font-medium text-resin-charcoal">Session complete</h3>
            </div>

            <!-- Base stones -->
            <div class="space-y-2 mb-4">
                <div class="flex items-center justify-between text-sm">
                    <span class="text-[#5E554A]">Base session</span>
                    <span class="font-medium text-resin-charcoal tabular-nums">+{baseStones} stones</span>
                </div>

                <!-- Bonuses -->
                {#each bonusBreakdown as bonus}
                    <div class="flex items-center justify-between text-sm">
                        <span class="text-[#5E554A]">{bonus.label}</span>
                        <div class="text-right tabular-nums">
                            <span class="font-medium text-resin-charcoal">+{bonus.stones} stones</span>
                            {#if bonus.healthGain > 0}
                                <span class="text-xs text-[#7B7266] ml-2">+{bonus.healthGain}% health</span>
                            {/if}
                        </div>
                    </div>
                {/each}

                <!-- Forest health -->
                <div class="flex items-center justify-between text-sm">
                    <span class="text-[#5E554A]">Forest health</span>
                    <span class="font-medium text-resin-forest tabular-nums">+{forestHealthGain}%</span>
                </div>
            </div>

            <!-- Total -->
            <div class="flex items-center justify-between text-sm py-3 px-3 bg-[#EFE9DF] rounded-lg">
                <span class="font-medium text-resin-charcoal">Total earned</span>
                <span class="font-medium text-[#9A5F2B] tabular-nums">{totalStones} stones</span>
            </div>

            <!-- Achievements -->
            {#if newAchievements.length > 0}
                <div class="mt-4 pt-4 border-t border-[rgba(37,35,31,0.08)]">
                    <p class="text-xs text-[#7B7266] mb-2">Achievements unlocked</p>
                    <div class="flex flex-wrap gap-2">
                        {#each newAchievements as achId}
                            <span class="inline-flex items-center px-2 py-1 rounded-md bg-[#F3DFC7]/60 text-xs font-medium text-[#9A5F2B]">
                                {getAchievementName(achId)}
                            </span>
                        {/each}
                    </div>
                </div>
            {/if}

            <!-- Dismiss button -->
            <button
                onclick={() => {
                    /* Will be dismissed automatically by store timeout */
                }}
                class="absolute top-4 right-4 p-1 rounded-md text-[#7B7266] hover:text-resin-charcoal hover:bg-[#EFE9DF] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                aria-label="Dismiss"
            >
                <X size={16} strokeWidth={1.5} />
            </button>
        </div>
    </div>
{/if}
