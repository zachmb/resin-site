<script lang="ts">
    import { onMount } from 'svelte';
    import { ChevronLeft, ChevronRight } from 'lucide-svelte';

    let activities: any[] = $state([]);
    let monthStats: any = $state({});
    let selectedDate: Date | null = $state(null);
    let currentMonth = $state(new Date());
    let isLoading = $state(false);
    let error = $state('');

    const months = ['January', 'February', 'March', 'April', 'May', 'June',
                    'July', 'August', 'September', 'October', 'November', 'December'];

    const monthName = $derived(months[currentMonth.getMonth()] + ' ' + currentMonth.getFullYear());

    function getDaysInMonth(date: Date): number {
        return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    }

    function getFirstDayOfMonth(date: Date): number {
        return new Date(date.getFullYear(), date.getMonth(), 1).getDay();
    }

    function previousMonth() {
        currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1);
        loadData();
    }

    function nextMonth() {
        currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1);
        loadData();
    }

    function getActivityLevel(activity: any): number {
        const focusScore = Math.min(Math.floor((activity?.focus_minutes || 0) / 5), 3);
        const planScore = Math.min(activity?.amber_plans_completed || 0, 3);
        const noteScore = Math.min(activity?.notes_created || 0, 2);
        return Math.min(focusScore + planScore + noteScore, 10);
    }

    function getActivityColor(activity: any): string {
        const level = getActivityLevel(activity);
        switch (true) {
            case level === 0: return 'bg-[#EFE9DF]/60';
            case level <= 2: return 'bg-resin-amber/20';
            case level <= 5: return 'bg-resin-amber/45';
            case level <= 8: return 'bg-resin-amber/70';
            default: return 'bg-resin-amber';
        }
    }

    async function loadData() {
        isLoading = true;
        error = '';
        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth() + 1;
        const dayInMonth = getDaysInMonth(currentMonth);

        const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
        const endDate = `${year}-${String(month).padStart(2, '0')}-${String(dayInMonth).padStart(2, '0')}`;

        try {
            // Fetch activities from API endpoint instead of direct Supabase
            const response = await fetch(`/api/calendar/activity?start=${startDate}&end=${endDate}`);

            if (!response.ok) {
                throw new Error('Failed to load calendar data');
            }

            const result = await response.json();

            if (result.error) {
                throw new Error('Failed to load calendar data');
            }

            activities = result.activities || [];

            // Calculate stats
            const totalFocus = activities.reduce((sum, a) => sum + (a.focus_minutes || 0), 0);
            const totalPlans = activities.reduce((sum, a) => sum + (a.amber_plans_completed || 0), 0);
            const totalStones = activities.reduce((sum, a) => sum + (a.stones_earned || 0), 0);
            const productiveDays = activities.filter(a => getActivityLevel(a) >= 5).length;

            monthStats = { totalFocus, totalPlans, totalStones, productiveDays };
        } catch {
            error = 'Failed to load calendar data';
            console.error('[Calendar] Error loading data');
            activities = [];
            monthStats = {};
        } finally {
            isLoading = false;
        }
    }

    onMount(() => loadData());
</script>

<svelte:head>
    <title>Activity Calendar | Resin</title>
</svelte:head>

