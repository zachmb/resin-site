<script lang="ts">
    import { enhance } from '$app/forms';
    import { FolderOpen, Plus, Trash2 } from 'lucide-svelte';
    import type { PageData, ActionData } from './$types';

    let { data }: { data: PageData } = $props();
    let groups = $state<PageData['groups']>([]);
    let form: ActionData = $state(null);

    $effect(() => {
        // Update local state when data changes (for realtime updates)
        groups = data.groups || [];
    });

    let showCreateGroup = $state(false);
    let newGroupName = $state('');
    let selectedColor = $state('resin-forest');
    let isSubmitting = $state(false);
    let error = $state('');

    const colors = [
        { value: 'resin-forest', label: 'Forest', hex: '#365744' },
        { value: 'resin-amber', label: 'Amber', hex: '#C98042' },
        { value: 'resin-earth', label: 'Earth', hex: '#817568' }
    ];

    function handleCreateResponse({ result }: any) {
        if (result.type === 'success' && result.data?.group) {
            groups = [...groups, result.data.group];
            newGroupName = '';
            selectedColor = 'resin-forest';
            showCreateGroup = false;
            error = '';
        } else if (result.type === 'failure') {
            error = (result.data as any)?.error || 'Could not create the group';
        }
        isSubmitting = false;
    }

    function handleDeleteResponse({ result }: any, groupId: string) {
        if (result.type === 'success') {
            groups = groups.filter((g: any) => g.id !== groupId);
        }
    }

    function confirmDelete(groupId: string) {
        if (!confirm('Delete this group? Notes in the group will not be deleted.')) return;
        // Form will submit after confirmation
        const form = document.getElementById(`delete-form-${groupId}`) as HTMLFormElement;
        form?.submit();
    }
</script>

<svelte:head>
    <title>Note Groups | Resin</title>
</svelte:head>

<main class="flex-grow pt-28 pb-20 px-6 relative z-10 w-full overflow-hidden bg-resin-bg">
    <div class="max-w-4xl mx-auto">
        <!-- Header Section -->
        <div class="mb-12">
            <div class="flex items-center justify-between">
                <div>
                    <h1 class="text-4xl font-serif font-normal text-resin-charcoal mb-2">Note groups</h1>
                    <p class="text-resin-secondary max-w-2xl">Organize your notes by topic or project</p>
                </div>
                <button
                    class="create-btn"
                    onclick={() => (showCreateGroup = !showCreateGroup)}
                    title="Create a new group"
                >
                    <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
                    New group
                </button>
            </div>
        </div>

        {#if showCreateGroup}
            <div class="create-form-container">
                <div class="create-form">
                    <h2 class="text-2xl font-serif font-normal text-resin-charcoal mb-6">New group</h2>

                    <form
                        method="POST"
                        action="?/createGroup"
                        use:enhance={() => {
                            isSubmitting = true;
                            return async ({ result }) => {
                                handleCreateResponse({ result });
                            };
                        }}
                    >
                        <div class="form-group">
                            <label for="groupName" class="form-label">Group name</label>
                            <input
                                id="groupName"
                                type="text"
                                name="name"
                                class="form-input"
                                placeholder="Project ideas"
                                bind:value={newGroupName}
                                disabled={isSubmitting}
                            />
                        </div>

                        <div class="form-group">
                            <label for="color-picker" class="form-label">Color</label>
                            <div class="color-picker" id="color-picker">
                                {#each colors as color (color.value)}
                                    <button
                                        type="button"
                                        onclick={() => selectedColor = color.value}
                                        class="color-button"
                                        style="background-color: {color.hex}; border-color: {selectedColor === color.value ? '#25231F' : 'transparent'}"
                                        title={color.label}
                                        aria-label={color.label}
                                        aria-pressed={selectedColor === color.value}
                                    ></button>
                                {/each}
                            </div>
                            <input type="hidden" name="color" value={selectedColor} />
                        </div>

                        {#if error}
                            <div class="error-message">{error}</div>
                        {/if}

                        <div class="form-actions">
                            <button
                                type="button"
                                class="btn-cancel"
                                onclick={() => {
                                    showCreateGroup = false;
                                    error = '';
                                    newGroupName = '';
                                }}
                                disabled={isSubmitting}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                class="btn-submit"
                                disabled={isSubmitting || !newGroupName.trim()}
                            >
                                {isSubmitting ? 'Creating…' : 'Create group'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        {/if}

        {#if groups.length === 0}
            <div class="empty-state">
                <div class="text-center space-y-4">
                    <FolderOpen size={18} strokeWidth={1.5} class="mx-auto text-resin-muted" />
                    <div>
                        <p class="font-medium text-resin-charcoal">No groups yet</p>
                        <p class="text-sm text-resin-muted mt-1">Create your first group to organize notes</p>
                    </div>
                </div>
            </div>
        {:else}
            <div class="groups-list">
                {#each groups as group (group.id)}
                    <div class="group-item">
                        <div class="group-indicator" style="background-color: {group.color === 'resin-forest' ? '#365744' : group.color === 'resin-amber' ? '#C98042' : '#817568'}"></div>
                        <div class="group-info">
                            <p class="group-name">{group.name}</p>
                            {#if group.description}
                                <p class="group-description">{group.description}</p>
                            {/if}
                        </div>
                        <form
                            id="delete-form-{group.id}"
                            method="POST"
                            action="?/deleteGroup"
                            use:enhance={() => {
                                return async ({ result }) => {
                                    handleDeleteResponse({ result }, group.id);
                                };
                            }}
                        >
                            <input type="hidden" name="groupId" value={group.id} />
                            <button
                                type="submit"
                                class="delete-btn"
                                onclick={(e) => {
                                    if (!confirm('Delete this group? Notes in the group will not be deleted.')) {
                                        e.preventDefault();
                                    }
                                }}
                                title="Delete group"
                                aria-label="Delete group"
                            >
                                <Trash2 size={16} strokeWidth={1.5} />
                            </button>
                        </form>
                    </div>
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

    .color-picker {
        display: flex;
        gap: 12px;
    }

    .color-button {
        width: 32px;
        height: 32px;
        border-radius: 50%;
        border: 2px solid transparent;
        box-shadow: inset 0 0 0 2px #FDFBF7;
        cursor: pointer;
        transition: border-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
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

    .groups-list {
        display: grid;
        gap: 8px;
        width: 100%;
    }

    .group-item {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 16px;
        background: #FDFBF7;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 12px;
        transition: border-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .group-item:hover {
        border-color: rgba(37, 35, 31, 0.16);
    }

    .group-indicator {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .group-info {
        flex: 1;
        min-width: 0;
    }

    .group-name {
        font-size: 15px;
        font-weight: 500;
        color: #25231F;
        margin: 0;
    }

    .group-description {
        font-size: 13px;
        color: #7B7266;
        margin: 4px 0 0 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .delete-btn {
        padding: 8px;
        background: none;
        border: none;
        color: #7B7266;
        cursor: pointer;
        transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms cubic-bezier(0.22, 1, 0.36, 1), transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
        border-radius: 8px;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .delete-btn:hover {
        color: #B4473C;
        background: rgba(180, 71, 60, 0.08);
    }

    .delete-btn:active {
        transform: scale(0.97);
    }
</style>
