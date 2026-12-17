<script lang="ts">
    import { FileText, FolderOpen, Plus, Trash2, Users } from 'lucide-svelte';
    import { enhance } from "$app/forms";

    let { notes = [], sharedWithMe = [], setActiveNote } = $props<{
        notes: any[];
        sharedWithMe?: any[];
        setActiveNote: (note: any) => void;
    }>();

    let createError = $state('');
    let isCreating = $state(false);

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        const now = new Date();
        const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

        if (seconds < 60) return "just now";
        if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
        if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
        if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
        if (seconds < 2592000) return `${Math.floor(seconds / 604800)}w ago`;
        if (seconds < 31536000) return `${Math.floor(seconds / 2592000)}mo ago`;
        return `${Math.floor(seconds / 31536000)}y ago`;
    };

    const getInitial = (ownerEmail: string): string => {
        return (ownerEmail.charAt(0) || 'U').toUpperCase();
    };
</script>

<main
    class="w-full h-full min-h-screen pt-24 pb-32 px-4 sm:px-6 relative z-10 flex flex-col max-w-4xl mx-auto"
>
    <div class="flex items-center justify-between mb-8">
        <h1 class="text-4xl font-serif font-normal text-resin-charcoal">
            Saved notes
        </h1>
        <div class="flex gap-2">
            <a
                href="/note-groups"
                class="px-4 py-2 bg-resin-paper text-resin-charcoal hover:bg-resin-raised rounded-lg text-sm font-medium transition-colors flex items-center gap-2 border border-resin-charcoal/8"
            >
                <FolderOpen size={16} strokeWidth={1.5} aria-hidden="true" />
                Groups
            </a>
            <form
                method="POST"
                action="?/createNote"
                use:enhance={() => {
                    isCreating = true;
                    createError = '';
                    return async ({ result, update }) => {
                        isCreating = false;
                        if (result.type === "success" && result.data?.note) {
                            setActiveNote(result.data.note);
                            createError = '';
                        } else if (result.type === "failure") {
                            createError = (result.data as any)?.error || 'Could not create the note';
                            console.error('[SavedNotesList] Create error');
                        } else if (result.type === "error") {
                            createError = 'An error occurred while creating the note';
                            console.error('[SavedNotesList] Error');
                        }
                        await update();
                    };
                }}
            >
                <button
                    type="submit"
                    disabled={isCreating}
                    class="px-4 py-2 bg-resin-charcoal text-white rounded-lg text-sm font-medium hover:bg-resin-forest transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
                    {#if isCreating}
                        Creating…
                    {:else}
                        New note
                    {/if}
                </button>
            </form>
            {#if createError}
                <div class="text-resin-error text-sm mt-2 bg-resin-error/8 px-3 py-2 rounded-lg border border-resin-error/20">
                    {createError}
                </div>
            {/if}
        </div>
    </div>

    {#if sharedWithMe && sharedWithMe.length > 0}
        <div class="mb-12">
            <h2 class="text-xl font-medium text-resin-charcoal mb-4 flex items-center gap-2">
                <Users size={18} strokeWidth={1.5} class="text-resin-muted" aria-hidden="true" /> Shared with me
            </h2>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                {#each sharedWithMe as note (note.id)}
                    <div class="group relative">
                        <button
                            onclick={() => setActiveNote(note)}
                            class="w-full text-left bg-resin-paper border border-resin-charcoal/8 rounded-xl p-6 hover:border-resin-charcoal/16 transition-colors h-full flex flex-col group relative"
                        >
                            <div class="flex items-start gap-3 mb-3">
                                <div
                                    class="w-8 h-8 rounded-lg bg-resin-raised text-resin-secondary font-medium flex items-center justify-center text-sm flex-shrink-0"
                                >
                                    {getInitial(note.owner_email || 'U')}
                                </div>
                                <div class="flex-1 min-w-0">
                                    <h3
                                        class="text-sm text-resin-secondary"
                                    >
                                        Shared by {note.owner_email?.split('@')[0] || 'Someone'}
                                    </h3>
                                </div>
                            </div>
                            <h4
                                class="text-lg font-medium text-resin-charcoal mb-2 line-clamp-1"
                            >
                                {note.title || "Untitled"}
                            </h4>
                            <p
                                class="text-resin-secondary text-sm line-clamp-3 mb-4 flex-1"
                            >
                                {note.content.substring(0, 150)}{note.content
                                    .length > 150
                                    ? "…"
                                    : ""}
                            </p>
                            <div
                                class="flex items-center justify-between mt-auto pt-4 border-t border-resin-charcoal/8"
                            >
                                <span
                                    class="text-xs text-resin-muted"
                                    >{formatDate(note.updated_at || note.created_at)}</span
                                >
                                <div class="flex items-center gap-2">
                                    {#if note.status}
                                        <span
                                            class="inline-flex items-center gap-1.5 text-xs text-resin-secondary"
                                        >
                                            <span class="h-1.5 w-1.5 rounded-full {note.status === 'scheduled'
                                                ? 'bg-resin-amber'
                                                : note.status === 'completed'
                                                    ? 'bg-resin-forest'
                                                    : 'bg-resin-earth/60'}" aria-hidden="true"></span>
                                            {note.status.charAt(0).toUpperCase() + note.status.slice(1)}
                                        </span>
                                    {/if}
                                </div>
                            </div>
                        </button>
                    </div>
                {/each}
            </div>
        </div>
    {/if}

    {#if notes.length === 0 && (!sharedWithMe || sharedWithMe.length === 0)}
        <div
            class="bg-resin-paper border border-resin-charcoal/8 rounded-2xl p-12 text-center flex flex-col items-center justify-center"
        >
            <div
                class="w-10 h-10 rounded-lg bg-resin-raised flex items-center justify-center mb-4 text-resin-secondary"
            >
                <FileText size={18} strokeWidth={1.5} />
            </div>
            <h3 class="text-xl font-medium text-resin-charcoal mb-2">
                No notes yet
            </h3>
            <p class="text-resin-muted max-w-sm">
                Brain dumps you write are saved here, along with notes friends share with you.
            </p>
            <form
                method="POST"
                action="?/createNote"
                use:enhance={() => {
                    return async ({ result, update }) => {
                        if (result.type === "success" && result.data?.note) {
                            setActiveNote(result.data.note);
                        }
                        await update();
                    };
                }}
                class="mt-6"
            >
                <button
                    type="submit"
                    class="px-4 py-2 bg-resin-charcoal text-white rounded-lg text-sm font-medium hover:bg-resin-forest transition-colors"
                >
                    Create your first note
                </button>
            </form>
        </div>
    {:else}
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            {#each notes as note (note.id)}
                <div class="group relative">
                    <button
                        onclick={() => setActiveNote(note)}
                        class="w-full text-left bg-resin-paper border border-resin-charcoal/8 rounded-xl p-6 hover:border-resin-charcoal/16 transition-colors h-full flex flex-col group relative"
                    >
                        <h3
                            class="text-lg font-medium text-resin-charcoal mb-2 line-clamp-1"
                        >
                            {note.title || "Untitled"}
                        </h3>
                        <p
                            class="text-resin-secondary text-sm line-clamp-3 mb-4 flex-1"
                        >
                            {note.content.substring(0, 150)}{note.content
                                .length > 150
                                ? "…"
                                : ""}
                        </p>
                        <div
                            class="flex items-center justify-between mt-auto pt-4 border-t border-resin-charcoal/8"
                        >
                            <span
                                class="text-xs text-resin-muted"
                                >{formatDate(note.updated_at || note.created_at)}</span
                            >
                        </div>
                    </button>
                    <!-- Delete button overlay -->
                    <form
                        method="POST"
                        action="?/deleteNote"
                        use:enhance
                        class="absolute bottom-4 right-4 z-10 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                        <input type="hidden" name="id" value={note.id} />
                        <button
                            type="submit"
                            class="p-2 text-resin-muted hover:text-resin-error bg-resin-paper hover:bg-resin-error/8 rounded-lg transition-colors border border-resin-charcoal/8"
                            aria-label="Delete note"
                            onclick={(e) => {
                                if (
                                    !confirm(
                                        "Delete this note?",
                                    )
                                ) {
                                    e.preventDefault();
                                }
                            }}
                        >
                            <Trash2 size={16} strokeWidth={1.5} />
                        </button>
                    </form>
                </div>
            {/each}
        </div>
    {/if}
</main>
