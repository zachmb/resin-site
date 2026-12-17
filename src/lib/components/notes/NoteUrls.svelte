<script lang="ts">
    import { fade, slide } from "svelte/transition";
    import { Plus, ExternalLink, X } from "lucide-svelte";

    let { urls = [], onAddUrl, onRemoveUrl } = $props<{
        urls: string[];
        onAddUrl: (url: string) => void;
        onRemoveUrl: (url: string) => void;
    }>();

    let showInput = $state(false);
    let newUrl = $state("");
    let error = $state("");
    const MAX_URL_LENGTH = 2048;

    function normalizeBookmarkUrl(value: string): string | null {
        const trimmed = value.trim();
        if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;

        try {
            const parsed = new URL(trimmed);
            if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
                return null;
            }
            return parsed.toString();
        } catch {
            return null;
        }
    }

    function validateAndAdd() {
        error = "";
        const trimmed = newUrl.trim();

        if (!trimmed) {
            error = "URL cannot be empty";
            return;
        }

        const normalizedUrl = normalizeBookmarkUrl(trimmed);
        if (!normalizedUrl) {
            error = "Enter a valid HTTP or HTTPS URL without credentials";
            return;
        }

        if (urls.some((url: string) => normalizeBookmarkUrl(url) === normalizedUrl)) {
            error = "This URL is already saved";
            return;
        }

        onAddUrl(normalizedUrl);
        newUrl = "";
        showInput = false;
    }

    function getHostname(url: string): string {
        try {
            return new URL(url).hostname.replace("www.", "");
        } catch {
            return url;
        }
    }
</script>

	<div class="space-y-2">
	    <div class="flex items-center justify-between">
	        <div class="text-xs text-resin-muted">Bookmarked links</div>
        {#if urls.length > 0}
            <span class="text-xs tabular-nums text-resin-muted">{urls.length} link{urls.length !== 1 ? "s" : ""}</span>
        {/if}
    </div>

    {#if urls.length > 0}
        <div class="space-y-1.5" in:fade>
            {#each urls as url (url)}
                {@const safeUrl = normalizeBookmarkUrl(url)}
                <div class="flex items-center gap-2 px-2 py-1.5 rounded-md bg-resin-paper border border-resin-charcoal/8 group hover:bg-resin-raised transition-colors" in:slide>
                    <ExternalLink size={16} strokeWidth={1.5} class="text-resin-muted flex-shrink-0" />
                    {#if safeUrl}
                        <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            class="text-xs text-resin-charcoal hover:text-resin-forest truncate"
                            title={safeUrl}
                        >
                            {getHostname(safeUrl)}
                        </a>
                    {:else}
                        <span class="text-xs text-resin-error truncate">Unsafe link blocked</span>
                    {/if}
                    <button
                        onclick={() => onRemoveUrl(url)}
                        class="ml-auto flex-shrink-0 p-0.5 rounded text-resin-muted hover:text-resin-error hover:bg-resin-error/8 transition-colors opacity-0 group-hover:opacity-100"
                        title="Remove link"
                        aria-label="Remove link"
                    >
                        <X size={16} strokeWidth={1.5} />
                    </button>
                </div>
            {/each}
        </div>
    {/if}

    {#if showInput}
        <div class="space-y-1.5" in:slide>
	            <input
	                type="text"
	                placeholder="https://example.com"
	                bind:value={newUrl}
                onkeydown={(e) => {
                    if (e.key === "Enter") validateAndAdd();
                    if (e.key === "Escape") {
                        showInput = false;
                        error = "";
                    };
	                }}
	                class="w-full px-2 py-1.5 text-xs rounded-md border border-resin-charcoal/8 bg-white focus:outline-none focus:border-resin-amber/40"
	            />
            {#if error}
                <p class="text-xs text-resin-error">{error}</p>
            {/if}
            <div class="flex gap-1.5">
                <button
                    onclick={validateAndAdd}
                    class="flex-1 text-xs font-medium px-2 py-1 rounded-md bg-resin-charcoal text-white hover:bg-resin-forest transition-colors"
                >
                    Add
                </button>
                <button
                    onclick={() => {
                        showInput = false;
                        error = "";
                    }}
                    class="flex-1 text-xs font-medium px-2 py-1 rounded-md border border-resin-charcoal/8 text-resin-secondary hover:bg-resin-raised transition-colors"
                >
                    Cancel
                </button>
            </div>
        </div>
    {:else}
        <button
            onclick={() => (showInput = true)}
            class="w-full inline-flex items-center justify-center gap-1 text-xs font-medium text-resin-secondary px-2 py-1.5 rounded-md border border-dashed border-resin-charcoal/16 hover:bg-resin-raised transition-colors"
        >
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" /> Add link
        </button>
    {/if}
</div>
