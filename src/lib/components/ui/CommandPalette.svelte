<script lang="ts">
	import type { ParsedCommand } from '$lib/utils/commandParser';
	import { getCommandMetadata } from '$lib/utils/commandParser';
	import { Mail, Link, MessageSquare, Send, MessagesSquare, FileText, Settings2, Info } from 'lucide-svelte';

	let { commands = [] } = $props<{
		commands: ParsedCommand[];
	}>();

	const commandIcons: Record<string, typeof Mail> = {
		'send-email': Mail,
		webhook: Link,
		slack: MessageSquare,
		telegram: Send,
		discord: MessagesSquare,
		notion: FileText
	};
</script>

{#if commands.length > 0}
	<div class="mt-6 p-4 rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7]">
		<h3 class="text-sm font-medium text-resin-charcoal mb-3 tabular-nums">
			{commands.length} automation{commands.length !== 1 ? 's' : ''} found
		</h3>

		<div class="grid grid-cols-1 md:grid-cols-2 gap-2">
			{#each commands as command (command.fullCommand)}
				{@const meta = getCommandMetadata(command.type)}
				{@const Icon = commandIcons[command.type] ?? Settings2}
				<div class="p-3 rounded-xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7]">
					<div class="flex items-start gap-2">
						<Icon size={16} strokeWidth={1.5} class="text-[#7B7266] mt-0.5 flex-shrink-0" />
						<div class="flex-1 min-w-0">
							<div class="text-sm font-medium text-resin-charcoal">
								{meta.label}
							</div>
							<div class="text-xs text-[#5E554A] line-clamp-1">
								{command.args.join(' ') || 'No arguments'}
							</div>
							<div class="mt-1 text-xs text-[#7B7266]">
								{meta.description}
							</div>
						</div>
					</div>
				</div>
			{/each}
		</div>

		<div class="mt-3 flex items-start gap-2 p-3 rounded-lg bg-[#EFE9DF]/60 text-xs text-[#5E554A]">
			<Info size={16} strokeWidth={1.5} class="text-[#7B7266] flex-shrink-0" />
			<span>Resin asks for approval before activation sends this note to an external service. Set up integrations in your account settings.</span>
		</div>
	</div>
{/if}
