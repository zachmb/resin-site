<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageData } from './$types';
	import { Users, Mail, Send } from 'lucide-svelte';

	let data: PageData;
	export { data };

	let activeTab: 'friends' | 'received' | 'sent' = 'friends';
	let searchEmail = '';
	let foundUser: { id: string; email: string } | null = null;
	let isSearching = false;
	let searchError = '';
	let showJointPlanModal = false;
	let jointPlanCollaborator: { id: string; displayName: string } | null = null;
	let jointPlanText = '';
	let jointPlanIntensity = 50;

	async function handleSearch() {
		if (!searchEmail.includes('@')) return;
		isSearching = true;
		searchError = '';
		try {
			const formData = new FormData();
			formData.append('email', searchEmail);

			const response = await fetch('?/searchUser', {
				method: 'POST',
				body: formData
			});
			const result = await response.json();
			if (response.ok && result.data?.found) {
				foundUser = result.data.user;
				return;
			}
			foundUser = null;
			searchError = typeof result.data?.error === 'string'
				? result.data.error
				: 'Search is unavailable right now. Please try again.';
		} catch {
			foundUser = null;
			searchError = 'Search is unavailable right now. Please try again.';
		} finally {
			isSearching = false;
		}
	}

	function getInitial(displayName: string): string {
		return (displayName.charAt(0) || 'U').toUpperCase();
	}

	function openJointPlanModal(friend: { id: string; displayName: string }) {
		jointPlanCollaborator = friend;
		jointPlanText = '';
		jointPlanIntensity = 50;
		showJointPlanModal = true;
	}

	function closeJointPlanModal() {
		showJointPlanModal = false;
		jointPlanCollaborator = null;
	}
</script>

