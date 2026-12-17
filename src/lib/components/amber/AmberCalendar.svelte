<script lang="ts">
    import { ChevronLeft, ChevronRight, X } from 'lucide-svelte';
    interface AmberSession {
        id: string;
        display_title: string;
        amber_tasks: AmberTask[];
        [key: string]: any;
    }

    interface AmberTask {
        id: string;
        title: string;
        start_time: string | null;
        end_time: string | null;
        estimated_minutes?: number;
        [key: string]: any;
    }

    let {
        sessions = [],
        onReschedule = async () => {},
        onClearDay = (day: Date) => {}
    }: {
        sessions?: AmberSession[];
        onReschedule?: (task: AmberTask, newStart: string, newEnd: string) => Promise<void>;
        onClearDay?: (day: Date) => void;
    } = $props();

    // State
    let weekOffset = $state(0);
    let dragging = $state<{ task: AmberTask; originY: number; taskStartTime: string; dragY: number; startDayIndex: number; currentDayIndex: number } | null>(null);
    let isRescheduleLoading = $state(false);

    // Derive week start/end
    const weekStart = $derived.by(() => {
        const today = new Date();
        const monday = new Date(today);
        monday.setDate(today.getDate() - today.getDay() + (today.getDay() === 0 ? -6 : 1));
        monday.setDate(monday.getDate() + weekOffset * 7);
        return monday;
    });

    const weekEnd = $derived.by(() => {
        const end = new Date(weekStart);
        end.setDate(end.getDate() + 6);
        return end;
    });

    // Get all tasks with times
    const allTasks = $derived(sessions.flatMap(s =>
        s.amber_tasks
            .filter(t => t.start_time && t.end_time)
            .map(t => ({ ...t, session: s, sessionColor: getSessionColor(s.id) }))
    ));

    // Filter tasks to current week
    const weekTasks = $derived(allTasks.filter(t => {
        const taskStart = new Date(t.start_time!);
        return taskStart >= weekStart && taskStart <= weekEnd;
    }));

    // Group by day
    function getTasksByDay(dayIndex: number) {
        const dayDate = new Date(weekStart);
        dayDate.setDate(dayDate.getDate() + dayIndex);
        dayDate.setHours(0, 0, 0, 0);

        const nextDay = new Date(dayDate);
        nextDay.setDate(nextDay.getDate() + 1);

        return weekTasks.filter(t => {
            const taskStart = new Date(t.start_time!);
            return taskStart >= dayDate && taskStart < nextDay;
        });
    }

    // Get consistent color per session
    function getSessionColor(sessionId: string): string {
        const colors = [
            '#9A5F2B', // amber, dark
            '#365744', // forest
            '#6E4F36', // bark
            '#5E554A', // earth
            '#4F6B4A', // moss
            '#7A5A44', // clay
            '#3F4A3F', // pine
        ];
        const hash = sessionId
            .split('')
            .reduce((acc, char) => acc + char.charCodeAt(0), 0);
        return colors[hash % colors.length];
    }

    // Time utilities
    function timeToOffset(timeStr: string): number {
        const date = new Date(timeStr);
        const hours = date.getHours();
        const minutes = date.getMinutes();
        const minutesSince6am = (hours - 6) * 60 + minutes;
        return (minutesSince6am / 30) * 40; // 40px per 30min slot
    }

    function offsetToTime(offsetPx: number, baseDate?: Date): Date {
        const minutesSince6am = (offsetPx / 40) * 30;
        const hours = 6 + Math.floor(minutesSince6am / 60);
        const minutes = Math.floor(minutesSince6am % 60);
        const result = new Date(baseDate || weekStart);
        result.setHours(hours, minutes, 0, 0);
        return result;
    }

    function snapTo15Minutes(date: Date): Date {
        const minutes = date.getMinutes();
        const snappedMinutes = Math.round(minutes / 15) * 15;
        date.setMinutes(snappedMinutes);
        return date;
    }

    function formatTime(dateStr: string): string {
        const date = new Date(dateStr);
        return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    }

    function formatDateHeader(dayIndex: number): string {
        const date = new Date(weekStart);
        date.setDate(date.getDate() + dayIndex);
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }

    function getDayName(dayIndex: number): string {
        const date = new Date(weekStart);
        date.setDate(date.getDate() + dayIndex);
        return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getDay()];
    }

    // Drag handling
    function onMouseDown(task: AmberTask, dayIndex: number, e: MouseEvent) {
        // Don't allow dragging focus session tasks (they have IDs like 'focus-xxx')
        if (task.id.startsWith('focus-')) {
            return;
        }

        dragging = {
            task,
            originY: e.clientY,
            taskStartTime: task.start_time!,
            dragY: 0,
            startDayIndex: dayIndex,
            currentDayIndex: dayIndex,
        };
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
    }

    function onMouseMove(e: MouseEvent) {
        if (!dragging) return;
        dragging.dragY = e.clientY - dragging.originY;

        // Detect which day column the mouse is over
        const element = document.elementFromPoint(e.clientX, e.clientY);
        const dayCol = element?.closest('.day-column') as HTMLElement | null;
        if (dayCol) {
            const dayIndexStr = dayCol.getAttribute('data-day-index');
            if (dayIndexStr !== null) {
                dragging!.currentDayIndex = parseInt(dayIndexStr, 10);
            }
        }
    }

    function onMouseUp(e: MouseEvent) {
        if (!dragging) return;

        const dragDistance = Math.abs(e.clientY - dragging.originY);

        // Only reschedule if dragged more than 10px
        if (dragDistance > 10) {
            const startDate = new Date(dragging.taskStartTime);
            const endDate = new Date(dragging.task.end_time!);
            const durationMs = endDate.getTime() - startDate.getTime();

            // Calculate which day was dragged to
            const dayDelta = dragging.currentDayIndex - dragging.startDayIndex;
            const newDayDate = new Date(startDate);
            newDayDate.setDate(newDayDate.getDate() + dayDelta);

            // Calculate snapped new start time (on the new day)
            const dragPx = e.clientY - dragging.originY;
            const taskOriginalOffset = timeToOffset(dragging.taskStartTime);
            const newOffset = taskOriginalOffset + dragPx;
            const newStartDate = offsetToTime(newOffset, newDayDate);
            const snappedStart = snapTo15Minutes(newStartDate);

            // Calculate new end time (preserve duration)
            const newEndDate = new Date(snappedStart.getTime() + durationMs);

            // Call reschedule
            handleReschedule(dragging.task, snappedStart, newEndDate);
        }

        dragging = null;
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
    }

    async function handleReschedule(task: AmberTask, newStart: Date, newEnd: Date) {
        isRescheduleLoading = true;
        try {
            await onReschedule(task, newStart.toISOString(), newEnd.toISOString());
        } catch (err) {
            console.error('[AmberCalendar] Reschedule failed');
        } finally {
            isRescheduleLoading = false;
        }
    }

    function handleClearDay(dayIndex: number) {
        const date = new Date(weekStart);
        date.setDate(date.getDate() + dayIndex);
        onClearDay(date);
    }
