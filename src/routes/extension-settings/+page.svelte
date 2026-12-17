<script lang="ts">
    import { enhance } from "$app/forms";
    import { Check, Shield, Trash2, RefreshCw } from "lucide-svelte";
    import type { PageData } from './$types';

	    // Data from +page.server.ts load function
	    let { data }: { data: PageData } = $props();
	
	    // Local state
	    let extensionEnabled = $state<boolean>(false);
	    let blockingEnabled = $state<boolean>(false);
	    let autoBlockSessions = $state<boolean>(false);
	    let notificationsEnabled = $state<boolean>(false);
	    let blockedDomains = $state<string[]>([]);
	    let newDomain = $state("");
    let saving = $state(false);
    let message = $state("");
    let messageType = $state<'success' | 'error'>('success');
	    let isPro = $derived(data?.isPro ?? false);
        const maxCustomBlockedDomains = 1000;
        const reservedBlockDomains = ['noteresin.com', 'resin.com', 'supabase.co'];

        $effect(() => {
            extensionEnabled = data?.extensionEnabled ?? false;
            blockingEnabled = data?.blockingEnabled ?? false;
            autoBlockSessions = data?.autoBlockSessions ?? false;
            notificationsEnabled = data?.notificationsEnabled ?? false;
            blockedDomains = data?.blockedDomains ?? [];
        });

    function normalizeBlockedDomain(raw: string): string | null {
        let domain = raw.trim().toLowerCase();
        domain = domain.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
        domain = domain.split("/")[0].split("?")[0].split("#")[0].split(":")[0];
        domain = domain.replace(/^www\./, "");
        if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(domain)) return null;
        if (reservedBlockDomains.some((reserved) => domain === reserved || domain.endsWith(`.${reserved}`))) return null;
        return domain;
    }

    function addDomain() {
        if (!isPro) return;
        if (!newDomain.trim()) return;
        const domain = normalizeBlockedDomain(newDomain);
        if (!domain) {
            messageType = "error";
            message = "Use a plain domain like youtube.com";
            return;
        }

        if (blockedDomains.includes(domain)) {
            messageType = "error";
            message = "Domain already in list";
            return;
        }
        if (blockedDomains.length >= maxCustomBlockedDomains) {
            messageType = "error";
            message = `Keep this list under ${maxCustomBlockedDomains.toLocaleString()} domains so Chrome can apply protection reliably.`;
            return;
        }

        blockedDomains = [...blockedDomains, domain];
        newDomain = "";
        messageType = "success";
        message = `Added ${domain}. Save settings to sync it.`;
        setTimeout(() => (message = ""), 3000);
    }

    function removeDomain(domain: string) {
        if (!isPro) return;
        blockedDomains = blockedDomains.filter((d) => d !== domain);
        messageType = "success";
        message = `Removed ${domain}. Save settings to sync the change.`;
        setTimeout(() => (message = ""), 3000);
    }
</script>

<svelte:head>
    <title>Extension Settings | Resin</title>
</svelte:head>

