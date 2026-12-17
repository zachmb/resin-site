<script lang="ts">
    import { fade, slide } from "svelte/transition";
    import { scrollLock } from "$lib/actions/scrollLock";
    import { ArrowRight, X } from "lucide-svelte";

    let { isOpen = $bindable(false) } = $props<{ isOpen: boolean }>();

    function close() {
        isOpen = false;
    }
</script>

{#if isOpen}
    <div
        class="fixed inset-0 flex items-center justify-center overflow-y-auto bg-resin-charcoal/60 p-4"
        style="z-index: var(--z-modal, 100);"
        use:scrollLock={isOpen}
        transition:fade={{ duration: 200 }}
        onclick={close}
        onkeydown={(event) =>
            (event.key === "Enter" || event.key === "Escape") && close()}
        role="button"
        tabindex="0"
        aria-label="Close install guide"
    >
        <div
            class="my-8 flex w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-resin-charcoal/8 bg-resin-paper shadow-[0_8px_24px_rgba(0,0,0,0.06)]"
            onclick={(e) => e.stopPropagation()}
            role="presentation"
            transition:slide={{ duration: 300 }}
        >
            <div class="flex items-center justify-between border-b border-resin-charcoal/8 px-6 py-4">
                <div class="flex items-center gap-3">
                    <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-resin-charcoal">
                        <img src="/resinext-logo.png" alt="Resin Web Shield" class="h-6 w-6 object-contain" />
                    </div>
                    <div>
                        <h2 class="text-lg font-medium text-resin-charcoal">
                            Block distractions in your browser
                        </h2>
                        <p class="text-xs text-resin-muted">Resin for Chrome</p>
                    </div>
                </div>
                <button
                    aria-label="Close"
                    onclick={close}
                    class="flex h-9 w-9 items-center justify-center rounded-lg text-resin-muted transition-colors hover:bg-resin-raised hover:text-resin-charcoal"
                >
                    <X size={18} strokeWidth={1.5} />
                </button>
            </div>

            <div class="space-y-6 p-6">
                <p class="text-sm leading-relaxed text-resin-secondary">
                    The Resin extension blocks distracting sites when a focus
                    session starts and lifts the block when it ends.
                </p>

                <a
                    href="/extension"
                    onclick={close}
                    class="flex w-full items-center justify-center gap-2 rounded-lg bg-resin-charcoal px-5 py-3 text-sm font-medium text-white transition-[background-color,transform] hover:bg-resin-forest active:scale-[0.98]"
                >
                    Get the Chrome extension
                    <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
                </a>
                <p class="text-center text-xs text-resin-muted">
                    After installing, open the popup from your toolbar and sign in.
                    Your focus sessions sync on their own.
                </p>
            </div>

            <div class="flex justify-end border-t border-resin-charcoal/8 px-6 py-4">
                <button
                    onclick={close}
                    class="rounded-lg border border-resin-charcoal/8 bg-resin-paper px-4 py-2 text-sm font-medium text-resin-charcoal transition-colors hover:bg-resin-raised"
                >
                    Done
                </button>
            </div>
        </div>
    </div>
{/if}
