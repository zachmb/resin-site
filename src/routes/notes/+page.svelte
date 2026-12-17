<script lang="ts">
    import { CircleCheck } from 'lucide-svelte';
    import NotesEditor from "$lib/components/notes/NotesEditor.svelte";
    import { page } from "$app/stores";
    import { fade } from "svelte/transition";
    import { setCache, clearCache, invalidateCache } from "$lib/utils/cache";
    import { onMount } from "svelte";
    import { createNotesDataManager } from "$lib/services/DataManager";
    import type { DataManager } from "$lib/services/DataManager";

    let { data } = $props();

    // Data manager for notes - handles cache + sync
    let dataManager: DataManager;

    let notes = $state<any[]>([]);
    let profile = $state<any>(null);
    let connections = $state<any>({});
    let sharedWithMe = $state<any[]>([]);
    let friends = $state<any[]>([]);

    // Sync SSR data when navigation occurs
    $effect(() => {
        if (data.notes) notes = data.notes;
        if (data.profile) profile = data.profile;
        if (data.connections) connections = data.connections;
        if (data.sharedWithMe) sharedWithMe = data.sharedWithMe;
        if (data.friends) friends = data.friends;
    });

    let toastMessage = $state("");
    const showToast = (msg: string) => {
        toastMessage = msg;
        setTimeout(() => (toastMessage = ""), 3000);
    };

    let selectedNoteId = $state<string | null>(null);
    let localDrafts = $state<Record<string, string>>({});
    const selectedNoteStorageKey = () => {
        const userId = $page.data.session?.user?.id;
        return userId ? `selectedNoteId:${userId}` : null;
    };
    const draftStorageKey = (noteId: string) => {
        const userId = $page.data.session?.user?.id;
        return userId ? `resin:draft:${userId}:${noteId}` : null;
    };

    // Initialize data manager and load cached data on mount
    onMount(() => {
        // Clear drafts
        localDrafts = {};

        // Restore selected note from localStorage
        const selectionKey = selectedNoteStorageKey();
        const savedNoteId = selectionKey ? localStorage.getItem(selectionKey) : null;
        localStorage.removeItem('selectedNoteId');
        if (savedNoteId) {
            selectedNoteId = savedNoteId;
        }

        // Create data manager with callbacks - used for background sync only
        dataManager = createNotesDataManager(
            // onDataUpdate callback - called when fresh data arrives from API
            (freshData) => {
                if (freshData.notes?.length > 0) {
                    // Logic to prevent stale background sync from overwriting fresh SSR data
                    // If we have an 'id' in the URL, the data must contain that ID to be considered 'fresh'
                    const idParam = $page.url.searchParams.get("id");
                    if (idParam && !freshData.notes.some((n: any) => n.id === idParam)) {
                        console.warn('[notes:page] Stale background sync detected (missing URL ID). Ignoring component update.');
                        return;
                    }
                    notes = freshData.notes;
                }
                if (freshData.profile) profile = freshData.profile;
                if (freshData.connections) connections = freshData.connections;
                if (freshData.sharedWithMe) sharedWithMe = freshData.sharedWithMe;
                if (freshData.friends) friends = freshData.friends;
            },
            // onError callback - silent, we already have server data
            () => {
                console.warn('[notes:page] DataManager sync error (non-critical)');
            },
            $page.data.session?.user?.id
        );

        // Only run background sync - server already gave us initial data
        dataManager.syncInBackground();
    });

    // Open specific note by ID from URL, or restore from localStorage
    $effect(() => {
        if ($page.url.pathname === "/notes") {
            const idParam = $page.url.searchParams.get("id");
            if (idParam) {
                selectedNoteId = idParam;
                const selectionKey = selectedNoteStorageKey();
                if (selectionKey) localStorage.setItem(selectionKey, idParam);
            } else if ($page.url.searchParams.has("reset")) {
                selectedNoteId = notes[0]?.id || "mock";
                const selectionKey = selectedNoteStorageKey();
                if (selectionKey) localStorage.removeItem(selectionKey);
                localDrafts = {};
            }
        }
    });

    // Save selected note ID to localStorage whenever it changes
    $effect(() => {
        if (selectedNoteId && selectedNoteId !== "mock") {
            const selectionKey = selectedNoteStorageKey();
            if (selectionKey) localStorage.setItem(selectionKey, selectedNoteId);
        }
    });

    let activeNote = $derived.by(() => {
        const id = selectedNoteId || (notes.length > 0 ? notes[0].id : "mock");
        const baseNote = notes.find((n: any) => n.id === id) || {
            id: id === "mock" ? "mock" : id,
            title: "New note",
            content: "# New note\n\nStart typing to create a note…",
            created_at: new Date().toISOString(),
        };

        // Check for local draft first, then localStorage, then base note
        let content = localDrafts[id];
        if (!content && !id.startsWith('temp_')) {
            try {
                const storageKey = draftStorageKey(id);
                const saved = storageKey ? localStorage.getItem(storageKey) : null;
                if (saved) {
                    const draft = JSON.parse(saved);
                    content = draft.content;
                }
            } catch (e) {
                console.warn('Failed to load draft from localStorage:', e);
            }
        }

        return {
            ...baseNote,
            content: content ?? baseNote.content,
        };
    });

    const updateActiveNoteContent = (content: string) => {
        const id = activeNote.id;
        localDrafts[id] = content;
    };

    const handleSaveSuccess = async ({
        note,
        isNew,
    }: {
        note: any;
        isNew: boolean;
    }) => {
        // Handle temp ID replacement (from optimistic navigation)
        const tempIdMatch = selectedNoteId?.match(/^temp_/);
        if (tempIdMatch) {
            // Replace temp ID with real ID — carry the draft over BEFORE deleting it.
            localDrafts[note.id] = localDrafts[selectedNoteId!] || '';
            delete localDrafts[selectedNoteId!];
        } else {
            delete localDrafts[note.id];
        }

        selectedNoteId = note.id;
        showToast("Note saved");

        // Update the notes array with the fresh data from server
        const noteIndex = notes.findIndex((n: any) => n.id === note.id);
        if (noteIndex !== -1) {
            notes[noteIndex] = {
                id: note.id,
                title: note.title || notes[noteIndex].title || 'Untitled',
                content: note.content || notes[noteIndex].content || '',
                status: note.status || notes[noteIndex].status || 'draft',
                created_at: notes[noteIndex].created_at,
                updated_at: note.updated_at || new Date().toISOString()
            };
        }
        if (isNew) {
            // New note - check for existing temp or mock draft
            const tempDraft = tempIdMatch ? localDrafts[selectedNoteId!] : localDrafts["mock"];
            const mergedContent = tempDraft || note.content || '';

            notes = [
                {
                    id: note.id,
                    title: note.title || 'Untitled',
                    content: mergedContent,
                    created_at: note.created_at || new Date().toISOString(),
                    status: note.status || 'draft'
                },
                ...notes
            ];

            // Clean up drafts
            if (tempIdMatch && selectedNoteId) delete localDrafts[selectedNoteId];
            if (localDrafts["mock"]) delete localDrafts["mock"];
        }

        // Create new array reference to trigger reactivity
        notes = [...notes];

        // Clear caches and update localStorage immediately
        clearCache();
        invalidateCache('notes');

        if (dataManager) {
            dataManager.updateCache({
                notes,
                profile,
                connections,
                sharedWithMe,
                friends
            });
        }
    };

    const handleSelectNote = (note: any) => {
        selectedNoteId = note.id;
    };

    const handleDeleteNote = async (noteId: string) => {
        // Remove the note from the list immediately
        notes = notes.filter((n: any) => n.id !== noteId);
        // Cache the updated list
        setCache('notes-list', notes, 5 * 60 * 1000);
    };

    const handleAutoSaveUpdate = ({ noteId, title }: { noteId: string; title: string }) => {
        // Update the note's title in the sidebar when autosave detects a title change
        const noteIndex = notes.findIndex((n: any) => n.id === noteId);
        if (noteIndex !== -1) {
            notes[noteIndex].title = title;
            // Trigger reactivity
            notes = [...notes];
        }
    };
</script>

<NotesEditor
    {activeNote}
    {notes}
    {profile}
    userId={$page.data.session?.user?.id ?? null}
    {connections}
    friends={data.friends || []}
    {showToast}
    {updateActiveNoteContent}
    onBack={() => (selectedNoteId = null)}
    onSaveSuccess={handleSaveSuccess}
    onAutoSaveUpdate={handleAutoSaveUpdate}
    onSelectNote={handleSelectNote}
    onDeleteNote={handleDeleteNote}
/>

{#if toastMessage}
    <div
        transition:fade={{ duration: 200 }}
        class="fixed bottom-24 left-1/2 -translate-x-1/2 px-4 py-3 bg-resin-paper border border-resin-charcoal/8 text-resin-charcoal rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.06)] z-[100] font-medium text-sm flex items-center gap-2"
    >
        <CircleCheck size={16} strokeWidth={1.5} class="text-resin-forest" aria-hidden="true" />
        {toastMessage}
    </div>
{/if}
