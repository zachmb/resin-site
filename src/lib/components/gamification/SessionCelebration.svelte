<script lang="ts">
    import { fade, fly } from 'svelte/transition';
    import { cubicOut } from 'svelte/easing';

    interface Props {
        totalStones: number;
        bonusStones: number;
        forestHealthGain: number;
        celebrationLevel: 'standard' | 'bonus' | 'rare';
        message: string;
        visible: boolean;
    }

    let { totalStones = 3, bonusStones = 0, forestHealthGain = 3, celebrationLevel = 'standard', message = '', visible = false }: Props = $props();
</script>

{#if visible}
    <div class="fixed inset-0 pointer-events-none flex items-center justify-center" style="z-index: var(--z-ceremony, 200);" in:fade={{ duration: 200 }} out:fade={{ duration: 200 }}>
        <div
            class="relative max-w-sm w-full mx-4 rounded-[20px] border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-8 text-center shadow-[0_8px_24px_rgba(0,0,0,0.06)]"
            in:fly={{ y: 8, duration: 400, easing: cubicOut }}
            out:fade={{ duration: 160 }}
        >
            <!-- Earned stone -->
            <div class="stone mx-auto mb-6" class:stone-rare={celebrationLevel === 'rare'} aria-hidden="true"></div>

            <p class="text-2xl font-serif font-normal text-resin-charcoal">
                {message}
            </p>

            <!-- Reward breakdown -->
            <dl class="mt-6 pt-4 border-t border-[rgba(37,35,31,0.08)] space-y-2 text-sm text-left">
                <div class="flex items-baseline justify-between">
                    <dt class="text-[#5E554A]">Stones earned</dt>
                    <dd class="font-medium text-resin-charcoal tabular-nums">{totalStones}</dd>
                </div>
                {#if bonusStones > 0}
                    <div class="flex items-baseline justify-between">
                        <dt class="text-[#5E554A]">Bonus stones</dt>
                        <dd class="font-medium text-[#9A5F2B] tabular-nums">+{bonusStones}</dd>
                    </div>
                {/if}
                <div class="flex items-baseline justify-between">
                    <dt class="text-[#5E554A]">Forest growth</dt>
                    <dd class="font-medium text-resin-forest tabular-nums">+{forestHealthGain}%</dd>
                </div>
            </dl>
        </div>
    </div>
{/if}

<style>
    /* The earned stone: a piece of polished amber with depth and a soft neutral shadow */
    .stone {
        width: 72px;
        height: 64px;
        border-radius: 46% 54% 48% 52% / 56% 50% 50% 44%;
        background:
            radial-gradient(ellipse 38% 28% at 34% 28%, rgba(255, 244, 222, 0.75), rgba(255, 244, 222, 0) 70%),
            radial-gradient(ellipse 70% 60% at 60% 70%, #8E5222, rgba(142, 82, 34, 0) 75%),
            radial-gradient(circle at 45% 45%, #E3A25E, #C98042 55%, #A0622C 100%);
        box-shadow:
            inset 0 -6px 10px rgba(90, 50, 18, 0.35),
            inset 0 2px 3px rgba(255, 240, 214, 0.5),
            0 8px 16px rgba(0, 0, 0, 0.12);
    }

    .stone-rare {
        width: 84px;
        height: 74px;
    }
</style>