<div class="min-h-screen bg-resin-bg pt-28 pb-16 px-4 sm:px-6">
	<div class="max-w-4xl mx-auto">
		<!-- Header -->
		<div class="mb-12">
			<h1 class="text-4xl font-serif font-normal text-resin-charcoal mb-2">
				Friends
			</h1>
			<p class="text-resin-secondary">
				Connect with others and plan together
			</p>
		</div>

		{#if data.friendsLoadFailed}
			<div class="mb-8 rounded-xl border border-resin-amber/30 bg-resin-amber/8 p-4 text-sm text-resin-charcoal" role="alert">
				Some friend information could not be loaded. Refresh before accepting, declining, or removing connections.
			</div>
		{/if}

		<!-- Search Card -->
		<div class="mb-12 rounded-2xl border border-resin-charcoal/8 bg-resin-paper p-6">
			<h2 class="text-lg font-medium text-resin-charcoal mb-4">Find friends</h2>
			<form
				on:submit|preventDefault={handleSearch}
				class="flex gap-3 mb-6"
			>
				<input
					type="email"
					placeholder="Email address"
					aria-label="Search by email address"
					bind:value={searchEmail}
					class="flex-1 px-4 py-2 rounded-lg border border-resin-charcoal/8 bg-white placeholder:text-resin-muted focus:outline-none focus:border-resin-amber/40 focus:ring-2 focus:ring-resin-amber/15"
				/>
				<button
					type="submit"
					disabled={isSearching}
					class="px-4 py-2 rounded-lg bg-resin-charcoal text-white font-medium hover:bg-resin-forest transition-colors disabled:opacity-50"
				>
					{isSearching ? 'Searching…' : 'Search'}
				</button>
			</form>

			{#if foundUser}
				<div class="p-4 rounded-xl bg-white border border-resin-charcoal/8">
					<div class="flex items-center gap-4 mb-6">
						<div
							class="w-12 h-12 text-lg rounded-full bg-resin-raised text-resin-secondary font-medium flex items-center justify-center"
						>
							{getInitial(foundUser.email)}
						</div>
						<div>
							<p class="font-medium text-resin-charcoal text-lg">
								{foundUser.email.split('@')[0]}
							</p>
							<p class="text-sm text-resin-muted">{foundUser.email}</p>
						</div>
					</div>
					<form action="?/sendRequest" method="POST" use:enhance>
						<input type="hidden" name="addressee_id" value={foundUser.id} />
						<button
							type="submit"
							class="w-full px-4 py-2 rounded-lg bg-resin-charcoal text-white font-medium hover:bg-resin-forest transition-colors"
						>
							Send friend request
						</button>
					</form>
				</div>
			{:else if searchError}
				<div class="p-4 rounded-xl bg-resin-error/8 border border-resin-error/20 text-center">
					<p class="text-resin-error">{searchError}</p>
				</div>
			{/if}
		</div>

		<!-- Friends Sections -->
		{#if data.friends.length > 0}
			<section class="mb-12">
				<h2 class="text-xl font-medium text-resin-charcoal mb-4 flex items-center gap-2">
					<Users size={18} strokeWidth={1.5} class="text-resin-muted" />
					Your friends <span class="tabular-nums text-resin-muted">{data.friends.length}</span>
				</h2>
				<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
					{#each data.friends as friend (friend.id)}
						<div
							class="rounded-xl border border-resin-charcoal/8 bg-resin-paper p-6"
						>
							<div class="flex items-center gap-4 mb-6">
								<div
									class="w-10 h-10 rounded-full bg-resin-raised text-resin-secondary font-medium flex items-center justify-center"
								>
									{getInitial(friend.displayName)}
								</div>
								<div class="flex-1 min-w-0">
									<p class="font-medium text-resin-charcoal">
										{friend.displayName}
									</p>
								</div>
							</div>
							<div class="flex gap-2">
								<button
									on:click={() => openJointPlanModal(friend)}
									class="flex-1 px-4 py-2 text-sm rounded-lg bg-resin-charcoal text-white hover:bg-resin-forest transition-colors font-medium"
								>
									Joint plan
								</button>
								<form
									action="?/removeFriend"
									method="POST"
									use:enhance
									on:submit={(e) => {
										if (!confirm('Remove this friend?')) e.preventDefault();
									}}
									class="flex-1"
								>
									<input type="hidden" name="friendship_id" value={friend.id} />
									<button
										type="submit"
										class="w-full px-4 py-2 text-sm rounded-lg text-resin-error hover:bg-resin-error/8 hover:text-resin-error transition-colors border border-transparent hover:border-resin-error/20"
									>
										Remove
									</button>
								</form>
							</div>
						</div>
					{/each}
				</div>
			</section>
		{/if}

		<!-- Incoming Requests -->
		{#if data.pendingReceived.length > 0}
			<section class="mb-12">
				<h2 class="text-xl font-medium text-resin-charcoal mb-4 flex items-center gap-2">
					<Mail size={18} strokeWidth={1.5} class="text-resin-muted" />
					Requests <span class="tabular-nums text-resin-muted">{data.pendingReceived.length}</span>
				</h2>
				<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
					{#each data.pendingReceived as request (request.id)}
						<div
							class="rounded-xl border border-resin-amber/30 bg-resin-paper p-6"
						>
							<div class="flex items-center gap-4 mb-6">
								<div
									class="w-10 h-10 rounded-full bg-resin-raised text-resin-secondary font-medium flex items-center justify-center"
								>
									{getInitial(request.displayName)}
								</div>
								<div class="flex-1 min-w-0">
									<p class="font-medium text-resin-charcoal">
										{request.displayName}
									</p>
								</div>
							</div>
							<div class="flex gap-2">
								<form action="?/acceptRequest" method="POST" use:enhance class="flex-1">
									<input type="hidden" name="friendship_id" value={request.id} />
									<button
										type="submit"
										class="w-full px-4 py-2 text-sm rounded-lg bg-resin-forest text-white hover:bg-resin-charcoal transition-colors font-medium"
									>
										Accept
									</button>
								</form>
								<form action="?/declineRequest" method="POST" use:enhance class="flex-1">
									<input type="hidden" name="friendship_id" value={request.id} />
									<button
										type="submit"
										class="w-full px-4 py-2 text-sm rounded-lg text-resin-error hover:bg-resin-error/8 hover:text-resin-error transition-colors border border-transparent hover:border-resin-error/20"
									>
										Decline
									</button>
								</form>
							</div>
						</div>
					{/each}
				</div>
			</section>
		{/if}

		<!-- Sent Requests -->
		{#if data.pendingSent.length > 0}
			<section class="mb-12">
				<h2 class="text-xl font-medium text-resin-charcoal mb-4 flex items-center gap-2">
					<Send size={18} strokeWidth={1.5} class="text-resin-muted" />
					Pending <span class="tabular-nums text-resin-muted">{data.pendingSent.length}</span>
				</h2>
				<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
					{#each data.pendingSent as request (request.id)}
						<div
							class="rounded-xl border border-resin-charcoal/8 bg-resin-paper p-6"
						>
							<div class="flex items-center gap-4">
								<div
									class="w-10 h-10 flex-shrink-0 rounded-full bg-resin-raised text-resin-secondary font-medium flex items-center justify-center"
								>
									{getInitial(request.displayName)}
								</div>
								<div class="flex-1 min-w-0">
									<p class="font-medium text-resin-charcoal">
										{request.displayName}
									</p>
									<p class="text-xs text-resin-muted mt-1">Waiting for a response</p>
								</div>
							</div>
						</div>
					{/each}
				</div>
			</section>
		{/if}

		<!-- Empty State -->
		{#if !data.friendsLoadFailed && data.friends.length === 0 && data.pendingReceived.length === 0 && data.pendingSent.length === 0}
			<div
				class="rounded-2xl border border-resin-charcoal/8 bg-resin-paper p-12 text-center"
			>
				<Users size={18} strokeWidth={1.5} class="text-resin-muted mx-auto mb-4" />
				<p class="text-resin-charcoal font-medium mb-2">No friends yet</p>
				<p class="text-resin-muted text-sm">Search by email above to add friends and start collaborating</p>
			</div>
		{/if}
	</div>
</div>

<!-- Joint Plan Modal -->
{#if showJointPlanModal && jointPlanCollaborator}
		<div
			class="fixed inset-0 bg-resin-charcoal/40 flex items-center justify-center z-50"
			on:click={closeJointPlanModal}
			on:keydown={(e) => e.key === 'Escape' && closeJointPlanModal()}
			role="dialog"
			aria-modal="true"
			tabindex="-1"
		>
		<div
			class="bg-resin-paper border border-resin-charcoal/8 rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,0.06)] p-6 max-w-md w-full mx-4"
			role="presentation"
			on:click={(e) => e.stopPropagation()}
		>
			<h3 class="text-2xl font-serif font-normal text-resin-charcoal mb-2">
				Joint plan with {jointPlanCollaborator.displayName}
			</h3>
			<p class="text-resin-muted text-sm mb-6">
				Create a collaborative plan that works with both of your schedules
			</p>

			<form action="?/createJointPlan" method="POST" use:enhance on:submit={closeJointPlanModal}>
				<input type="hidden" name="collaborator_id" value={jointPlanCollaborator.id} />

				<div class="mb-4">
					<label for="joint-plan-text" class="block text-sm font-medium text-resin-charcoal mb-2">What's the plan?</label>
					<textarea
						id="joint-plan-text"
						name="raw_text"
						bind:value={jointPlanText}
						placeholder="What do you want to plan together"
						class="w-full px-4 py-3 rounded-lg border border-resin-charcoal/8 bg-white focus:outline-none focus:border-resin-amber/40 focus:ring-2 focus:ring-resin-amber/15 resize-none"
						rows="4"
						required
					></textarea>
				</div>

				<div class="mb-6">
					<label for="joint-plan-intensity" class="block text-sm font-medium text-resin-charcoal mb-2">
						Intensity: <span class="tabular-nums text-resin-amber-ink">{jointPlanIntensity}%</span>
					</label>
					<input
						id="joint-plan-intensity"
						type="range"
						name="intensity"
						bind:value={jointPlanIntensity}
						min="0"
						max="100"
						class="w-full accent-resin-amber"
					/>
				</div>

				<div class="flex gap-3">
					<button
						type="button"
						on:click={closeJointPlanModal}
						class="flex-1 px-4 py-2 rounded-lg border border-resin-charcoal/8 text-resin-charcoal font-medium hover:bg-resin-raised transition-colors"
					>
						Cancel
					</button>
					<button
						type="submit"
						class="flex-1 px-4 py-2 rounded-lg bg-resin-charcoal text-white font-medium hover:bg-resin-forest transition-colors"
					>
						Create plan
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
