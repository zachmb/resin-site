<script lang="ts">
    import { invalidateAll } from '$app/navigation';
    import { ArrowLeft, Calendar, Clock, FileText, Link2, Timer, Trees } from 'lucide-svelte';

    let { data, form } = $props();

    // Tab state
    let activeTab = $state('notes');

    // Notes form state
    let newNoteTitle = $state('');
    let newNoteContent = $state('');
    let newNoteColor = $state('amber');
    let addingNote = $state(false);

    // Focus session state
    let focusTitle = $state('');
    let focusDate = $state('');
    let focusTime = $state('');
    let focusDuration = $state('25');
    let schedulingSession = $state(false);
    let startingNow = $state(false);
    let focusStartError = $state('');
    let groupActionError = $state('');

    // Generated invite link
    let inviteLinkOpen = $state(false);
    let inviteLoading = $state(false);
    let inviteLink = $state('');

    // Member color palette (deterministic from index)
    const memberColors = [
        '#C98042', // amber
        '#365744', // forest
        '#9A5F2B', // dark amber
        '#817568', // earth
        '#4F6B4A', // moss
        '#6E4F36', // bark
        '#25231F'  // charcoal
    ];

    function getMemberColor(index: number): string {
        return memberColors[index % memberColors.length];
    }

    async function postGroupAction(action: string, formData: FormData): Promise<Response | null> {
        try {
            return await fetch(action, { method: 'POST', body: formData });
        } catch {
            return null;
        }
    }

    async function handleAddNote() {
        if (!newNoteTitle.trim() || !newNoteContent.trim()) return;

        addingNote = true;
        groupActionError = '';
        const formData = new FormData();
        formData.append('title', newNoteTitle);
        formData.append('content', newNoteContent);
        formData.append('color', newNoteColor);

        const response = await postGroupAction('?/addNote', formData);

        addingNote = false;

        if (response?.ok) {
            newNoteTitle = '';
            newNoteContent = '';
            newNoteColor = 'amber';
            await invalidateAll();
        } else {
            groupActionError = 'The note could not be added. Please try again.';
        }
    }

    async function handleScheduleSession() {
        if (!focusTitle.trim() || !focusDate || !focusTime) return;

        schedulingSession = true;
        groupActionError = '';
        const startDateTime = new Date(`${focusDate}T${focusTime}`).toISOString();

        const formData = new FormData();
        formData.append('title', focusTitle);
        formData.append('start_time', startDateTime);
        formData.append('duration_minutes', focusDuration);

        const response = await postGroupAction('?/scheduleSession', formData);

        schedulingSession = false;

        if (response?.ok) {
            focusTitle = '';
            focusDate = '';
            focusTime = '';
            focusDuration = '25';
            await invalidateAll();
        } else {
            groupActionError = 'The focus session could not be scheduled. Please try again.';
        }
    }

    async function handleStartNow(title = 'Group focus session', durationMinutes = 25) {
        if (startingNow) return;

        startingNow = true;
        focusStartError = '';
        try {
            const protectionResponse = await fetch('/api/focus', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title,
                    durationMinutes,
                    groupId: data.group.id
                })
            });

            if (!protectionResponse.ok) {
                focusStartError = 'Could not start protection for the group. Please retry in a moment.';
                return;
            }

            const formData = new FormData();
            formData.append('title', title);
            formData.append('duration_minutes', String(durationMinutes));
            const sessionResponse = await postGroupAction('?/startNowSession', formData);

            if (sessionResponse?.ok) {
                await invalidateAll();
            } else {
                focusStartError = 'Protection started, but the group card did not refresh. Reload to see it.';
            }
        } catch {
            focusStartError = 'Could not start protection for the group. Please retry in a moment.';
        } finally {
            startingNow = false;
        }
    }

    async function handleGenerateInvite() {
        inviteLoading = true;
        groupActionError = '';
        const formData = new FormData();

        const response = await postGroupAction('?/generateGroupInvite', formData);

        inviteLoading = false;

        if (response?.ok) {
            const result = await response.json().catch(() => null);
            if (typeof result?.data?.inviteUrl === 'string') {
                inviteLink = `${window.location.origin}${result.data.inviteUrl}`;
            } else {
                groupActionError = 'The invite link response was invalid. Please try again.';
            }
        } else {
            groupActionError = 'The invite link could not be generated. Please try again.';
        }
    }

    function formatDateTime(dateString: string): string {
        return new Date(dateString).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
    }