<div class="min-h-screen bg-resin-bg">
    <div class="max-w-2xl mx-auto px-4 pt-28 pb-12">
        <!-- Header -->
        <div class="mb-10">
            <h1 class="text-4xl font-serif font-normal text-resin-charcoal mb-2">
                Extension settings
            </h1>
            <p class="text-resin-secondary">Manage your browser extension and blocking rules</p>
        </div>

        {#if !isPro}
            <div class="rounded-2xl border border-resin-amber/30 bg-resin-paper p-6 mb-6">
                <p class="text-xs font-medium text-resin-amber-ink mb-2">Resin Pro</p>
                <h2 class="text-xl font-medium text-resin-charcoal mb-2">Web and extension blocking</h2>
                <p class="text-sm text-resin-secondary mb-4">
                    The iPhone app stays free. Resin Pro syncs plans and blocking rules to your laptop so your focus follows you into the browser.
                </p>
                <a
                    href="/pricing"
                    class="inline-flex px-4 py-2 rounded-lg bg-resin-charcoal text-white text-sm font-medium hover:bg-resin-forest transition-colors"
                >
                    See Pro
                </a>
            </div>
        {/if}

        {#if message}
            <div
                role={messageType === 'error' ? 'alert' : 'status'}
                aria-live={messageType === 'error' ? 'assertive' : 'polite'}
                class="mb-6 p-3 rounded-lg {messageType === 'error' ? 'bg-resin-error/8 text-resin-error border border-resin-error/20' : 'bg-resin-paper text-resin-forest border border-resin-charcoal/8'} text-sm"
            >
                {message}
            </div>
        {/if}

        <!-- Extension Control -->
        <div class="rounded-2xl border border-resin-charcoal/8 bg-resin-paper p-6 mb-6">
            <div class="flex items-center justify-between mb-4">
                <div>
                    <h2 class="text-xl font-medium text-resin-charcoal flex items-center gap-2">
                        <Shield size={18} strokeWidth={1.5} class="text-resin-muted" />
                        Extension status
                    </h2>
                    <p class="text-sm text-resin-muted mt-1">Control whether the extension is active</p>
                </div>
                <button
                    role="switch"
                    aria-checked={extensionEnabled}
                    aria-label="Extension enabled"
                    onclick={() => { extensionEnabled = !extensionEnabled; }}
                    disabled={!isPro}
                    class="w-14 h-8 rounded-full transition-colors {extensionEnabled ? 'bg-resin-forest' : 'bg-resin-charcoal/16'} flex items-center {extensionEnabled ? 'justify-end' : 'justify-start'} p-1"
                >
                    <div class="w-6 h-6 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"></div>
                </button>
            </div>
            <p class="text-sm text-resin-secondary">
                {extensionEnabled
                    ? "The extension is on and applies your focus rules"
                    : "The extension is off. Use the switch to turn it on."}
            </p>
        </div>

        <!-- Blocking Settings -->
        <div class="rounded-2xl border border-resin-charcoal/8 bg-resin-paper p-6 mb-6 space-y-4">
            <h2 class="text-xl font-medium text-resin-charcoal">Blocking rules</h2>

            <!-- Blocking Enabled -->
            <div class="flex items-center justify-between p-4 rounded-xl border border-resin-charcoal/8 bg-white">
                <div>
                    <p class="font-medium text-resin-charcoal">Block distracting sites</p>
                    <p class="text-xs text-resin-muted mt-1">Prevent access during focus sessions</p>
                </div>
                <button
                    role="switch"
                    aria-checked={blockingEnabled}
                    aria-label="Block distracting sites"
                    onclick={() => { blockingEnabled = !blockingEnabled; }}
                    disabled={!isPro}
                    class="w-12 h-7 rounded-full transition-colors {blockingEnabled ? 'bg-resin-forest' : 'bg-resin-charcoal/16'} flex items-center {blockingEnabled ? 'justify-end' : 'justify-start'} p-0.5"
                >
                    <div class="w-5 h-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"></div>
                </button>
            </div>

            <!-- Auto-block -->
            <div class="flex items-center justify-between p-4 rounded-xl border border-resin-charcoal/8 bg-white">
                <div>
                    <p class="font-medium text-resin-charcoal">Auto-block on sessions</p>
                    <p class="text-xs text-resin-muted mt-1">Automatically block sites when focus sessions start</p>
                </div>
                <button
                    role="switch"
                    aria-checked={autoBlockSessions}
                    aria-label="Auto-block on sessions"
                    onclick={() => { autoBlockSessions = !autoBlockSessions; }}
                    disabled={!isPro}
                    class="w-12 h-7 rounded-full transition-colors {autoBlockSessions ? 'bg-resin-forest' : 'bg-resin-charcoal/16'} flex items-center {autoBlockSessions ? 'justify-end' : 'justify-start'} p-0.5"
                >
                    <div class="w-5 h-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"></div>
                </button>
            </div>

            <!-- Notifications -->
            <div class="flex items-center justify-between p-4 rounded-xl border border-resin-charcoal/8 bg-white">
                <div>
                    <p class="font-medium text-resin-charcoal">Sync nudges</p>
                    <p class="text-xs text-resin-muted mt-1">Allow Resin to send focus-session nudges to your connected devices</p>
                </div>
                <button
                    role="switch"
                    aria-checked={notificationsEnabled}
                    aria-label="Sync nudges"
                    onclick={() => { notificationsEnabled = !notificationsEnabled; }}
                    disabled={!isPro}
                    class="w-12 h-7 rounded-full transition-colors {notificationsEnabled ? 'bg-resin-forest' : 'bg-resin-charcoal/16'} flex items-center {notificationsEnabled ? 'justify-end' : 'justify-start'} p-0.5"
                >
                    <div class="w-5 h-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"></div>
                </button>
            </div>
        </div>

        <!-- Blocked Domains -->
        <div class="rounded-2xl border border-resin-charcoal/8 bg-resin-paper p-6 mb-6">
            <h2 class="text-xl font-medium text-resin-charcoal mb-1">Custom blocked domains</h2>
            <p class="text-sm text-resin-muted mb-4">Add specific websites to block during focus sessions</p>

            <div class="space-y-2">
                {#each blockedDomains as domain (domain)}
                    <div class="flex items-center justify-between px-3 py-2 bg-white rounded-lg border border-resin-charcoal/8">
                        <code class="text-sm font-mono text-resin-charcoal">{domain}</code>
                        <button
                            onclick={() => removeDomain(domain)}
                            disabled={!isPro}
                            class="p-1 rounded-md text-resin-muted transition-colors hover:bg-resin-error/8 hover:text-resin-error"
                            aria-label={`Remove ${domain}`}
                        >
                            <Trash2 size={16} strokeWidth={1.5} />
                        </button>
                    </div>
                {/each}

                <!-- Add Domain Input -->
                <div class="flex gap-2">
                    <input
                        type="text"
                        aria-label="Domain to block"
                        placeholder="youtube.com"
                        bind:value={newDomain}
                        disabled={!isPro}
                        onkeydown={(e) => {
                            if (e.key === "Enter") addDomain();
                        }}
                        class="flex-1 px-4 py-2 text-sm rounded-lg border border-resin-charcoal/8 bg-white focus:outline-none focus:border-resin-amber/40"
                    />
                    <button
                        onclick={addDomain}
                        disabled={!isPro}
                        class="px-4 py-2 bg-resin-charcoal text-white rounded-lg font-medium hover:bg-resin-forest transition-colors text-sm disabled:opacity-50"
                    >
                        Add
                    </button>
                </div>
            </div>
        </div>

        <!-- Save Button Form -->
        <form
            method="POST"
            action="?/saveSettings"
            use:enhance={() => {
                saving = true;
                return async ({ result }) => {
                    if (result.type === 'success' && result.data) {
                        messageType = 'success';
                        message = (result.data as any).message || 'Settings saved';
                    } else if (result.type === 'failure' && result.data) {
                        messageType = 'error';
                        message = (result.data as any).error || 'Could not save settings';
                    } else if (result.type === 'error') {
                        messageType = 'error';
                        message = 'Resin could not save settings right now. Try again in a moment.';
                    }
                    saving = false;
                    setTimeout(() => (message = ""), 5000);
                };
            }}
        >
            <!-- Hidden inputs for form data -->
            <input type="hidden" name="extensionEnabled" value={extensionEnabled ? 'on' : 'off'} />
            <input type="hidden" name="blockingEnabled" value={blockingEnabled ? 'on' : 'off'} />
            <input type="hidden" name="autoBlockSessions" value={autoBlockSessions ? 'on' : 'off'} />
            <input type="hidden" name="notificationsEnabled" value={notificationsEnabled ? 'on' : 'off'} />
            <input type="hidden" name="blockedDomains" value={JSON.stringify(blockedDomains)} />

            <div class="flex gap-3">
	                <button
	                    type="submit"
	                    disabled={saving || !isPro}
	                    class="flex-1 px-6 py-3 bg-resin-charcoal text-white rounded-lg font-medium hover:bg-resin-forest disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
	                >
	                    <RefreshCw size={16} strokeWidth={1.5} />
	                    {saving ? "Saving…" : isPro ? "Save settings" : "Pro required"}
	                </button>
            </div>
        </form>

        <!-- Info Box -->
        <div class="mt-10 p-6 rounded-2xl border border-resin-charcoal/8">
            <h3 class="font-medium text-resin-charcoal mb-3">About the extension</h3>
            <ul class="text-sm text-resin-secondary space-y-2">
                <li class="flex gap-2"><Check size={16} strokeWidth={1.5} class="mt-0.5 shrink-0 text-resin-forest" aria-hidden="true" />Blocks distracting websites during focus sessions with Resin Pro</li>
                <li class="flex gap-2"><Check size={16} strokeWidth={1.5} class="mt-0.5 shrink-0 text-resin-forest" aria-hidden="true" />Uses redirect rules only for domains you choose or active focus sessions</li>
                <li class="flex gap-2"><Check size={16} strokeWidth={1.5} class="mt-0.5 shrink-0 text-resin-forest" aria-hidden="true" />Syncs settings across all your devices</li>
                <li class="flex gap-2"><Check size={16} strokeWidth={1.5} class="mt-0.5 shrink-0 text-resin-forest" aria-hidden="true" />Does not read page content, browsing history, cookies, forms or keystrokes</li>
            </ul>
        </div>
    </div>
</div>
