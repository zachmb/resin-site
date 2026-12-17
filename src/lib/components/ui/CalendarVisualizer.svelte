<script lang="ts">
    import { fly, fade } from 'svelte/transition';
    import { enhance } from '$app/forms';
    import { Trash2, ChevronLeft, ChevronRight, Check } from 'lucide-svelte';

    let { 
        sessions = [], 
        externalEvents = [], 
        onSelectSession, 
        selectedSessionIds = [],
        onToggleSelect,
        onClearDay
    } = $props<{
        sessions: any[];
        externalEvents: any[];
        onSelectSession: (id: string) => void;
        selectedSessionIds: string[];
        onToggleSelect: (id: string) => void;
        onClearDay: (day: Date) => void;
    }>();

    let viewDays = $state(7);
    let startDate = $state(new Date(new Date().setHours(0, 0, 0, 0)));

    const days = $derived(
        Array.from({ length: viewDays }, (_, i) => {
            const d = new Date(startDate);
            d.setDate(d.getDate() + i);
            return d;
        })
    );

    // Calculate min and max hours from scheduled sessions
    const hourRange = $derived.by(() => {
        let minHour = 24;
        let maxHour = -1;

        sessions.forEach((s: any) => {
            const taskStart = s.amber_tasks?.[0]?.start_time || s.created_at;
            const taskEnd = s.amber_tasks?.[s.amber_tasks.length - 1]?.end_time;

            if (taskStart) {
                const startHour = new Date(taskStart).getHours();
                minHour = Math.min(minHour, startHour);
            }
            if (taskEnd) {
                const endHour = new Date(taskEnd).getHours();
                maxHour = Math.max(maxHour, endHour);
            }
        });

        // If no sessions, show business hours (9-17)
        if (minHour === 24) {
            minHour = 9;
            maxHour = 17;
        }

        return { minHour, maxHour: Math.max(maxHour, minHour) };
    });

    const hours = $derived(
        Array.from({ length: hourRange.maxHour - hourRange.minHour + 1 }, (_, i) => hourRange.minHour + i)
    );

    const getPosition = (dateStr: string) => {
        const d = new Date(dateStr);
        const totalMins = d.getHours() * 60 + d.getMinutes();
        const minHourMins = hourRange.minHour * 60;
        const rangeMins = (hourRange.maxHour - hourRange.minHour + 1) * 60;
        return ((totalMins - minHourMins) / rangeMins) * 100;
    };

    const getDurationHeight = (start: string, end: string) => {
        const s = new Date(start);
        const e = new Date(end);
        const diff = (e.getTime() - s.getTime()) / (1000 * 60);
        const rangeMins = (hourRange.maxHour - hourRange.minHour + 1) * 60;
        return (diff / rangeMins) * 100;
    };

    const isSameDay = (d1: Date, d2: Date) => 
        d1.getFullYear() === d2.getFullYear() &&
        d1.getMonth() === d2.getMonth() &&
        d1.getDate() === d2.getDate();

    const getSessionsForDay = (day: Date) => 
        sessions.filter((s: any) => {
            const taskStart = s.amber_tasks?.[0]?.start_time || s.created_at;
            return isSameDay(new Date(taskStart), day);
        });

    const getExternalEventsForDay = (day: Date) =>
        externalEvents.filter((e: any) => isSameDay(new Date(e.start), day));

    let isDeleting = $state(false);
    let clearingDate = $state<string | null>(null);

    const confirmClearDay = (day: Date) => {
        onClearDay(day);
    };
</script>

