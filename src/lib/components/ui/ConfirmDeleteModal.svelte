<script lang="ts">
	import { fade } from 'svelte/transition';
	import { scrollLock } from '$lib/actions/scrollLock';

	interface Props {
		isOpen: boolean;
		title: string;
		message: string;
		onConfirm: () => void;
		onCancel: () => void;
		isLoading?: boolean;
		error?: string | null;
	}

	let { isOpen, title, message, onConfirm, onCancel, isLoading = false, error = null } = $props();

	let cancelButton = $state<HTMLButtonElement | null>(null);

	// Move focus to the safe "Keep it" action when the dialog opens.
	$effect(() => {
		if (isOpen && cancelButton) cancelButton.focus();
	});
</script>

<svelte:window
	onkeydown={(e) => {
		if (isOpen && e.key === 'Escape' && !isLoading) onCancel();
	}}
/>

{#if isOpen}
	<div
		class="fixed inset-0 bg-[rgba(37,35,31,0.32)] flex items-center justify-center p-4"
		style="z-index: var(--z-modal, 100);"
		use:scrollLock={isOpen}
		transition:fade={{ duration: 160 }}
		onmousedown={(e) => {
			if (e.target === e.currentTarget && !isLoading) onCancel();
		}}
			role="dialog"
			aria-modal="true"
			aria-labelledby="confirm-delete-title"
            tabindex="-1"
	>
		<div
			class="bg-[#FDFBF7] rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,0.06)] max-w-sm w-full border border-[rgba(37,35,31,0.08)] overflow-hidden"
			transition:fade={{ duration: 160 }}
		>
			<!-- Header -->
			<div class="px-6 pt-6">
				<h2 id="confirm-delete-title" class="text-lg font-medium text-resin-charcoal">{title}</h2>
			</div>

			<!-- Content -->
			<div class="px-6 pt-2 pb-6">
				<p class="text-sm text-[#5E554A] leading-relaxed">{message}</p>
				{#if error}
					<p class="mt-4 rounded-lg border border-[#B4473C]/20 bg-[#B4473C]/5 p-3 text-sm text-[#B4473C]" role="alert">
						{error}
					</p>
				{/if}
			</div>

			<!-- Actions -->
			<div class="px-6 py-4 border-t border-[rgba(37,35,31,0.08)] flex gap-2">
				<button
					bind:this={cancelButton}
					onclick={onCancel}
					disabled={isLoading}
					class="flex-1 h-10 px-4 rounded-[10px] font-medium text-sm text-resin-charcoal bg-[#EFE9DF]/60 hover:bg-[#EFE9DF] border border-[rgba(37,35,31,0.08)] active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-50"
				>
					Keep it
				</button>
				<button
					onclick={onConfirm}
					disabled={isLoading}
					class="flex-1 h-10 px-4 rounded-[10px] font-medium text-sm text-white bg-[#B4473C] hover:bg-[#9C3B31] active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-50 flex items-center justify-center gap-2"
				>
					{#if isLoading}
						<div class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
					{/if}
					Delete
				</button>
			</div>
		</div>
	</div>
{/if}