</script>

<div class="group-detail-container">
    <!-- Header -->
    <div class="group-header">
        <div class="header-top">
            <a href="/groups" class="back-button"><ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" /> Back</a>
            {#if data.userRole === 'admin'}
                <button class="admin-badge" onclick={() => inviteLinkOpen = !inviteLinkOpen}>
                    <Link2 size={16} strokeWidth={1.5} aria-hidden="true" /> Share group
                </button>
            {/if}
        </div>
        <h1 class="group-title">{data.group.name}</h1>
        {#if data.group.description}
            <p class="group-description">{data.group.description}</p>
        {/if}
        <div class="members-count tabular-nums">{data.members.length} member{data.members.length !== 1 ? 's' : ''}</div>
    </div>

    {#if data.partialLoadFailed}
        <div class="mx-auto mb-6 max-w-4xl rounded-xl border border-resin-amber/30 bg-resin-amber/8 px-5 py-4 text-center text-sm text-resin-charcoal" role="alert">
            Some group activity could not be loaded. Avoid making changes until the page refreshes successfully.
            <button class="ml-2 font-medium underline" onclick={() => window.location.reload()}>Refresh</button>
        </div>
    {/if}

    {#if groupActionError}
        <div class="mx-auto mb-6 max-w-4xl rounded-xl border border-resin-error/20 bg-resin-error/8 px-5 py-4 text-center text-sm text-resin-error" role="alert">
            {groupActionError}
        </div>
    {/if}

    {#if form?.error}
        <div class="mx-auto mb-6 max-w-4xl rounded-xl border border-resin-error/20 bg-resin-error/8 px-5 py-4 text-center text-sm text-resin-error" role="alert">
            {form.error}
        </div>
    {/if}

    {#if inviteLinkOpen && data.userRole === 'admin'}
        <div class="invite-modal">
            <div class="invite-content">
                <h3>Share invite link</h3>
                <button
                    class="btn-generate"
                    onclick={handleGenerateInvite}
                    disabled={inviteLoading}
                >
                    {inviteLoading ? 'Generating…' : 'Generate link'}
                </button>
                {#if inviteLink}
                    <div class="invite-link-box">
                        <input type="text" readonly value={inviteLink} class="invite-link-input" />
                        <button
                            onclick={() => {
                                navigator.clipboard.writeText(inviteLink);
                            }}
                            class="btn-copy"
                        >
                            Copy
                        </button>
                    </div>
                {/if}
                <button
                    class="btn-close"
                    onclick={() => {
                        inviteLinkOpen = false;
                        inviteLink = '';
                    }}
                >
                    Close
                </button>
            </div>
        </div>
    {/if}

    <!-- Tabs -->
    <div class="tabs">
        <button
            class="tab-button {activeTab === 'notes' ? 'active' : ''}"
            onclick={() => (activeTab = 'notes')}
        >
            <FileText size={16} strokeWidth={1.5} aria-hidden="true" /> Notes
        </button>
        <button
            class="tab-button {activeTab === 'forest' ? 'active' : ''}"
            onclick={() => (activeTab = 'forest')}
        >
            <Trees size={16} strokeWidth={1.5} aria-hidden="true" /> Forest
        </button>
        <button
            class="tab-button {activeTab === 'focus' ? 'active' : ''}"
            onclick={() => (activeTab = 'focus')}
        >
            <Timer size={16} strokeWidth={1.5} aria-hidden="true" /> Focus
        </button>
    </div>

    <!-- TAB: NOTES -->
    {#if activeTab === 'notes'}
        <div class="tab-content">
            <section class="notes-section">
                <div class="section-title">Shared notes</div>
                <form class="add-note-form" onsubmit={(e) => { e.preventDefault(); handleAddNote(); }}>
                    <input
                        type="text"
                        placeholder="Title"
                        bind:value={newNoteTitle}
                        class="note-input"
                        disabled={addingNote}
                    />
                    <textarea
                        placeholder="Write a note"
                        bind:value={newNoteContent}
                        class="note-textarea"
                        disabled={addingNote}
                        rows="3"
                    ></textarea>
                    <div class="note-form-footer">
                        <select bind:value={newNoteColor} class="note-color-select" disabled={addingNote} aria-label="Note color">
                            <option value="amber">Amber</option>
                            <option value="green">Forest</option>
                            <option value="blue">Stone</option>
                            <option value="purple">Clay</option>
                        </select>
                        <button type="submit" class="btn-add-note" disabled={addingNote || !newNoteTitle.trim() || !newNoteContent.trim()}>
                            {addingNote ? 'Adding…' : 'Add note'}
                        </button>
                    </div>
                </form>

                <div class="notes-grid">
                    {#each data.notes as note (note.id)}
                        <div class="note-card note-{note.color}">
                            <h3 class="note-title">{note.title}</h3>
                            <p class="note-content">{note.content}</p>
                            <div class="note-meta">
                                <span class="note-author">{note.authorName}</span>
                                <span class="note-date">{new Date(note.created_at).toLocaleDateString()}</span>
                            </div>
                        </div>
                    {/each}
                </div>
            </section>
        </div>
    {/if}

    <!-- TAB: FOREST -->
    {#if activeTab === 'forest'}
        <div class="tab-content">
            <section class="forest-section">
                <div class="section-title">Shared forest</div>

                {#if data.members.length > 0}
                    <div class="member-legend">
                        <p class="legend-label">Member colors</p>
                        <div class="legend-items">
                            {#each data.members as member, idx (member.userId)}
                                <div class="legend-item">
                                    <div class="legend-dot" style="background-color: {getMemberColor(idx)}"></div>
                                    <span>{member.displayName}</span>
                                </div>
                            {/each}
                        </div>
                    </div>
                {/if}

                <div class="trees-grid">
                    {#each data.members as member, memberIdx (member.userId)}
                        <div class="member-section">
                            <h3 class="member-name">{member.displayName}</h3>
                            <div class="trees-container">
                                {#if (data.memberSessionCounts[member.userId] ?? 0) > 0}
                                    <div class="session-count" style="border-color: {getMemberColor(memberIdx)}">
                                        <strong>{data.memberSessionCounts[member.userId]}</strong>
                                        <span>completed group {data.memberSessionCounts[member.userId] === 1 ? 'session' : 'sessions'}</span>
                                    </div>
                                {:else}
                                    <div class="no-trees">No completed group sessions yet</div>
                                {/if}
                            </div>
                        </div>
                    {/each}
                </div>
            </section>
        </div>
    {/if}

    <!-- TAB: FOCUS -->
    {#if activeTab === 'focus'}
        <div class="tab-content">
            <section class="focus-section">
                <div class="section-title">Group focus sessions</div>

                {#if data.userRole === 'admin'}
                    <div class="focus-admin-panel">
                        <div class="start-now-panel">
                            <button class="btn-start-now" onclick={() => handleStartNow()} disabled={startingNow}>
                                {startingNow ? 'Protecting group…' : 'Start a protected session'}
                            </button>
                            {#if focusStartError}
                                <p class="focus-start-error">{focusStartError}</p>
                            {/if}
                        </div>

                        <form class="schedule-form" onsubmit={(e) => { e.preventDefault(); handleScheduleSession(); }}>
                            <h3>Schedule a reminder</h3>
                            <input
                                type="text"
                                placeholder="Session title"
                                bind:value={focusTitle}
                                class="form-input"
                                disabled={schedulingSession}
                            />
                            <input
                                type="date"
                                bind:value={focusDate}
                                class="form-input"
                                disabled={schedulingSession}
                            />
                            <input
                                type="time"
                                bind:value={focusTime}
                                class="form-input"
                                disabled={schedulingSession}
                            />
                            <select bind:value={focusDuration} class="form-input" disabled={schedulingSession}>
                                <option value="15">15 minutes</option>
                                <option value="25">25 minutes</option>
                                <option value="45">45 minutes</option>
                                <option value="60">1 hour</option>
                            </select>
                            <button type="submit" class="btn-schedule" disabled={schedulingSession || !focusTitle.trim() || !focusDate || !focusTime}>
                                {schedulingSession ? 'Saving…' : 'Save reminder'}
                            </button>
                        </form>
                    </div>
                {/if}

                {#if data.activeFocusSessions.length > 0}
                    <div class="sessions-list">
                        <h3 class="sessions-heading"><span class="amber-drop" aria-hidden="true"></span> Active sessions</h3>
                        {#each data.activeFocusSessions as session (session.id)}
                            <div class="session-card active">
                                <div class="session-header">
                                    <h4>{session.title}</h4>
                                    <span class="badge-live"><span class="amber-drop" aria-hidden="true"></span>Live</span>
                                </div>
                                <p class="session-time">{formatDateTime(session.start_time)}</p>
                                <p class="session-duration">{session.duration_minutes} min focus</p>
                                <div class="session-participants">
                                    {session.group_session_participants?.length || 0} joined
                                </div>
                                <form method="POST" class="session-action">
                                    <button
                                        formaction="?/joinSession"
                                        name="session_id"
                                        value={session.id}
                                        class="btn-join"
                                    >
                                        Join now
                                    </button>
                                </form>
                            </div>
                        {/each}
                    </div>
                {/if}

                {#if data.missedFocusSessions.length > 0}
                    <div class="sessions-list">
                        <h3 class="sessions-heading"><Clock size={16} strokeWidth={1.5} aria-hidden="true" /> Ready to start</h3>
                        {#each data.missedFocusSessions as session (session.id)}
                            <div class="session-card missed">
                                <div class="session-header">
                                    <h4>{session.title}</h4>
                                    <span class="badge-waiting">Not protected yet</span>
                                </div>
                                <p class="session-time">Was planned for {formatDateTime(session.start_time)}</p>
                                <p class="session-duration">{session.duration_minutes} min focus</p>
                                <p class="session-warning">This was only a reminder. Start it now to protect everyone’s devices.</p>
                                {#if data.userRole === 'admin'}
                                    <button
                                        class="btn-start-small"
                                        onclick={() => handleStartNow(session.title, session.duration_minutes)}
                                        disabled={startingNow}
                                    >
                                        {startingNow ? 'Protecting…' : 'Start protected now'}
                                    </button>
                                {:else}
                                    <p class="session-warning">Ask an admin to start protected focus when the group is ready.</p>
                                {/if}
                            </div>
                        {/each}
                    </div>
                {/if}

                {#if data.scheduledFocusSessions.length > 0}
                    <div class="sessions-list">
                        <h3 class="sessions-heading"><Calendar size={16} strokeWidth={1.5} aria-hidden="true" /> Scheduled sessions</h3>
                        {#each data.scheduledFocusSessions as session (session.id)}
                            <div class="session-card scheduled">
                                <div class="session-header">
                                    <h4>{session.title}</h4>
                                </div>
                                <p class="session-time">{formatDateTime(session.start_time)}</p>
                                <p class="session-duration">{session.duration_minutes} min focus</p>
                                <form method="POST" class="session-action">
                                    <button
                                        formaction="?/joinSession"
                                        name="session_id"
                                        value={session.id}
                                        class="btn-prejoin"
                                    >
                                        Pre-join
                                    </button>
                                </form>
                            </div>
                        {/each}
                    </div>
                {/if}

                {#if data.focusSessions.length === 0}
                    <div class="empty-state">No sessions yet</div>
                {/if}
            </section>
        </div>
    {/if}
</div>

<style>
    .group-detail-container {
        max-width: 1200px;
        margin: 0 auto;
        padding: 112px 24px 80px;
    }

    .group-header {
        margin-bottom: 40px;
    }

    .header-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 20px;
    }

    .back-button,
    .admin-badge {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        text-decoration: none;
        cursor: pointer;
        transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .back-button {
        color: #5E554A;
    }

    .back-button:hover {
        color: #25231F;
        background: #EFE9DF;
    }

    .admin-badge {
        background: #FDFBF7;
        color: #25231F;
        border: 1px solid rgba(37, 35, 31, 0.08);
    }

    .admin-badge:hover {
        background: #EFE9DF;
    }

    .group-title {
        font-family: var(--font-serif);
        font-size: 40px;
        line-height: 1.1;
        font-weight: 400;
        color: #25231F;
        margin: 0 0 12px 0;
    }

    .group-description {
        font-size: 16px;
        color: #5E554A;
        margin: 0 0 16px 0;
    }

    .members-count {
        font-size: 14px;
        color: #7B7266;
    }

    .invite-modal {
        position: fixed;
        inset: 0;
        background: rgba(37, 35, 31, 0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 50;
    }

    .invite-content {
        background: #FDFBF7;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 16px;
        padding: 24px;
        width: 90%;
        max-width: 400px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.06);
    }

    .invite-content h3 {
        margin: 0 0 16px 0;
        color: #25231F;
        font-size: 18px;
        font-weight: 500;
    }

    .btn-generate,
    .btn-add-note,
    .btn-schedule,
    .btn-start-small {
        padding: 8px 16px;
        background: #25231F;
        color: white;
        border: none;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .btn-generate {
        width: 100%;
        margin-bottom: 16px;
    }

    .btn-generate:hover:not(:disabled),
    .btn-add-note:hover:not(:disabled),
    .btn-schedule:hover:not(:disabled),
    .btn-start-small:hover:not(:disabled) {
        background: #365744;
    }

    .btn-generate:disabled,
    .btn-add-note:disabled,
    .btn-schedule:disabled,
    .btn-start-small:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .invite-link-box {
        display: flex;
        gap: 8px;
        margin-bottom: 16px;
    }

    .invite-link-input {
        flex: 1;
        padding: 8px 12px;
        background: white;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 8px;
        font-size: 12px;
        font-family: ui-monospace, monospace;
    }

    .btn-copy,
    .btn-close {
        padding: 8px 16px;
        background: #FDFBF7;
        color: #25231F;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .btn-close {
        width: 100%;
    }

    .btn-copy:hover,
    .btn-close:hover {
        background: #EFE9DF;
    }

    .tabs {
        display: flex;
        gap: 4px;
        border-bottom: 1px solid rgba(37, 35, 31, 0.08);
        margin-bottom: 40px;
    }

    .tab-button {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 12px 16px;
        background: none;
        border: none;
        font-size: 15px;
        font-weight: 500;
        color: #7B7266;
        cursor: pointer;
        transition: color 150ms cubic-bezier(0.22, 1, 0.36, 1), border-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
        border-bottom: 2px solid transparent;
        margin-bottom: -1px;
    }

    .tab-button:hover {
        color: #25231F;
    }

    .tab-button.active {
        color: #25231F;
        border-bottom-color: #C98042;
    }

    .tab-content {
        animation: fadeIn 200ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    @keyframes fadeIn {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }

    .section-title {
        font-size: 20px;
        font-weight: 500;
        color: #25231F;
        margin-bottom: 24px;
    }

    .add-note-form,
    .member-legend,
    .schedule-form {
        background: #FDFBF7;
        padding: 20px;
        border-radius: 16px;
        border: 1px solid rgba(37, 35, 31, 0.08);
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .add-note-form,
    .member-legend {
        margin-bottom: 32px;
    }

    .note-input,
    .note-textarea,
    .note-color-select,
    .form-input {
        padding: 8px 12px;
        background: white;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 8px;
        font-size: 14px;
        font-family: inherit;
        color: #25231F;
    }

    .note-input {
        font-size: 16px;
        font-weight: 500;
    }

    .note-textarea {
        resize: none;
    }

    .note-input:focus,
    .note-textarea:focus,
    .form-input:focus {
        outline: none;
        border-color: rgba(201, 128, 66, 0.4);
        box-shadow: 0 0 0 3px rgba(201, 128, 66, 0.15);
    }

    .note-form-footer {
        display: flex;
        gap: 12px;
        align-items: center;
    }

    .notes-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
        gap: 16px;
    }

    .note-card {
        position: relative;
        padding: 20px 20px 20px 24px;
        border-radius: 12px;
        border: 1px solid rgba(37, 35, 31, 0.08);
        background: #FDFBF7;
        display: flex;
        flex-direction: column;
        gap: 12px;
        overflow: hidden;
    }

    /* Note color: a thin edge in the palette, not a tinted card */
    .note-card::before {
        content: '';
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 4px;
        background: #817568;
    }

    .note-amber::before { background: #C98042; }
    .note-green::before { background: #365744; }
    .note-blue::before { background: #817568; }
    .note-purple::before { background: #9A5F2B; }

    .note-title {
        font-size: 16px;
        font-weight: 500;
        color: #25231F;
        margin: 0;
    }

    .note-content {
        font-size: 14px;
        color: #5E554A;
        margin: 0;
        line-height: 1.5;
        flex: 1;
    }

    .note-meta {
        display: flex;
        justify-content: space-between;
        font-size: 12px;
        color: #7B7266;
        padding-top: 8px;
        border-top: 1px solid rgba(37, 35, 31, 0.08);
        font-variant-numeric: tabular-nums;
    }

    .legend-label {
        font-size: 14px;
        font-weight: 500;
        color: #25231F;
        margin: 0;
    }

    .legend-items {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));
        gap: 12px;
    }

    .legend-item {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        color: #5E554A;
    }

    .legend-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .trees-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
        gap: 16px;
    }

    .member-section {
        background: #FDFBF7;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 16px;
        padding: 20px;
    }

    .member-name {
        font-size: 16px;
        font-weight: 500;
        color: #25231F;
        margin: 0 0 16px 0;
    }

    .trees-container {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
    }

    .session-count {
        border: 2px solid transparent;
        border-radius: 8px;
        padding: 12px;
        background: #EFE9DF;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
    }

    .session-count strong {
        font-size: 24px;
        font-weight: 500;
        color: #25231F;
        font-variant-numeric: tabular-nums;
    }

    .session-count span {
        color: #5E554A;
        font-size: 13px;
    }

    .no-trees {
        grid-column: 1 / -1;
        text-align: center;
        padding: 20px;
        color: #7B7266;
        font-size: 14px;
    }

    .focus-admin-panel {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 24px;
        margin-bottom: 32px;
    }

    .start-now-panel {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .btn-start-now {
        padding: 16px;
        background: #365744;
        color: white;
        border: none;
        border-radius: 10px;
        font-size: 16px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .btn-start-now:hover:not(:disabled) {
        background: #25231F;
    }

    .btn-start-now:active:not(:disabled) {
        transform: scale(0.98);
    }

    .btn-start-now:disabled {
        cursor: not-allowed;
        opacity: 0.7;
    }

    .btn-start-small {
        align-self: flex-start;
    }

    .focus-start-error {
        margin: 0;
        color: #B4473C;
        font-size: 13px;
        line-height: 1.4;
    }

    .session-warning {
        margin: 0 0 12px 0;
        color: #5E554A;
        font-size: 13px;
        line-height: 1.4;
    }

    .badge-waiting {
        background: rgba(201, 128, 66, 0.12);
        color: #9A5F2B;
        padding: 2px 8px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 500;
    }

    .schedule-form h3 {
        margin: 0;
        font-size: 16px;
        font-weight: 500;
        color: #25231F;
    }

    .sessions-list {
        margin-bottom: 32px;
    }

    .sessions-heading {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 16px;
        font-weight: 500;
        color: #25231F;
        margin: 0 0 16px 0;
    }

    .sessions-heading :global(svg) {
        color: #7B7266;
    }

    .session-card {
        padding: 20px;
        border-radius: 12px;
        border: 1px solid rgba(37, 35, 31, 0.08);
        background: #FDFBF7;
        margin-bottom: 12px;
    }

    .session-card.active {
        border-color: rgba(201, 128, 66, 0.3);
    }

    .session-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        margin-bottom: 12px;
    }

    .session-header h4 {
        margin: 0;
        font-size: 16px;
        font-weight: 500;
        color: #25231F;
    }

    /* Signature: a small solid amber drop marks an active session. No glow. */
    .amber-drop {
        display: inline-block;
        width: 10px;
        height: 10px;
        flex-shrink: 0;
        background: #C98042;
        border-radius: 50% 0 50% 50%;
        transform: rotate(-45deg);
    }

    .badge-live {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 12px;
        font-weight: 500;
        color: #5E554A;
    }

    .session-time,
    .session-duration {
        font-size: 14px;
        color: #5E554A;
        margin: 0 0 4px 0;
        font-variant-numeric: tabular-nums;
    }

    .session-duration {
        margin-bottom: 8px;
    }

    .session-participants {
        font-size: 12px;
        color: #7B7266;
        margin-bottom: 12px;
        font-variant-numeric: tabular-nums;
    }

    .session-action {
        display: flex;
        gap: 8px;
    }

    .btn-join,
    .btn-prejoin {
        flex: 1;
        padding: 8px;
        border-radius: 8px;
        font-weight: 500;
        font-size: 14px;
        cursor: pointer;
        transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .btn-join {
        background: #25231F;
        border: 1px solid transparent;
        color: white;
    }

    .btn-join:hover {
        background: #365744;
    }

    .btn-prejoin {
        background: #FDFBF7;
        border: 1px solid rgba(37, 35, 31, 0.08);
        color: #25231F;
    }

    .btn-prejoin:hover {
        background: #EFE9DF;
    }

    .empty-state {
        text-align: center;
        padding: 40px;
        color: #7B7266;
        font-size: 15px;
        background: #FDFBF7;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 16px;
    }

    @media (max-width: 768px) {
        .tabs {
            overflow-x: auto;
        }

        .focus-admin-panel,
        .notes-grid,
        .trees-grid,
        .legend-items {
            grid-template-columns: 1fr;
        }
    }
</style>
