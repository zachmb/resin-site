<script lang="ts">
    import { onMount } from 'svelte';
    import { onConnectivityChange, onOfflineSyncSuccess } from '$lib/services/offline';
    import { WifiOff, CheckCircle } from 'lucide-svelte';

    let isOnline = $state(typeof navigator !== 'undefined' && navigator.onLine);
    let syncInProgress = $state(false);
    let lastSyncSuccess: string | null = $state(null);
    let showIndicator = $state(false);

    onMount(() => {
        // Monitor connectivity changes
        const unsubscribe = onConnectivityChange((online) => {
            isOnline = online;
            if (online && lastSyncSuccess) {
                showIndicator = true;
                setTimeout(() => {
                    showIndicator = false;
                }, 3000);
            }
        });

        // Monitor sync success events
        const unsubscribeSync = onOfflineSyncSuccess((url) => {
            lastSyncSuccess = url;
            showIndicator = true;
            setTimeout(() => {
                showIndicator = false;
            }, 2000);
        });

        return () => {
            unsubscribe();
            unsubscribeSync();
        };
    });
</script>

<div class="fixed bottom-6 right-6 z-50">
    {#if !isOnline}
        <div class="flex items-center gap-2 px-4 py-3 rounded-xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] shadow-[0_8px_24px_rgba(0,0,0,0.06)]" role="status">
            <WifiOff size={16} strokeWidth={1.5} class="text-[#9A5F2B]" />
            <span class="text-sm font-medium text-resin-charcoal">Offline</span>
            <span class="text-xs text-[#5E554A]">Changes will sync when you're back online</span>
        </div>
    {:else if showIndicator}
        <div class="flex items-center gap-2 px-4 py-3 rounded-xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] shadow-[0_8px_24px_rgba(0,0,0,0.06)] animate-fade-out" role="status">
            <CheckCircle size={16} strokeWidth={1.5} class="text-resin-forest" />
            <span class="text-sm font-medium text-resin-charcoal">Synced</span>
        </div>
    {/if}
</div>

<style>
    @keyframes fadeOut {
        0% {
            opacity: 1;
        }
        100% {
            opacity: 0;
        }
    }

    :global(.animate-fade-out) {
        animation: fadeOut 0.3s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        animation-delay: 1.5s;
    }
</style>
