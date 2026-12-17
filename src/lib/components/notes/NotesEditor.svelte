<script lang="ts">
    import { enhance } from "$app/forms";
    import { Archive, Check, ChevronLeft, ChevronRight, Plus, X, AlertCircle, Trash2, Play } from "lucide-svelte";
    import { parseCommands } from "$lib/utils/commandParser";
    import CommandPalette from "$lib/components/ui/CommandPalette.svelte";
    import ConfirmDeleteModal from "$lib/components/ui/ConfirmDeleteModal.svelte";
    import { onDestroy, onMount, untrack } from "svelte";
    import { invalidateAll, goto } from "$app/navigation";
    import { setCache, invalidateCache, clearCache } from "$lib/utils/cache";

    import ConnectedNotesSection from "./ConnectedNotesSection.svelte";
    import RichNoteEditor from "./RichNoteEditor.svelte";

    let {
        activeNote,
        notes = [],
        profile = null,
        userId = null,
        friends = [],
        connections = {},
        showToast,
        updateActiveNoteContent,
        onBack,
        onSaveSuccess,
        onAutoSaveUpdate,
        onSelectNote,
        onDeleteNote,
    } = $props<{
        activeNote: any;
        notes: any[];
        profile?: any;
        userId?: string | null;
        friends?: any[];
        connections?: Record<string, any>;
        showToast: (msg: string) => void;
        updateActiveNoteContent: (content: string) => void;
        onBack: () => void;
        onSaveSuccess: (result: { note: any; isNew: boolean }) => void;
        onAutoSaveUpdate?: (data: { noteId: string; title: string }) => void;
        onSelectNote: (note: any) => void;
        onDeleteNote?: (noteId: string) => void;
    }>();

    let isSidebarOpen = $state(true);
    let searchQuery = $state('');
    let activeTitle = $state<string>('');
    let lastSaved = $state<Date | null>(null);
    let isSaving = $state(false);
    let saveTimeout: ReturnType<typeof setTimeout>;
    let showShareModal = $state(false);
    let selectedShareFriend: any = $state(null);
    let lastRewardTime = $state<number>(0);
    let activationError = $state<string | null>(null);
    let isRetryingActivation = $state(false);
    let isActivating = $state(false);
    let activatingNoteTitle = $state<string>('');
    let showDeleteModal = $state(false);
    let deleteFormRef = $state<HTMLFormElement | null>(null);
    let deleteScheduledFormRef = $state<HTMLFormElement | null>(null);
    let deleteDraftFormRef = $state<HTMLFormElement | null>(null);
    let today = new Date().toISOString();
    let browserTimezone = $state('UTC');
    let now = $state(new Date()); // For updating relative times
    let timeUpdateInterval: ReturnType<typeof setInterval>;

    onMount(() => {
        browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    });

    // Update relative time display every 30 seconds
    $effect(() => {
        timeUpdateInterval = setInterval(() => {
            now = new Date();
        }, 30000);

        return () => {
            if (timeUpdateInterval) clearInterval(timeUpdateInterval);
        };
    });

    // Cleanup saveTimeout on unmount
    onDestroy(() => {
        if (saveTimeout) clearTimeout(saveTimeout);
        if (timeUpdateInterval) clearInterval(timeUpdateInterval);
    });

    let lastActiveId = $state<string | null>(null);

    $effect(() => {
        // Read dependencies upfront so changes trigger the effect
        const currentId = activeNote?.id;
        const currentTitle = activeNote?.title;
        const currentUpdatedAt = activeNote?.updated_at;
        const currentCreatedAt = activeNote?.created_at;

        // Untrack the writes to prevent cyclic triggers when updating local state 
        untrack(() => {
            // Only update activeTitle if the note ID has actually changed to a DIFFERENT real note
            // Don't overwrite if we're transitioning from 'mock' to a real ID (preserving typed title)
            if (currentId !== lastActiveId) {
                if (lastActiveId !== "mock" || !activeTitle) {
                    activeTitle = currentTitle || '';
                }
                lastActiveId = currentId;
            }
            
            // Update lastSaved to show the actual last update time of the active note
            if (currentUpdatedAt) {
                lastSaved = new Date(currentUpdatedAt);
            } else if (currentCreatedAt) {
                lastSaved = new Date(currentCreatedAt);
            }
        });
    });

    const toggleSidebar = () => {
        isSidebarOpen = !isSidebarOpen;
    };

    const filteredNotes = $derived(
        notes.filter((n: any) => {
            if (!searchQuery) return true;
            const q = searchQuery.toLowerCase();
            return (n.title || '').toLowerCase().includes(q) ||
                   (n.content || '').toLowerCase().includes(q);
        })
    );

    const wordCount = $derived(
        (activeNote?.content || '').trim().split(/\s+/).filter((w: string) => w).length
    );

    const charCount = $derived(
        (activeNote?.content || '').length
    );

    const parsedCommands = $derived(
        parseCommands(activeNote?.content || '')
    );

    const persistDraft = (noteId: string, content: string) => {
        if (noteId.startsWith('temp_') || !userId) return;
        try {
            localStorage.setItem(`resin:draft:${userId}:${noteId}`, JSON.stringify({
                content,
                timestamp: Date.now()
            }));
        } catch (e) {
            console.warn('Failed to persist draft:', e);
        }
    };

    const loadDraft = (noteId: string): string | null => {
        if (noteId.startsWith('temp_') || !userId) return null;
        try {
            const raw = localStorage.getItem(`resin:draft:${userId}:${noteId}`);
            return raw ? JSON.parse(raw).content : null;
        } catch (e) {
            console.warn('Failed to load draft:', e);
            return null;
        }
    };

    const clearDraft = (noteId: string) => {
        if (!userId) return;
        try {
            localStorage.removeItem(`resin:draft:${userId}:${noteId}`);
        } catch (e) {
            console.warn('Failed to clear draft:', e);
        }
    };

    const handleDeleteResult = async (result: any, successMessage: string) => {
        if (result.type !== "success" || !result.data?.success) {
            showToast(result.data?.error || "Could not delete the note");
            return;
        }

        const deletedId = result.data.deletedId || activeNote?.id;
        if (deletedId) {
            clearDraft(deletedId);
            onDeleteNote?.(deletedId);
        }
        showToast(successMessage);
        clearCache();
        await invalidateAll();
    };

    const autoSave = (content: string) => {
        if (!activeNote) return;
        // Update draft in parent immediately regardless of ID (handles 'mock')
        updateActiveNoteContent(content);

        if (activeNote.id === "mock") return;

        // Persist draft to localStorage immediately for safety
        persistDraft(activeNote.id, content);

        clearTimeout(saveTimeout);
        isSaving = true;
        saveTimeout = setTimeout(async () => {
            const formData = new FormData();
            formData.append("id", activeNote.id);
            formData.append("content", content);
            try {
                // Extract title from content before sending
                let extractedTitle = '';
                const lines = content.split("\n");
                for (const line of lines) {
                    const trimmed = line.trim();
                    if (trimmed) {
                        extractedTitle = trimmed
                            .replace(/^#+\s*/, "")
                            .substring(0, 60);
                        break;
                    }
                }

                // Update local state
                const titleChanged = extractedTitle !== activeTitle;
                activeTitle = extractedTitle;

                // Notify parent of title change for sidebar update
                if (titleChanged && onAutoSaveUpdate) {
                    onAutoSaveUpdate({ noteId: activeNote.id, title: extractedTitle });
                }

                // Update cache immediately for snappy UI
                const updatedNote = { ...activeNote, content, title: extractedTitle };
                setCache(`note-${activeNote.id}`, updatedNote, 60000);

                const response = await fetch("/notes?/updateNote", {
                    method: "POST",
                    body: formData,
                });
                if (!response.ok) {
                    console.error("Failed to save note");
                    isSaving = false;
                    return;
                }
                lastSaved = new Date();
                isSaving = false;

                // Clear draft from localStorage after successful save
                clearDraft(activeNote.id);

                // Cache the updated note with title
                const finalNote = { ...activeNote, content, title: extractedTitle };
                setCache(`note-${activeNote.id}`, finalNote, 60000);
            } catch {
                console.error("Auto-save failed");
                isSaving = false;
            }
        }, 300);
    };

    const formatTimeSince = (date: Date | null): string => {
        if (!date) return '';
        const now = new Date();
        const secs = Math.floor((now.getTime() - date.getTime()) / 1000);
        if (secs < 60) return 'Just now';
        if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
        if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
        return `${Math.floor(secs / 86400)}d ago`;
    };

    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString("en-US", {
            weekday: "long",
            month: "short",
            day: "numeric",
        });
    };

