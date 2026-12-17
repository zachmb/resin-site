<script lang="ts">
	import { ArrowLeft, ArrowRight, ChevronRight } from 'lucide-svelte';

	interface Props {
		noteId: string;
		noteTitle: string;
		connectionType: string;
		isOutgoing: boolean;
		onClick?: () => void;
	}

	let { noteId, noteTitle, connectionType, isOutgoing, onClick }: Props = $props();

	const connectionLabels: Record<string, string> = {
		relates_to: 'Related to',
		blocks: 'Blocks',
		supports: 'Supports',
		depends_on: 'Depends on',
		references: 'References',
		contradicts: 'Contradicts'
	};

	// One neutral chip; the connection type is a small status dot.
	const connectionDots: Record<string, string> = {
		relates_to: 'bg-resin-earth/60',
		blocks: 'bg-resin-error',
		supports: 'bg-resin-forest',
		depends_on: 'bg-resin-amber',
		references: 'bg-resin-charcoal/40',
		contradicts: 'bg-resin-amber-ink'
	};

	const dot = $derived(connectionDots[connectionType] || connectionDots.relates_to);
	const label = $derived(connectionLabels[connectionType] || connectionType);
</script>

<button
	class="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-resin-charcoal/8 bg-resin-paper px-3 py-1.5 text-xs font-medium text-resin-charcoal transition-[background-color,transform] hover:bg-resin-raised active:scale-[0.98]"
	onclick={onClick}
	title={`${label}: ${noteTitle}`}
>
	<span class="h-1.5 w-1.5 shrink-0 rounded-full {dot}" aria-hidden="true"></span>
	{#if isOutgoing}
		<ArrowRight size={16} strokeWidth={1.5} class="text-resin-muted" aria-hidden="true" />
	{:else}
		<ArrowLeft size={16} strokeWidth={1.5} class="text-resin-muted" aria-hidden="true" />
	{/if}
	<span class="max-w-xs truncate">{noteTitle}</span>
	<ChevronRight size={16} strokeWidth={1.5} class="text-resin-muted" aria-hidden="true" />
</button>
