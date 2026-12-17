<script lang="ts">
    import { fade, scale } from 'svelte/transition';

    interface Props {
        visible: boolean;
        planTitle: string;
        durationMinutes: number;
        onIgnite: () => void;
    }

    let { visible = false, planTitle = '', durationMinutes = 30, onIgnite }: Props = $props();
    let hasIgnited = $state(false);

    function handleIgnite() {
        hasIgnited = true;
        // Small delay for visual effect
        setTimeout(() => {
            onIgnite();
        }, 600);
    }

    // Auto-dismiss after animation completes
    $effect(() => {
        if (hasIgnited) {
            const timer = setTimeout(() => {
                hasIgnited = false;
            }, 1000);
            return () => clearTimeout(timer);
        }
    });
</script>

{#if visible}
    <div
        class="fixed inset-0 z-50 flex items-center justify-center pointer-events-none"
        in:fade={{ duration: 300 }}
        out:fade={{ duration: 300 }}
    >
        <div
            class="absolute inset-0 bg-resin-charcoal/40 pointer-events-auto"
            onclick={handleIgnite}
            onkeydown={(event) => (event.key === "Enter" || event.key === " ") && handleIgnite()}
            role="button"
            tabindex="0"
            aria-label="Start amber ritual"
        ></div>

        <div
            class="relative mx-4 w-full max-w-sm pointer-events-auto"
            in:scale={{ duration: 300, start: 0.97 }}
            out:scale={{ duration: 200, start: 0.98 }}
        >
            <div class="rounded-2xl border border-resin-charcoal/8 bg-resin-paper p-8 text-center shadow-[0_8px_24px_rgba(0,0,0,0.06)]">
                <!-- Solid amber drop: the active-session mark -->
                <div class="mb-6 flex h-24 items-center justify-center">
                    <div
                        class="flex h-20 w-20 items-center justify-center rounded-full border border-resin-amber/30"
                    >
                        <span
                            class="block h-8 w-8 rotate-45 rounded-full rounded-tl-none bg-resin-amber transition-transform duration-300 {hasIgnited ? 'scale-110' : ''}"
                            aria-hidden="true"
                        ></span>
                    </div>
                </div>

                <div class="space-y-4">
                    <h2 class="text-2xl font-serif font-normal text-resin-charcoal">
                        {#if hasIgnited}
                            Session started
                        {:else}
                            Ready to focus
                        {/if}
                    </h2>

                    {#if !hasIgnited}
                        <div class="mx-auto max-w-xs text-sm leading-relaxed text-resin-secondary">
                            <p>{planTitle}</p>
                            <p class="mt-2 text-xs tabular-nums text-resin-muted">{durationMinutes} minute session</p>
                        </div>

                        <div class="space-y-2 pt-2">
                            <button
                                onclick={handleIgnite}
                                class="flex w-full items-center justify-center gap-2 rounded-lg bg-resin-charcoal px-5 py-3 text-sm font-medium text-white transition-[background-color,transform] hover:bg-resin-forest active:scale-[0.98]"
                            >
                                Start session
                            </button>
                            <button
                                onclick={() => (visible = false)}
                                class="w-full rounded-lg px-5 py-2 text-sm font-medium text-resin-secondary transition-colors hover:bg-resin-raised"
                            >
                                Not now
                            </button>
                        </div>
                    {:else}
                        <p class="text-sm text-resin-forest">Focus mode is on</p>
                    {/if}
                </div>
            </div>
        </div>
    </div>
{/if}