</script>

<div class="calendar-container hidden-mobile">
    <!-- Header -->
    <div class="calendar-header">
	        <button onclick={() => (weekOffset -= 1)} class="week-nav"><ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" /> Previous</button>
        <span class="week-label">
            {weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} —
            {weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
        </span>
	        <button onclick={() => (weekOffset += 1)} class="week-nav">Next <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" /></button>
    </div>

    <!-- Calendar Grid -->
    <div class="calendar-grid">
        <!-- Time Gutter -->
        <div class="time-gutter">
            <div class="time-slot"></div>
            {#each Array.from({ length: 34 }, (_, i) => {
                const hour = 6 + Math.floor(i / 2);
                const minute = (i % 2) * 30;
                return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
            }) as time}
                <div class="time-label">{time}</div>
            {/each}
        </div>

        <!-- Day Columns -->
        {#each Array.from({ length: 7 }, (_, i) => i) as dayIndex}
            <div class="day-column" data-day-index={dayIndex}>
                <!-- Day Header with Clear Button -->
                <div class="day-header">
                    <div class="day-title">
                        <span class="day-name">{getDayName(dayIndex)}</span>
                        <span class="day-date">{formatDateHeader(dayIndex)}</span>
                    </div>
                    <button
	                        onclick={() => handleClearDay(dayIndex)}
                        class="clear-day-btn"
                        title="Clear this day"
                        aria-label="Clear this day"
                    >
                        <X size={16} strokeWidth={1.5} />
                    </button>
                </div>

                <!-- Time Grid -->
                <div class="day-grid">
                    {#each Array.from({ length: 34 }, (_, i) => i) as slotIndex (slotIndex)}
                        <div class="time-slot"></div>
                    {/each}

                    <!-- Task Blocks -->
                    {#each getTasksByDay(dayIndex) as task (task.id)}
                        {@const offset = timeToOffset(task.start_time!)}
                        {@const startDate = new Date(task.start_time!)}
                        {@const endDate = new Date(task.end_time!)}
                        {@const durationMs = endDate.getTime() - startDate.getTime()}
                        {@const height = (durationMs / (30 * 60 * 1000)) * 40}
                        {@const dragOffset = dragging?.task.id === task.id ? dragging.dragY : 0}
                        {@const isFocusTask = task.id.startsWith('focus-')}
                        <div
                            class="task-block {isFocusTask ? 'focus-task' : 'draggable'}"
                            style="
                                top: {offset + dragOffset}px;
                                height: {height}px;
                                background-color: {task.sessionColor};
                                opacity: {dragging?.task.id === task.id ? 0.7 : isFocusTask ? 0.6 : 1};
                                                                z-index: {dragging?.task.id === task.id ? 10 : 1};
                                cursor: {isFocusTask ? 'not-allowed' : 'move'};
                            "
	                            onmousedown={(e) => onMouseDown(task, dayIndex, e)}
                            role="button"
                            tabindex="0"
                        >
                            <div class="task-content">
                                <div class="task-title">{task.title}</div>
                                <div class="task-time">
                                    {formatTime(task.start_time!)} - {formatTime(task.end_time!)}
                                </div>
                                {#if task.session}
                                    <div class="task-session">{task.session.display_title}</div>
                                {/if}
                            </div>
                        </div>
                    {/each}
                </div>
            </div>
        {/each}
    </div>

    {#if isRescheduleLoading}
        <div class="reschedule-loading">Updating schedule…</div>
    {/if}
</div>

<div class="mobile-notice">
    <p>Calendar view available on desktop</p>
</div>

<style>
    .hidden-mobile {
        display: none;
    }

    @media (min-width: 640px) {
        .hidden-mobile {
            display: block;
        }

        .mobile-notice {
            display: none;
        }
    }

    .mobile-notice {
        padding: 20px;
        text-align: center;
        color: #7B7266;
    }

    .calendar-container {
        position: relative;
        background: #FDFBF7;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 16px;
        overflow: hidden;
    }

    .calendar-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 16px;
        border-bottom: 1px solid rgba(37, 35, 31, 0.08);
    }

    .week-label {
        font-weight: 500;
        font-size: 14px;
        color: #25231F;
        font-variant-numeric: tabular-nums;
    }

    .week-nav {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 6px 12px;
        background: #FDFBF7;
        border: 1px solid rgba(37, 35, 31, 0.08);
        border-radius: 8px;
        cursor: pointer;
        font-size: 14px;
        color: #5E554A;
        transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .week-nav:hover {
        background: #EFE9DF;
        color: #25231F;
    }

    .calendar-grid {
        display: grid;
        grid-template-columns: 64px repeat(7, 1fr);
        gap: 0;
        position: relative;
        background: #FDFBF7;
        overflow-x: auto;
    }

    .time-gutter {
        display: flex;
        flex-direction: column;
        border-right: 1px solid rgba(37, 35, 31, 0.08);
        background: #FDFBF7;
        position: sticky;
        left: 0;
        z-index: 5;
    }

    .time-label {
        height: 40px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        color: #7B7266;
        border-bottom: 1px solid rgba(37, 35, 31, 0.04);
        font-variant-numeric: tabular-nums;
    }

    .time-slot {
        height: 40px;
        border-bottom: 1px solid rgba(37, 35, 31, 0.04);
    }

    .day-column {
        display: flex;
        flex-direction: column;
        min-width: 148px;
        border-right: 1px solid rgba(37, 35, 31, 0.08);
    }

    .day-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        background: #FDFBF7;
        border-bottom: 1px solid rgba(37, 35, 31, 0.08);
        min-height: 60px;
    }

    .day-title {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .day-name {
        font-weight: 500;
        font-size: 14px;
        color: #25231F;
    }

    .day-date {
        font-size: 12px;
        color: #7B7266;
        font-variant-numeric: tabular-nums;
    }

    .clear-day-btn {
        width: 28px;
        height: 28px;
        padding: 0;
        background: transparent;
        border: 1px solid transparent;
        border-radius: 6px;
        cursor: pointer;
        color: #7B7266;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .clear-day-btn:hover {
        background: rgba(180, 71, 60, 0.08);
        color: #B4473C;
    }

    .day-grid {
        flex: 1;
        position: relative;
        display: flex;
        flex-direction: column;
    }

    .task-block {
        position: absolute;
        left: 4px;
        right: 4px;
        border-radius: 6px;
        padding: 6px;
        color: white;
        cursor: grab;
        user-select: none;
        transition: opacity 150ms cubic-bezier(0.22, 1, 0.36, 1);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
    }

    .task-block:active {
        cursor: grabbing;
    }

    .task-content {
        display: flex;
        flex-direction: column;
        gap: 2px;
        pointer-events: none;
    }

    .task-title {
        font-weight: 500;
        font-size: 12px;
        line-height: 1.2;
    }

    .task-time {
        font-size: 11px;
        opacity: 0.9;
        font-variant-numeric: tabular-nums;
    }

    .task-session {
        font-size: 11px;
        opacity: 0.85;
    }

    .reschedule-loading {
        position: absolute;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%);
        padding: 8px 16px;
        background: #25231F;
        color: white;
        border-radius: 8px;
        font-size: 12px;
    }
</style>