</script>

<!-- ── Main Canvas ── -->
<main
    class="w-full h-screen pt-20 pb-4 px-4 sm:px-6 relative z-10 flex flex-col max-w-6xl mx-auto overflow-hidden"
>
    <!-- Header -->
    <div class="flex items-center justify-between mb-3">
        <div>
            <h1 class="text-4xl font-serif font-normal text-resin-charcoal">
                Saved notes
            </h1>
            <p class="text-resin-muted mt-1">{formatDate(today)}</p>
        </div>
    </div>
    <!-- Active Area Split View -->
    <div
        class="flex-1 flex gap-4 relative overflow-hidden transition-colors duration-500"
    >
        <!-- Toggle Button (Desktop only) -->
        <button
            onclick={toggleSidebar}
            class="hidden sm:flex absolute left-0 top-1/2 -translate-y-1/2 z-30 w-8 h-12 bg-resin-paper border border-resin-charcoal/8 rounded-r-lg items-center justify-center text-resin-muted hover:text-resin-charcoal transition-[color,background-color,transform] duration-300 {isSidebarOpen
                ? 'translate-x-80'
                : 'translate-x-0'}"
            title={isSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            aria-label={isSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
        >
            <ChevronRight size={16} strokeWidth={1.5} class="transition-transform duration-300 {isSidebarOpen ? 'rotate-180' : ''}" />
        </button>

        <!-- Sidebar Navigation Drawer -->
        <div
            class="h-full flex-shrink-0 flex flex-col bg-resin-paper rounded-2xl border border-resin-charcoal/8 overflow-hidden transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] {isSidebarOpen
                ? 'w-full sm:w-80 opacity-100 translate-x-0 sm:relative absolute z-20'
                : 'w-0 opacity-0 -translate-x-12 pointer-events-none absolute sm:w-0 sm:relative sm:opacity-0 sm:-translate-x-12'}"
        >
            <!-- Sidebar Header with Search & New Note -->
            <div
                class="p-4 border-b border-resin-charcoal/8 bg-resin-paper space-y-3"
            >
                <div class="flex justify-between items-center">
                    <h2 class="font-medium text-resin-charcoal">Archive</h2>
                    <span
                        class="text-xs tabular-nums text-resin-muted"
                        >{notes.length} saved</span
                    >
                </div>

                <!-- Search Input -->
                <input
                    type="text"
                    placeholder="Search"
                    aria-label="Search notes"
                    bind:value={searchQuery}
                    class="w-full px-3 py-2 rounded-lg border border-resin-charcoal/8 bg-resin-paper text-sm text-resin-charcoal placeholder:text-resin-muted focus:outline-none focus:border-resin-amber/40 focus:bg-white transition-colors"
                />

                <!-- New Note Button -->
                <form method="POST" action="/notes?/createNote" class="w-full" use:enhance={() => {
                    return async ({ result }) => {
                        if (result.type === "success" && result.data?.success) {
                            const newNote = result.data.note;
                            // Call onSaveSuccess to let parent handle the update
                            onSaveSuccess({ note: newNote, isNew: true });
                        } else if (result.type === "failure") {
                            showToast((result.data?.error || "Failed to create note") as string);
                        }
                    };
                }}>
                    <button
                        type="submit"
                        class="w-full px-3 py-2 rounded-lg bg-resin-charcoal text-white font-medium text-sm hover:bg-resin-forest transition-colors flex items-center justify-center gap-2"
                    >
                        <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
                        New note
                    </button>
                </form>
            </div>

            <!-- Notes List -->
            <div class="overflow-y-auto flex-1 p-2 space-y-1 custom-scrollbar">
                {#each filteredNotes.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()) as note (note.id)}
                    {@const noteTitle = !note.title || note.title.toLowerCase().startsWith("untitled") ? (note.content ? note.content.split("\n").map((l: string) => l.trim()).find((l: string) => l && l !== "#")?.replace(/^#+\s*/, "").substring(0, 60) : "Untitled note") : note.title}
                    {@const noteWords = (note.content || '').trim().split(/\s+/).filter((w: string) => w).length}
                    <button
                        class="w-full text-left p-3 rounded-lg transition-colors duration-150 border border-transparent {activeNote?.id ===
                        note.id
                            ? 'bg-resin-raised border-resin-charcoal/8'
                            : 'hover:bg-resin-raised/60'}"
                        onclick={() => {
                            if (window.innerWidth < 640) isSidebarOpen = false;
                            onSelectNote(note);
                        }}
                    >
                        <div class="flex items-center justify-between gap-2 mb-1">
                            <h3
                                class="font-medium text-sm text-resin-charcoal truncate flex-1"
                            >
                                {noteTitle}
                            </h3>
                            {#if note.status === 'scheduled'}
                                <span class="flex flex-shrink-0 items-center gap-1.5 text-xs text-resin-secondary">
                                    <span class="h-1.5 w-1.5 rounded-full bg-resin-amber" aria-hidden="true"></span>Active
                                </span>
                            {:else if note.status === 'canceled'}
                                <span class="flex flex-shrink-0 items-center gap-1.5 text-xs text-resin-error">
                                    <span class="h-1.5 w-1.5 rounded-full bg-resin-error/60" aria-hidden="true"></span>Canceled
                                </span>
                            {/if}
                        </div>
                        <div class="flex justify-between items-center mt-1">
                            <p
                                class="text-xs text-resin-muted truncate mr-2 flex-1"
                            >
                                {note.content
                                    ? note.content.substring(0, 40)
                                    : "No content"}
                            </p>
                        </div>
                        <div class="mt-2 text-right">
                            <span
                                class="text-xs text-resin-muted"
                            >
                                {formatTimeSince(new Date(note.updated_at || note.created_at))}
                            </span>
                        </div>
                    </button>
                {/each}
                {#if notes.length === 0}
                    <div
                        class="flex flex-col items-center justify-center h-full text-center p-6 text-resin-muted"
                    >
                        <Archive size={18} strokeWidth={1.5} class="mb-3" />
                        <p class="text-sm">No saved notes</p>
                        <p class="text-xs mt-1">
                            Start typing to save your first note
                        </p>
                    </div>
                {/if}
            </div>

            <!-- Sync Prompt -->
            {#if profile && !profile.sync_notes}
                <div
                    class="mt-auto p-4 border-t border-resin-charcoal/8"
                >
                    <a
                        href="/account"
                        class="block w-full text-left bg-resin-paper hover:bg-resin-raised p-3 rounded-lg border border-resin-charcoal/8 transition-colors group"
                    >
                        <div class="flex items-center justify-between mb-1">
                            <span
                                class="text-xs font-medium text-resin-charcoal"
                                >Sync is off</span
                            >
                            <ChevronRight size={16} strokeWidth={1.5} class="text-resin-muted group-hover:text-resin-charcoal transition-colors" />
                        </div>
                        <p class="text-xs text-resin-secondary">
                            Connect the Resin app to read and write these notes on any device.
                        </p>
                    </a>
                </div>
            {/if}
        </div>

        <!-- Editor Block -->
        <div
            class="flex-1 flex flex-col w-full bg-resin-paper rounded-2xl border border-resin-charcoal/8 overflow-hidden relative group min-w-0 {isSidebarOpen
                ? 'hidden sm:flex'
                : 'flex'}"
        >
            <!-- Editor Header: Mobile Back Button + Title + Action Buttons -->
            <div
                class="flex-shrink-0 px-4 sm:px-8 py-3 border-b border-resin-charcoal/8 bg-resin-paper h-fit min-h-16"
            >
                <div class="flex items-center justify-between gap-3 h-full">
                    <!-- Mobile Back Button -->
	                    <button
                            aria-label="Back to notes"
	                        onclick={() => {
                            isSidebarOpen = true;
                            onBack();
                        }}
                        class="sm:hidden flex items-center text-resin-muted hover:text-resin-charcoal font-medium text-sm transition-colors shrink-0"
                    >
                        <ChevronLeft size={18} strokeWidth={1.5} />
                    </button>

                    <!-- Title Input -->
                    <input
                        type="text"
                        placeholder="Untitled note"
                        bind:value={activeTitle}
                        oninput={() => {
                            // Trigger autosave when title is typed, even if note is 'mock'
                            // note: content is passed to preserve it while title is being edited
                            autoSave(activeNote?.content || "");
                        }}
                        class="flex-1 text-lg sm:text-xl font-medium text-resin-charcoal bg-transparent focus:outline-none placeholder:text-resin-muted min-w-0 line-clamp-2 overflow-hidden"
                    />

                    <!-- Action Buttons (Compact) -->
                    <div class="flex items-center gap-2 shrink-0">
                        {#if activeNote?.status === 'scheduled'}
                            <!-- Scheduled: Cancel & Delete -->
                            <form
                                method="POST"
                                action="/notes?/cancelNote"
                                class="contents"
                                use:enhance={() => {
                                    return async ({ result }) => {
                                        if (result.type === "success") {
                                            showToast("Plan canceled");
                                        } else if (result.type === "failure") {
                                            showToast(result.data?.error || "Could not cancel the plan");
                                        }
                                    };
                                }}
                            >
                                <input type="hidden" name="id" value={activeNote?.id} />
                                <button
                                    type="submit"
                                    class="px-3 py-1.5 rounded-lg font-medium text-xs sm:text-sm border border-resin-charcoal/8 text-resin-secondary hover:bg-resin-raised transition-colors whitespace-nowrap"
                                    title="Cancel plan"
                                >
                                    Cancel
                                </button>
                            </form>
                            <form
                                method="POST"
                                action="/notes?/deleteNote"
                                bind:this={deleteScheduledFormRef}
                                class="contents"
                                use:enhance={() => {
                                    return async ({ result }) => {
                                        await handleDeleteResult(result, "Plan deleted");
                                    };
                                }}
                            >
                                <input type="hidden" name="id" value={activeNote?.id} />
                                <button
                                    type="button"
                                    onclick={() => {
                                        deleteFormRef = deleteScheduledFormRef;
                                        showDeleteModal = true;
                                    }}
                                    class="px-2 py-1.5 rounded-lg text-resin-muted hover:text-resin-error hover:bg-resin-error/8 border border-resin-charcoal/8 transition-colors"
                                    title="Delete"
                                    aria-label="Delete"
                                >
                                    <Trash2 size={16} strokeWidth={1.5} />
                                </button>
                            </form>
                        {:else if activeNote?.status === 'completed'}
                            <div class="flex items-center gap-1.5 px-2 py-1.5 text-xs sm:text-sm text-resin-forest whitespace-nowrap">
                                <Check size={16} strokeWidth={1.5} aria-hidden="true" /> Completed
                            </div>
                        {:else if activeNote?.status === 'canceled'}
                            <div class="flex items-center gap-1.5 px-2 py-1.5 text-xs sm:text-sm text-resin-error whitespace-nowrap">
                                <X size={16} strokeWidth={1.5} aria-hidden="true" /> Canceled
                            </div>
                        {:else}
                            <!-- Draft: Save, Activate & Delete -->
                            <form
                                method="POST"
                                action="/notes?/saveNote"
                                class="contents"
                                use:enhance={() => {
                                    return async ({ formData, result }) => {
                                        if (result.type === "success" && result.data?.success) {
                                            // Clear all notes-related caches to ensure fresh data on next load
                                            invalidateCache('notes');
                                            clearCache(); // Clear entire cache to be safe

                                            if ((result as any).data?.note) {
                                                setCache(`note-${(result as any).data.note.id}`, (result as any).data.note, 1000); // Very short TTL
                                            }
                                            const now = Date.now();
                                            if (result.data.isNew && now - lastRewardTime > 60000) {
                                                showToast("Saved. You earned 1 stone");
                                                lastRewardTime = now;
                                                localStorage.setItem('recentReward', JSON.stringify({
                                                    text: 'You earned 1 stone for saving',
                                                    icon: 'stone',
                                                    timestamp: now
                                                }));
                                            } else if (!result.data.isNew) {
                                                showToast("Note saved");
                                            }
                                            onSaveSuccess({
                                                note: (result as any).data.note,
                                                isNew: (result as any).data.isNew,
                                            });
                                        } else {
                                            showToast((result as any).data?.error || "Could not save the note");
                                        }
                                    };
                                }}
                            >
                                <input type="hidden" name="id" value={activeNote?.id} />
                                <input type="hidden" name="content" value={activeNote?.content} />
                                <input type="hidden" name="title" value={activeTitle} />
                                <button
                                    type="submit"
                                    class="px-3 py-1.5 rounded-lg font-medium text-xs sm:text-sm border border-resin-charcoal/8 text-resin-charcoal bg-resin-paper hover:bg-resin-raised transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                                    disabled={!(activeNote?.content || "").trim()}
                                    title="Save note"
                                >
                                    Save
                                </button>
                            </form>
                            <form
                                method="POST"
                                action="/notes?/activateNote"
                                class="contents"
                                use:enhance={() => {
                                    // Generate temp session ID and navigate IMMEDIATELY
                                    const tempSessionId = 'temp_' + crypto.randomUUID();
                                    isActivating = true;
                                    activatingNoteTitle = activeTitle || 'Your plan';

                                    // Navigate immediately before server responds
                                    goto(`/amber?scheduling=${tempSessionId}`, { replaceState: true });

                                    return async ({ result }) => {
                                        if (result.type === "success") {
                                            const realSessionId = (result as any).data?.sessionId;
                                            const now = Date.now();
                                            localStorage.setItem('recentReward', JSON.stringify({
                                                text: 'Plan activated. Writing your schedule…',
                                                icon: 'plan',
                                                timestamp: now
                                            }));
                                            // Replace temp ID with real session ID in URL
                                            if (realSessionId) {
                                                history.replaceState({}, '', `/amber?scheduling=${realSessionId}`);
                                                showToast("Plan created. Writing your schedule…");
                                            }
                                            // Keep modal visible while AI is working
                                            // It will be dismissed when the note's tasks are populated
                                        } else {
                                            const resultData = (result as any).data;
                                            activationError = resultData?.error || "Could not activate the plan";
                                            showToast(activationError);
                                            isActivating = false;
                                            // Pro-required is an intentional product boundary, not a broken plan.
                                            // Stay put long enough for the upgrade copy to land.
                                            if (resultData?.code !== "PRO_REQUIRED") {
                                                history.back();
                                            }
                                        }
                                    };
                                }}
                            >
                                <input type="hidden" name="id" value={activeNote?.id} />
                                <input type="hidden" name="noteContent" value={activeNote?.content} />
                                <input type="hidden" name="title" value={activeTitle} />
                                <input type="hidden" name="timezone" value={browserTimezone} />
                                <button
                                    type="submit"
                                    class="px-3 py-1.5 rounded-lg font-medium text-xs sm:text-sm bg-resin-forest text-white hover:bg-resin-charcoal transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap flex items-center gap-1"
                                    disabled={!(activeNote?.content || "").trim()}
                                    title="Activate"
                                >
                                    <Play size={16} strokeWidth={1.5} aria-hidden="true" />
                                    <span class="hidden sm:inline">Activate</span>
                                </button>
                            </form>
                            <form
                                method="POST"
                                action="/notes?/deleteNote"
                                bind:this={deleteDraftFormRef}
                                class="contents"
                                use:enhance={() => {
                                    return async ({ result }) => {
                                        await handleDeleteResult(result, "Note deleted");
                                    };
                                }}
                            >
                                <input type="hidden" name="id" value={activeNote?.id} />
                                <button
                                    type="button"
                                    onclick={() => {
                                        deleteFormRef = deleteDraftFormRef;
                                        showDeleteModal = true;
                                    }}
                                    class="px-2 py-1.5 rounded-lg text-resin-muted hover:text-resin-error hover:bg-resin-error/8 border border-resin-charcoal/8 transition-colors"
                                    title="Delete"
                                    aria-label="Delete"
                                >
                                    <Trash2 size={16} strokeWidth={1.5} />
                                </button>
                            </form>
                        {/if}
                    </div>
                </div>
            </div>

            <!-- Rich Text Editor with URL Detection -->
            <RichNoteEditor
                autofocus
                value={activeNote?.content ===
                "Dump your chaotic thoughts, code snippets, and scattered ideas here..."
                    ? ""
                    : activeNote?.content}
                placeholder="Start a note or a plan"
                oninput={(newVal) => {
                    updateActiveNoteContent(newVal);
                    autoSave(newVal);
                }}
                class="flex-1"
            />

            <!-- Automation Commands Section -->
            {#if parsedCommands.hasCommands}
                <div class="px-6 sm:px-10 py-4 border-t border-resin-charcoal/8">
                    <CommandPalette commands={parsedCommands.commands} />
                </div>
            {/if}

            <!-- Connected Notes Section -->
            {#if activeNote?.id && connections[activeNote.id]}
                <div class="px-6 sm:px-10 py-4 border-t border-resin-charcoal/8">
                    <ConnectedNotesSection
                        outgoing={connections[activeNote.id]?.outgoing || []}
                        incoming={connections[activeNote.id]?.incoming || []}
                        onNavigateToNote={(noteId) => onSelectNote(notes.find((n: any) => n.id === noteId))}
                    />
                </div>
            {/if}

            <!-- Status Bar -->
            <div
                class="flex-shrink-0 px-4 sm:px-8 py-3 border-t border-resin-charcoal/8 bg-resin-paper flex items-center justify-between text-xs text-resin-muted font-mono tabular-nums"
            >
                <div class="flex items-center gap-4">
                    <span>{wordCount} words</span>
                    <span>·</span>
                    <span>{charCount} chars</span>
                </div>
                <div class="text-right">
                    {#if isSaving}
                        <span class="text-resin-secondary">Saving…</span>
                    {:else if lastSaved}
                        <span>Last saved {formatTimeSince(lastSaved)}</span>
                    {:else}
                        <span class="text-resin-muted">Unsaved</span>
                    {/if}
                </div>
            </div>
            <!-- Activation error banner (below status bar) -->
            {#if activationError && activeNote?.status !== 'scheduled' && activeNote?.status !== 'completed' && activeNote?.status !== 'canceled'}
                <div class="px-6 sm:px-10 py-3 bg-resin-error/8 border-t border-resin-error/20">
                    <div class="flex gap-3 items-start">
                        <AlertCircle size={18} strokeWidth={1.5} class="text-resin-error flex-shrink-0 mt-0.5" />
                        <div class="flex-1 min-w-0">
                            <h3 class="text-sm font-medium text-resin-error">Scheduling failed</h3>
                            <p class="text-sm text-resin-error mt-0.5 break-words">{activationError}</p>
                        </div>
                        <button
                            type="button"
                            onclick={() => activationError = null}
                            class="text-resin-error hover:text-resin-charcoal transition-colors flex-shrink-0 mt-0.5"
                            aria-label="Dismiss error"
                        >
                            <X size={16} strokeWidth={1.5} />
                        </button>
                    </div>
                    <div class="flex gap-2 mt-3">
                        <form method="POST" action="/notes?/activateNote" class="flex-1" use:enhance={() => {
                            isRetryingActivation = true;
                            return async ({ result }) => {
                                isRetryingActivation = false;
                                if (result.type === "success") {
                                    activationError = null;
                                    const sessionId = (result as any).data?.sessionId;
                                    if (sessionId) {
                                        await goto(`/amber?scheduling=${sessionId}`);
                                    }
                                } else {
                                    activationError = ((result as any).data?.error || (result as any).error?.message || "Retry failed") as string;
                                }
                            };
                        }}>
                            <input type="hidden" name="id" value={activeNote?.id} />
                            <input type="hidden" name="noteContent" value={activeNote?.content} />
                            <input type="hidden" name="timezone" value={browserTimezone} />
                            <button
                                type="submit"
                                disabled={isRetryingActivation}
                                class="flex-1 px-3 py-1.5 bg-resin-error text-white text-sm font-medium rounded-lg hover:bg-[#9A3B32] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1"
                            >
                                {#if isRetryingActivation}
                                    <svg class="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                    Retrying…
                                {:else}
                                    Retry
                                {/if}
                            </button>
                        </form>
                        <button
                            type="button"
                            onclick={() => activationError = null}
                            class="px-3 py-1.5 bg-resin-error/8 text-resin-error text-sm font-medium rounded-lg hover:bg-resin-error/12 transition-colors"
                        >
                            Dismiss
                        </button>
                    </div>
                </div>
            {/if}
        </div>
    </div>
</main>

<!-- Working Modal - shows while AI is scheduling the plan -->
{#if isActivating}
    <div class="fixed inset-0 bg-resin-charcoal/40 flex items-center justify-center z-50">
        <div class="bg-resin-paper border border-resin-charcoal/8 rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,0.06)] p-6 max-w-sm w-full mx-4 text-center space-y-4">
            <div class="flex justify-center">
                <svg class="animate-spin h-6 w-6 text-resin-amber" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
            </div>
            <div>
                <h2 class="text-xl font-medium text-resin-charcoal mb-2">{activatingNoteTitle}</h2>
                <p class="text-sm text-resin-secondary">Writing your schedule…</p>
                <p class="text-xs text-resin-muted mt-2">This can take a moment. You can close this window.</p>
            </div>
        </div>
    </div>
{/if}

<!-- Delete confirmation modal -->
<ConfirmDeleteModal
    isOpen={showDeleteModal}
    title="Delete this note?"
    message="Deleting this note will permanently remove it. This action cannot be undone."
    onConfirm={() => {
        showDeleteModal = false;
        deleteFormRef?.requestSubmit();
    }}
    onCancel={() => (showDeleteModal = false)}
/>

<!-- Share Modal -->
{#if showShareModal}
    <div
        class="fixed inset-0 bg-resin-charcoal/40 flex items-center justify-center z-50"
        onclick={() => showShareModal = false}
        onkeydown={(e) => e.key === 'Escape' && (showShareModal = false)}
        role="button"
        tabindex="-1"
        aria-label="Close modal"
    >
        <div
            class="bg-resin-paper border border-resin-charcoal/8 rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,0.06)] p-6 max-w-sm w-full mx-4"
            onclick={(e) => e.stopPropagation()}
            onkeydown={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            tabindex="0"
        >
            <h3 class="text-lg font-medium text-resin-charcoal mb-4">Share note</h3>
            <p class="text-sm text-resin-muted mb-4">
                Share this note with a friend for collaborative editing.
            </p>

            <div class="space-y-2 mb-6">
                {#each friends as friend (friend.id)}
                    <form method="POST" action="/notes?/shareNote" use:enhance={() => {
                        showShareModal = false;
                        showToast('Note shared');
                    }}>
                        <input type="hidden" name="note_id" value={activeNote.id} />
                        <input type="hidden" name="shared_with_id" value={friend.id} />
                        <button
                            type="submit"
                            class="w-full text-left px-4 py-3 rounded-lg hover:bg-resin-raised transition-colors border border-resin-charcoal/8 text-resin-charcoal font-medium"
                        >
                            Share with friend
                        </button>
                    </form>
                {/each}
            </div>

            <button
                onclick={() => showShareModal = false}
                class="w-full px-4 py-2 rounded-lg border border-resin-charcoal/8 text-resin-charcoal font-medium hover:bg-resin-raised transition-colors"
            >
                Close
            </button>
        </div>
    </div>
{/if}
