<script lang="ts">
    import { fly } from 'svelte/transition';
    import { Flame, Mountain, Sprout, X } from 'lucide-svelte';

    interface Props {
        visible: boolean;
        daysWithoutSession: number;
        currentStreak: number;
        onDismiss: () => void;
    }

    let { visible = false, daysWithoutSession = 1, currentStreak = 0, onDismiss }: Props = $props();

    function getMessage() {
        if (currentStreak > 5) {
            return `Your ${currentStreak}-day streak is still open. Finish an Amber session today to keep it.`;
        } else if (daysWithoutSession === 1) {
            return 'No Amber session yet today. Start one to grow your forest.';
        } else {
            return `It has been ${daysWithoutSession} days since your last session. One session helps your forest recover.`;
        }
    }

    function getButtonText() {
        if (currentStreak > 5) {
            return 'Protect my streak';
        } else if (daysWithoutSession > 3) {
            return 'Save my forest';
        } else {
            return 'Start Amber session';
        }
    }
</script>

{#if visible}
    <div
        class="fixed bottom-20 left-6 right-6 z-40 max-w-md"
        in:fly={{ y: 8, duration: 300 }}
        out:fly={{ y: 8, duration: 200 }}
    >
        <div class="rounded-xl border border-resin-charcoal/8 bg-resin-paper p-4 shadow-[0_8px_24px_rgba(0,0,0,0.06)]">
            <div class="flex items-start gap-3">
                <div class="mt-0.5 flex-shrink-0 text-resin-muted" aria-hidden="true">
                    {#if currentStreak > 5}
                        <Flame size={18} strokeWidth={1.5} />
                    {:else if daysWithoutSession > 3}
                        <Mountain size={18} strokeWidth={1.5} />
                    {:else}
                        <Sprout size={18} strokeWidth={1.5} />
                    {/if}
                </div>

                <div class="flex-1 min-w-0">
                    <p class="mb-3 text-sm text-resin-charcoal">
                        {getMessage()}
                    </p>
                    <div class="flex gap-2">
                        <a
                            href="/amber"
                            class="px-3 py-1.5 bg-resin-forest text-white text-xs font-medium rounded-lg hover:bg-resin-charcoal transition-colors inline-block"
                        >
                            {getButtonText()}
                        </a>
                        <button
                            onclick={onDismiss}
                            class="px-3 py-1.5 text-resin-secondary text-xs font-medium rounded-lg hover:bg-resin-raised transition-colors"
                        >
                            Later
                        </button>
                    </div>
                </div>

                <button
                    onclick={onDismiss}
                    class="flex-shrink-0 text-resin-muted transition-colors hover:text-resin-charcoal"
                    aria-label="Dismiss"
                >
                    <X size={16} strokeWidth={1.5} />
                </button>
            </div>
        </div>
    </div>
{/if}