<div class="min-h-screen bg-[#F5F0E8]">
    <div class="max-w-6xl mx-auto px-4 py-12">
        <!-- Header -->
        <div class="mb-8">
            <h1 class="text-4xl font-serif font-normal text-resin-charcoal mb-2 tracking-[-0.02em]">Activity calendar</h1>
            <p class="text-base text-[#5E554A]">Focus time, finished plans and notes for each day</p>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <!-- Calendar -->
            <div class="lg:col-span-2">
                <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] shadow-[0_1px_2px_rgba(0,0,0,0.05)] p-6">
                    <!-- Month Navigation -->
                    <div class="flex items-center justify-between mb-6">
                        <button
                            onclick={previousMonth}
                            aria-label="Previous month"
                            class="p-2 rounded-lg text-[#5E554A] hover:bg-[#EFE9DF] hover:text-resin-charcoal transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        >
                            <ChevronLeft size={18} strokeWidth={1.5} />
                        </button>

                        <h2 class="text-lg font-medium text-resin-charcoal tabular-nums">{monthName}</h2>

                        <button
                            onclick={nextMonth}
                            aria-label="Next month"
                            class="p-2 rounded-lg text-[#5E554A] hover:bg-[#EFE9DF] hover:text-resin-charcoal transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        >
                            <ChevronRight size={18} strokeWidth={1.5} />
                        </button>
                    </div>

                    <!-- Day Headers -->
                    <div class="grid grid-cols-7 gap-2 mb-2">
                        {#each ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as day}
                            <div class="text-center text-xs text-[#7B7266] py-2">
                                {day}
                            </div>
                        {/each}
                    </div>

                    <!-- Calendar Grid -->
                    <div class="grid grid-cols-7 gap-2">
                        {#each Array(getFirstDayOfMonth(currentMonth)) as _}
                            <div class="aspect-square"></div>
                        {/each}

                        {#each Array(getDaysInMonth(currentMonth)) as _, i}
                            {@const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), i + 1)}
                            {@const activity = activities.find(a => {
                                const aDate = new Date(a.activity_date);
                                return aDate.getFullYear() === date.getFullYear() &&
                                       aDate.getMonth() === date.getMonth() &&
                                       aDate.getDate() === date.getDate();
                            })}
                            <button
                                onclick={() => selectedDate = date}
                                class="aspect-square rounded-lg border text-center flex items-center justify-center cursor-pointer transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] {getActivityColor(activity)} {selectedDate?.getDate() === date.getDate() && selectedDate?.getMonth() === date.getMonth() ? 'border-resin-charcoal' : 'border-transparent hover:border-[rgba(37,35,31,0.2)]'}"
                            >
                                <span class="text-sm text-resin-charcoal tabular-nums">{i + 1}</span>
                            </button>
                        {/each}
                    </div>
                </div>
            </div>

            <!-- Stats Sidebar -->
            <div class="space-y-4">
                <!-- Monthly Stats -->
                <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] shadow-[0_1px_2px_rgba(0,0,0,0.05)] p-6">
                    <h3 class="text-base font-medium text-resin-charcoal mb-4">This month</h3>

                    <div class="space-y-3">
                        <div class="flex items-baseline justify-between">
                            <p class="text-sm text-[#5E554A]">Focus time</p>
                            <p class="text-lg font-medium text-resin-charcoal tabular-nums">{monthStats.totalFocus || 0} <span class="text-sm text-[#7B7266] font-normal">min</span></p>
                        </div>
                        <div class="flex items-baseline justify-between">
                            <p class="text-sm text-[#5E554A]">Plans done</p>
                            <p class="text-lg font-medium text-resin-charcoal tabular-nums">{monthStats.totalPlans || 0}</p>
                        </div>
                        <div class="flex items-baseline justify-between">
                            <p class="text-sm text-[#5E554A]">Stones</p>
                            <p class="text-lg font-medium text-resin-charcoal tabular-nums">{monthStats.totalStones || 0}</p>
                        </div>
                        <div class="flex items-baseline justify-between">
                            <p class="text-sm text-[#5E554A]">Productive days</p>
                            <p class="text-lg font-medium text-resin-charcoal tabular-nums">{monthStats.productiveDays || 0}</p>
                        </div>
                    </div>
                </div>

                <!-- Legend -->
                <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] shadow-[0_1px_2px_rgba(0,0,0,0.05)] p-6">
                    <h3 class="text-base font-medium text-resin-charcoal mb-4">Activity levels</h3>

                    <div class="space-y-2 text-sm">
                        <div class="flex items-center gap-2">
                            <div class="w-4 h-4 rounded bg-[#EFE9DF]/60 border border-[rgba(37,35,31,0.08)]"></div>
                            <span class="text-[#5E554A]">No activity</span>
                        </div>
                        <div class="flex items-center gap-2">
                            <div class="w-4 h-4 rounded bg-resin-amber/20"></div>
                            <span class="text-[#5E554A]">Light</span>
                        </div>
                        <div class="flex items-center gap-2">
                            <div class="w-4 h-4 rounded bg-resin-amber/45"></div>
                            <span class="text-[#5E554A]">Moderate</span>
                        </div>
                        <div class="flex items-center gap-2">
                            <div class="w-4 h-4 rounded bg-resin-amber/70"></div>
                            <span class="text-[#5E554A]">Active</span>
                        </div>
                        <div class="flex items-center gap-2">
                            <div class="w-4 h-4 rounded bg-resin-amber"></div>
                            <span class="text-[#5E554A]">Very active</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>