<div class="flex flex-col bg-[#FDFBF7] rounded-2xl border border-[rgba(37,35,31,0.08)] shadow-[0_1px_2px_rgba(0,0,0,0.05)] mb-12">
    <!-- Calendar Header -->
    <div class="px-4 py-2 border-b border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] rounded-t-2xl flex items-center justify-between sticky top-[80px] z-30">
        <div class="flex items-center gap-4">
            <h2 class="text-base font-medium text-resin-charcoal">Calendar</h2>
            <div class="flex bg-[#EFE9DF]/60 p-1 rounded-lg">
                <button
                    onclick={() => viewDays = 7}
                    class="px-3 py-1 text-xs font-medium rounded-md transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] {viewDays === 7 ? 'bg-[#FDFBF7] shadow-[0_1px_2px_rgba(0,0,0,0.05)] text-resin-charcoal' : 'text-[#7B7266] hover:text-resin-charcoal'}"
                >7 days</button>
            </div>
        </div>

        <div class="flex items-center gap-2">
            {#if selectedSessionIds.length > 0}
                <form 
                    method="POST" 
                    action="?/bulkDelete" 
                    use:enhance={() => {
                        isDeleting = true;
                        return async ({ result }) => {
                            isDeleting = false;
                        };
                    }}
                    transition:fade
                >
                    <input type="hidden" name="sessionIds" value={JSON.stringify(selectedSessionIds)} />
                    <button 
                        type="submit"
                        disabled={isDeleting}
                        class="h-8 px-3 bg-[#B4473C] text-white text-xs font-medium rounded-lg hover:bg-[#9C3B31] active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center gap-2 tabular-nums"
                    >
                        {#if isDeleting}
                            <div class="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" aria-hidden="true"></div>
                        {:else}
                            <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                        {/if}
                        Delete ({selectedSessionIds.length})
                    </button>
                </form>
            {/if}
            
            <button 
                onclick={() => {
                    const d = new Date();
                    d.setHours(0,0,0,0);
                    startDate = d;
                }}
                class="h-8 px-3 text-xs font-medium text-resin-charcoal hover:bg-[#EFE9DF] rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
            >
                Today
            </button>
            <div class="flex gap-1">
                <button 
                    onclick={() => {
                        const d = new Date(startDate);
                        d.setDate(d.getDate() - viewDays);
                        startDate = d;
                    }}
                    aria-label="Previous days"
                    class="p-2 hover:bg-[#EFE9DF] hover:text-resin-charcoal rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] text-[#7B7266]"
                >
                    <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>
                <button 
                    onclick={() => {
                        const d = new Date(startDate);
                        d.setDate(d.getDate() + viewDays);
                        startDate = d;
                    }}
                    aria-label="Next days"
                    class="p-2 hover:bg-[#EFE9DF] hover:text-resin-charcoal rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] text-[#7B7266]"
                >
                    <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>
            </div>
        </div>
    </div>

    <!-- Calendar Grid -->
    <div class="flex min-w-[800px] relative" style="height: {(hourRange.maxHour - hourRange.minHour + 1) * 60}px;">
        <!-- Time Sidebar -->
        <div class="w-16 border-r border-[rgba(37,35,31,0.08)] flex-shrink-0 relative z-20">
            {#each hours as hour}
                <div class="h-[60px] border-b border-[rgba(37,35,31,0.06)] flex items-start justify-center pt-2">
                    <span class="text-[11px] font-mono text-[#7B7266] tabular-nums">
                        {hour % 12 || 12} {hour >= 12 ? 'PM' : 'AM'}
                    </span>
                </div>
            {/each}
        </div>

        <!-- Days -->
        {#each days as day, i}
            <div class="flex-1 border-r border-[rgba(37,35,31,0.06)] relative group">
                <!-- Day Header -->
                <div class="sticky top-[137px] z-10 bg-[#FDFBF7] p-3 border-b border-[rgba(37,35,31,0.08)] text-center">
                    <div class="text-xs text-[#7B7266]">
                        {day.toLocaleDateString('en-US', { weekday: 'short' })}
                    </div>
                    <div class="text-lg font-medium text-resin-charcoal tabular-nums">
                        {day.getDate()}
                    </div>
                    
                    <!-- Clear Day Button -->
                    <button 
                        type="button"
                        onclick={() => confirmClearDay(day)}
                        disabled={clearingDate === day.toISOString()}
                        class="absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-[opacity,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] h-6 px-2 text-[11px] font-medium text-[#B4473C] hover:bg-[#B4473C]/10 rounded-md flex items-center gap-1 disabled:opacity-50"
                    >
                        {#if clearingDate === day.toISOString()}
                            <div class="w-2.5 h-2.5 border-2 border-[#B4473C]/30 border-t-[#B4473C] rounded-full animate-spin"></div>
                        {/if}
                        Clear
                    </button>
                </div>

                <!-- Grid Lines -->
                {#each hours as hour}
                    <div class="h-[60px] border-b border-[rgba(37,35,31,0.04)]"></div>
                {/each}

                <!-- Amber Sessions -->
                {#each getSessionsForDay(day) as session}
                    {@const start = session.amber_tasks?.[0]?.start_time || session.created_at}
                    {@const end = session.amber_tasks?.at(-1)?.end_time || new Date(new Date(start).getTime() + 30 * 60000).toISOString()}
                    <button 
                        onclick={(e) => {
                            if (e.shiftKey) {
                                onToggleSelect(session.id);
                            } else {
                                onSelectSession(session.id);
                            }
                        }}
                        class="absolute left-1 right-1 rounded-md border p-1 px-2 overflow-hidden transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] text-left z-1 {selectedSessionIds.includes(session.id) ? 'ring-2 ring-resin-charcoal ring-offset-1 border-resin-charcoal bg-resin-charcoal text-white' : session.sessionType === 'focus' ? 'bg-[#F3DFC7]/70 border-resin-amber/30 text-[#9A5F2B] hover:bg-[#F3DFC7]' : 'bg-[#EFE9DF] border-[rgba(37,35,31,0.08)] text-resin-charcoal hover:bg-[#E6DED1]'}"
                        style="top: {getPosition(start)}%; height: {getDurationHeight(start, end)}%; min-height: 24px;"
                    >
                        <div class="flex items-center gap-1">
                            {#if selectedSessionIds.includes(session.id)}
                                <Check size={12} strokeWidth={1.5} aria-hidden="true" />
                            {/if}
                            <span class="text-[11px] font-medium truncate leading-tight">
                                {session.title || 'Focus'}
                            </span>
                        </div>
                        {#if getDurationHeight(start, end) > 5}
                            <div class="text-[11px] opacity-70 font-mono tabular-nums mt-0.5">
                                {new Date(start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })}
                            </div>
                        {/if}
                    </button>
                {/each}

                <!-- External Events -->
                {#each getExternalEventsForDay(day) as event}
                    <div 
                        class="absolute left-1 right-1 rounded-md bg-[#F5F0E8] border border-dashed border-[rgba(37,35,31,0.12)] text-[#7B7266] p-1 px-2 overflow-hidden pointer-events-none"
                        style="top: {getPosition(event.start)}%; height: {getDurationHeight(event.start, event.end)}%; min-height: 20px;"
                    >
                        <span class="text-[11px] truncate block leading-tight">{event.title}</span>
                    </div>
                {/each}
            </div>
        {/each}
    </div>
</div>
