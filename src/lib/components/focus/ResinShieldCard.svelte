<script lang="ts">
    import { goto } from '$app/navigation';
    import { Settings, ShieldCheck, RefreshCw, BarChart3, ArrowRight } from 'lucide-svelte';

    let { extensionInstalled = false } = $props<{
        extensionInstalled?: boolean;
    }>();
</script>

{#if extensionInstalled}
    <div class="rounded-2xl border border-resin-charcoal/8 bg-resin-paper p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:p-8">
        <div class="mb-6 flex items-center gap-3">
            <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-resin-raised text-resin-secondary">
                <Settings size={18} strokeWidth={1.5} />
            </div>
            <div>
                <h3 class="text-lg font-medium text-resin-charcoal">Extension connected</h3>
                <p class="flex items-center gap-2 text-xs text-resin-secondary">
                    <span class="h-1.5 w-1.5 rounded-full bg-resin-forest" aria-hidden="true"></span>
                    Active
                </p>
            </div>
        </div>

        <p class="mb-6 max-w-lg text-sm leading-relaxed text-resin-secondary">
            The Resin Web Shield is on and blocks distractions in every tab during your focus sessions.
        </p>

        <div class="mb-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div class="space-y-1">
                <div class="flex items-center gap-2 text-sm font-medium text-resin-charcoal">
                    <ShieldCheck size={16} strokeWidth={1.5} class="text-resin-muted" /> Blocking on
                </div>
                <p class="text-xs leading-relaxed text-resin-muted">Focus sessions are enforced in the browser</p>
            </div>
            <div class="space-y-1">
                <div class="flex items-center gap-2 text-sm font-medium text-resin-charcoal">
                    <RefreshCw size={16} strokeWidth={1.5} class="text-resin-muted" /> Synced
                </div>
                <p class="text-xs leading-relaxed text-resin-muted">Your sessions sync on their own</p>
            </div>
            <div class="space-y-1">
                <div class="flex items-center gap-2 text-sm font-medium text-resin-charcoal">
                    <BarChart3 size={16} strokeWidth={1.5} class="text-resin-muted" /> History
                </div>
                <p class="text-xs leading-relaxed text-resin-muted">Review your blocked attempts</p>
            </div>
        </div>

        <button
            onclick={() => goto('/extension-settings')}
            class="flex w-full items-center justify-center gap-2 rounded-lg bg-resin-forest px-5 py-3 text-sm font-medium text-white transition-[background-color,transform] hover:bg-resin-charcoal active:scale-[0.98] sm:w-auto"
        >
            Manage settings
        </button>
    </div>
{:else}
    <div class="rounded-2xl border border-resin-charcoal/8 bg-resin-paper p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:p-8">
        <div class="mb-6 flex items-center gap-3">
            <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-resin-charcoal">
                <img src="/resinext-logo.png" alt="Resin Web Shield" class="h-6 w-6 object-contain" />
            </div>
            <div>
                <h3 class="text-lg font-medium text-resin-charcoal">Add the Resin Web Shield</h3>
                <p class="text-xs text-resin-muted">Chrome extension</p>
            </div>
        </div>

        <p class="mb-6 max-w-lg text-sm leading-relaxed text-resin-secondary">
            The Chrome extension starts with your focus sessions and redirects YouTube, Reddit and the other sites on your list while a session runs.
        </p>

        <div class="mb-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div class="space-y-1">
                <div class="flex items-center gap-2 text-sm font-medium text-resin-charcoal">
                    <ShieldCheck size={16} strokeWidth={1.5} class="text-resin-muted" /> Every tab
                </div>
                <p class="text-xs leading-relaxed text-resin-muted">Blocks across all browser tabs</p>
            </div>
            <div class="space-y-1">
                <div class="flex items-center gap-2 text-sm font-medium text-resin-charcoal">
                    <RefreshCw size={16} strokeWidth={1.5} class="text-resin-muted" /> Starts with you
                </div>
                <p class="text-xs leading-relaxed text-resin-muted">Turns on when you start a session</p>
            </div>
            <div class="space-y-1">
                <div class="flex items-center gap-2 text-sm font-medium text-resin-charcoal">
                    <BarChart3 size={16} strokeWidth={1.5} class="text-resin-muted" /> History
                </div>
                <p class="text-xs leading-relaxed text-resin-muted">Review your blocked attempts</p>
            </div>
        </div>

        <button
            onclick={() => goto('/extension')}
            class="flex w-full items-center justify-center gap-2 rounded-lg bg-resin-charcoal px-5 py-3 text-sm font-medium text-white transition-[background-color,transform] hover:bg-resin-forest active:scale-[0.98] sm:w-auto"
        >
            Get the Chrome extension
            <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
    </div>
{/if}
