<script lang="ts">
    import { ChevronRight, Flame, UserPlus, Users } from "lucide-svelte";
    
    let { data } = $props();
    let groups = $derived(data.groups || []);

    let showCreateForm = $state(false);
    let formData = $state({ name: '', description: '' });
    let isSubmitting = $state(false);
    let error = $state('');

    async function handleCreateGroup() {
        error = '';
        if (!formData.name.trim()) {
            error = 'Group name is required';
            return;
        }

        isSubmitting = true;
        try {
            const response = await fetch('/api/groups/create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });

            const result = await response.json();

            if (!response.ok) {
                error = result.error || 'Could not create the group';
                return;
            }

            // Reset form and refresh page
            formData = { name: '', description: '' };
            showCreateForm = false;
            window.location.reload();
        } catch (e) {
            error = 'An error occurred. Please try again.';
            console.error(e);
        } finally {
            isSubmitting = false;
        }
    }
</script>

<svelte:head>
    <title>Focus Groups | Resin</title>
</svelte:head>

<main class="flex-grow pt-28 pb-20 px-6 relative z-10 w-full overflow-hidden bg-resin-bg">
    <div class="max-w-6xl mx-auto">
        <!-- Header Section -->
        <div class="mb-12">
            <div class="flex items-center justify-between gap-6">
                <div>
                    <h1 class="text-4xl font-serif font-normal text-resin-charcoal mb-2">Focus groups</h1>
                    <p class="text-resin-secondary max-w-2xl">Focus alongside friends, keep each other accountable and take on shared challenges.</p>
                </div>
                <button
                    class="create-btn"
                    onclick={() => (showCreateForm = !showCreateForm)}
                    title="Create a new group"
                >
                    <UserPlus size={16} strokeWidth={1.5} aria-hidden="true" />
                    Create group
                </button>
            </div>
        </div>

    {#if showCreateForm}
        <div class="create-form-container">
            <div class="create-form">
                <h2 class="text-2xl font-serif font-normal text-resin-charcoal mb-6">New group</h2>

                <div class="form-group">
                    <label for="groupName" class="form-label">Group name</label>
                    <input
                        id="groupName"
                        type="text"
                        class="form-input"
                        placeholder="Morning focus group"
                        bind:value={formData.name}
                        disabled={isSubmitting}
                    />
                </div>

                <div class="form-group">
                    <label for="groupDesc" class="form-label">Description</label>
                    <textarea
                        id="groupDesc"
                        class="form-input"
                        placeholder="Optional"
                        bind:value={formData.description}
                        disabled={isSubmitting}
                        rows="3"
                    ></textarea>
                </div>

                {#if error}
                    <div class="error-message">{error}</div>
                {/if}

                <div class="form-actions">
                    <button
                        class="btn-cancel"
                        onclick={() => {
                            showCreateForm = false;
                            error = '';
                            formData = { name: '', description: '' };
                        }}
                        disabled={isSubmitting}
                    >
                        Cancel
                    </button>
                    <button
                        class="btn-submit"
                        onclick={handleCreateGroup}
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? 'Creating…' : 'Create group'}
                    </button>
                </div>
            </div>
        </div>
    {/if}

    {#if data.groupsLoadFailed}
        <div class="empty-state" role="alert">
            <div class="text-center space-y-4 flex flex-col items-center">
                <Users size={18} strokeWidth={1.5} class="text-resin-muted" />
                <div>
                    <p class="font-medium text-resin-charcoal">Groups couldn't be loaded</p>
                    <p class="text-sm text-resin-muted mt-1">Your groups are still safe. Refresh to try again.</p>
                </div>
                <button class="btn-submit" onclick={() => window.location.reload()}>Try again</button>
            </div>
        </div>
    {:else if groups.length === 0}
        <div class="empty-state">
            <div class="text-center space-y-4 flex flex-col items-center">
                <Users size={18} strokeWidth={1.5} class="text-resin-muted" />
                <div>
                    <p class="font-medium text-resin-charcoal">No groups yet</p>
                    <p class="text-sm text-resin-muted mt-1">Create one or ask a friend to invite you</p>
                </div>
            </div>
        </div>
    {:else}
        <div class="groups-grid">
            {#each groups as group (group.id)}
                <a href="/groups/{group.id}" class="group-card">
                    <div class="card-content">
                        <div class="group-header">
                            <div>
                                <h2 class="text-xl font-medium text-resin-charcoal">{group.name}</h2>
                                {#if group.description}
                                    <p class="group-description mt-2">{group.description}</p>
                                {/if}
                            </div>
                            <span class="role-badge">{group.userRole ? group.userRole.charAt(0).toUpperCase() + group.userRole.slice(1) : ''}</span>
                        </div>

                        <div class="divider"></div>

                        <div class="group-stats-row">
                            <div class="stat">
                                {#if group.membersLoadFailed}
                                    <span class="stat-number" title="Member list unavailable">—</span>
                                    <span class="stat-label">Members unavailable</span>
                                {:else}
                                    <span class="stat-number">{group.members.length}</span>
                                    <span class="stat-label">Member{group.members.length !== 1 ? 's' : ''}</span>
                                {/if}
                            </div>
                            <div class="stat">
                                <span class="stat-label-small">Joined</span>
                                <span class="stat-date">{new Date(group.joinedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                            </div>
                        </div>

                        {#if !group.membersLoadFailed}
                        <div class="group-stats-secondary">
                            <p class="text-xs text-resin-muted mb-2">Member streaks</p>
                            <div class="member-streaks-list">
                                {#each group.members.slice(0, 4) as member (member.userId)}
                                    <div class="member-streak-item">
                                        <p class="member-name-short">{member.displayName}</p>
                                        <span class="streak-badge" title="Day streak"><Flame size={16} strokeWidth={1.5} aria-hidden="true" />{member.currentStreak || 0}</span>
                                    </div>
                                {/each}
                                {#if group.members.length > 4}
                                    <div class="member-streak-item placeholder">
                                        <span>+{group.members.length - 4} more</span>
                                    </div>
                                {/if}
                            </div>
                        </div>
                        {/if}

                        <div class="card-footer">
                            <span class="view-link">View group <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" /></span>
                        </div>
                    </div>
                </a>
            {/each}
        </div>
    {/if}
    </div>
</main>

<style>
    .create-btn {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 16px;
        background: #25231F;
        color: white;
        border: none;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
        white-space: nowrap;
        flex-shrink: 0;
    }

    .create-btn:hover:not(:disabled) {
        background: #365744;
    }

    .create-btn:active:not(:disabled) {
        transform: scale(0.98);
    }

    .create-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .create-form-container {
        position: fixed;
        inset: 0;
        background: rgba(37, 35, 31, 0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 50;
    }

    .create-form {
        background: #FDFBF7;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 16px;
        padding: 24px;
        max-width: 448px;
        width: 90%;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.06);
        animation: slideUp 300ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    @keyframes slideUp {
        from {
            opacity: 0;
            transform: translateY(8px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .form-group {
        margin-bottom: 20px;
    }

    .form-label {
        display: block;
        font-size: 14px;
        font-weight: 500;
        color: #25231F;
        margin-bottom: 8px;
    }

    .form-input {
        width: 100%;
        padding: 8px 12px;
        background: white;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 8px;
        font-size: 14px;
        font-family: inherit;
        transition: border-color 150ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 150ms cubic-bezier(0.22, 1, 0.36, 1);
        box-sizing: border-box;
    }

    .form-input:focus {
        outline: none;
        border-color: rgba(201, 128, 66, 0.4);
        box-shadow: 0 0 0 3px rgba(201, 128, 66, 0.15);
    }

    .form-input:disabled {
        background: #EFE9DF;
        cursor: not-allowed;
    }

    .error-message {
        padding: 12px;
        background: rgba(180, 71, 60, 0.08);
        color: #B4473C;
        border: 1px solid rgba(180, 71, 60, 0.2);
        border-radius: 8px;
        font-size: 14px;
        margin-bottom: 16px;
    }

    .form-actions {
        display: flex;
        gap: 12px;
        margin-top: 24px;
    }

    .btn-cancel,
    .btn-submit {
        flex: 1;
        padding: 8px 16px;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .btn-cancel {
        background: #FDFBF7;
        border: 1px solid rgba(37, 35, 31, 0.08);
        color: #25231F;
    }

    .btn-cancel:hover:not(:disabled) {
        background: #EFE9DF;
    }

    .btn-submit {
        background: #25231F;
        border: 1px solid transparent;
        color: white;
    }

    .btn-submit:hover:not(:disabled) {
        background: #365744;
    }

    .btn-cancel:disabled,
    .btn-submit:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }

    .groups-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
        gap: 16px;
        width: 100%;
    }

    .group-card {
        position: relative;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        text-decoration: none;
        color: inherit;
        background: #FDFBF7;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 16px;
        transition: border-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .group-card:hover {
        border-color: rgba(37, 35, 31, 0.16);
    }

    .card-content {
        display: flex;
        flex-direction: column;
        padding: 24px;
        flex: 1;
    }

    .group-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        margin-bottom: 16px;
    }

    .group-header h2 {
        flex: 1;
        margin: 0;
        line-height: 1.3;
    }

    .role-badge {
        padding: 2px 8px;
        background: #EFE9DF;
        color: #5E554A;
        border-radius: 6px;
        font-size: 12px;
        white-space: nowrap;
        flex-shrink: 0;
    }

    .group-description {
        font-size: 14px;
        color: #5E554A;
        line-height: 1.5;
        margin: 0;
    }

    .divider {
        height: 1px;
        background: rgba(37, 35, 31, 0.08);
        margin: 16px 0;
    }

    .group-stats-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
        margin-bottom: 16px;
    }

    .stat {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .stat-number {
        font-size: 24px;
        font-weight: 500;
        color: #25231F;
        font-variant-numeric: tabular-nums;
    }

    .stat-label,
    .stat-label-small {
        font-size: 12px;
        color: #7B7266;
    }

    .stat-date {
        font-size: 14px;
        font-weight: 500;
        color: #25231F;
        font-variant-numeric: tabular-nums;
    }

    .group-stats-secondary {
        flex: 1;
        margin-top: 8px;
    }

    .member-streaks-list {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 8px;
    }

    .member-streak-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 8px 12px;
        background: #EFE9DF;
        border-radius: 8px;
    }

    .member-streak-item.placeholder {
        justify-content: center;
        background: transparent;
        border: 1px dashed rgba(37, 35, 31, 0.16);
        font-size: 12px;
        color: #7B7266;
    }

    .member-name-short {
        font-size: 12px;
        color: #25231F;
        margin: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        flex: 1;
    }

    .streak-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 12px;
        font-weight: 500;
        color: #5E554A;
        white-space: nowrap;
        margin-left: 4px;
        font-variant-numeric: tabular-nums;
    }

    .card-footer {
        padding-top: 12px;
        margin-top: 16px;
        border-top: 1px solid rgba(37, 35, 31, 0.08);
    }

    .view-link {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 14px;
        font-weight: 500;
        color: #365744;
        transition: color 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .group-card:hover .view-link {
        color: #25231F;
    }

    .empty-state {
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 320px;
        width: 100%;
        background: #FDFBF7;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 16px;
    }
</style>
