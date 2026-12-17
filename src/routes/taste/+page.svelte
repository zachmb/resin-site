<script lang="ts">
    import { Zap, Star, Leaf, Flame, BatteryLow, CloudRain, Sparkle, TrendingUp } from "lucide-svelte";

    let { data } = $props();
    let { profile, feelingCounts, enjoyedThings, ratingHistory, weeklyMoodBreakdown } =
        $derived(data);

    const feelingIcons: Record<string, typeof Zap> = {
        "Flow State": Zap,
        Proud: Star,
        Relieved: Leaf,
        Energized: Flame,
        Drained: BatteryLow,
        Frustrated: CloudRain,
    };

    // One tone per feeling, all from the Resin palette.
    const feelingTones: Record<string, string> = {
        "Flow State": "#C98042",
        Proud: "#9A5F2B",
        Relieved: "#365744",
        Energized: "#DDB48A",
        Drained: "#B4473C",
        Frustrated: "#7B7266",
    };

    // Sort feelings by count
    const topFeelings = $derived(
        Object.entries(feelingCounts).sort((a, b) => b[1] - a[1]),
    );

    const totalRatings = $derived(ratingHistory.length);
    const avgRating = $derived(
        totalRatings > 0
            ? Math.round(
                  (ratingHistory.reduce(
                      (acc: number, curr: any) => acc + curr.rating,
                      0,
                  ) /
                      totalRatings) *
                      10,
              ) / 10
            : 0,
    );

    let today = new Date().toLocaleDateString("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
    });
</script>

<svelte:head>
    <title>Taste Profile | Resin</title>
</svelte:head>

<main
    class="w-full h-full min-h-screen pt-28 pb-32 px-4 sm:px-6 relative z-10 flex flex-col max-w-5xl mx-auto"
>
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-6 animate-fade-in">
        <div>
            <p class="text-sm text-resin-secondary mb-2">Insights and patterns</p>
            <h1 class="text-4xl md:text-6xl font-serif font-normal text-resin-charcoal">
                Taste profile
            </h1>
            <p class="text-resin-secondary mt-2 max-w-xl">
                A reflection of your energy, focus, and what brings you joy.
            </p>
        </div>

        <div class="flex items-center gap-8">
            <div class="text-center">
                <p class="text-xs text-resin-muted mb-1">Feedback logs</p>
                <p class="text-2xl font-medium text-resin-charcoal tabular-nums">{totalRatings}</p>
            </div>
            <div class="w-px h-8 bg-resin-charcoal/10"></div>
            <div class="text-center">
                <p class="text-xs text-resin-muted mb-1">Average rating</p>
                <p class="text-2xl font-medium text-resin-charcoal tabular-nums">
                    {avgRating > 0 ? `${avgRating}/5` : "-"}
                </p>
            </div>
        </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <!-- Left: Rankings -->
        <div class="lg:col-span-7 space-y-8">
            <section class="glass-card rounded-2xl p-6 md:p-8">
                <div class="flex items-center gap-3 mb-6">
                    <Sparkle size={18} strokeWidth={1.5} class="text-resin-secondary" />
                    <div>
                        <h3 class="text-lg font-medium text-resin-charcoal">Top feelings</h3>
                        <p class="text-xs text-resin-muted">How your sessions felt</p>
                    </div>
                </div>

                {#if topFeelings.length > 0}
                    <div class="space-y-2">
                        {#each topFeelings as [feeling, count]}
                            {@const Icon = feelingIcons[feeling]}
                            <div class="flex items-center gap-4 p-3 rounded-xl border border-resin-charcoal/8">
                                <div class="w-10 h-10 rounded-lg bg-resin-raised flex items-center justify-center text-resin-secondary">
                                    {#if Icon}<Icon size={18} strokeWidth={1.5} />{:else}<span>·</span>{/if}
                                </div>
                                <div class="flex-1">
                                    <div class="flex justify-between items-end mb-2">
                                        <span class="font-medium text-resin-charcoal">{feeling}</span>
                                        <span class="text-xs text-resin-muted tabular-nums">{count} sessions</span>
                                    </div>
                                    <div class="w-full bg-resin-raised rounded-full h-1.5 overflow-hidden">
                                        <div
                                            class="bg-resin-amber h-1.5 rounded-full"
                                            style="width: {(count / topFeelings[0][1]) * 100}%"
                                        ></div>
                                    </div>
                                </div>
                            </div>
                        {/each}
                    </div>
                {:else}
                    <div class="text-center py-12 border border-dashed border-resin-charcoal/14 rounded-xl">
                        <p class="text-resin-charcoal font-medium">No feelings logged yet</p>
                        <p class="text-sm text-resin-secondary mt-1">Reflect on a plan to see your landscape grow.</p>
                    </div>
                {/if}
            </section>

            <!-- Rating Trend -->
            {#if ratingHistory.length > 0}
                <section class="glass-card rounded-2xl p-6 md:p-8">
                    <h3 class="text-lg font-medium text-resin-charcoal flex items-center gap-2 mb-6">
                        <TrendingUp size={18} strokeWidth={1.5} class="text-resin-secondary" />
                        Satisfaction trend
                    </h3>

                    <div class="h-32 flex items-end gap-2 mt-4 pb-2 border-b border-resin-charcoal/8">
                        {#each ratingHistory.slice(-14) as entry, i}
                            <div class="flex-1 h-full flex flex-col justify-end items-center gap-2 group relative">
                                <!-- Tooltip -->
                                <div
                                    class="absolute -top-8 bg-resin-charcoal text-white text-xs py-1 px-2 rounded-md opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-20 tabular-nums"
                                >
                                    {entry.rating}/5 on {entry.date}
                                </div>
                                <!-- Bar -->
                                <div
                                    class="w-full rounded-t-sm transition-colors {i === ratingHistory.slice(-14).length - 1 ? 'bg-resin-amber' : 'bg-resin-charcoal/14 group-hover:bg-resin-charcoal/24'}"
                                    style="height: {(entry.rating / 5) * 100}%"
                                ></div>
                            </div>
                        {/each}
                    </div>
                    <div class="flex justify-between mt-2 text-xs text-resin-muted">
                        <span>Older</span>
                        <span>Recent</span>
                    </div>
                </section>

                <!-- 7-Day Mood Trend -->
                {#if weeklyMoodBreakdown && Object.keys(weeklyMoodBreakdown).some(day => Object.keys(weeklyMoodBreakdown[day]).length > 0)}
                    <section class="glass-card rounded-2xl p-6 md:p-8">
                        <h3 class="text-lg font-medium text-resin-charcoal mb-6">7-day mood trend</h3>

                        <div class="space-y-4">
                            {#each ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as day}
                                {@const dayMoods = weeklyMoodBreakdown?.[day] as Record<string, number> || {}}
                                {@const totalCount = Object.values(dayMoods).reduce((sum, count) => (sum ?? 0) + (count ?? 0), 0) as number}
                                {#if totalCount > 0}
                                    <div class="space-y-2">
                                        <div class="flex items-center justify-between">
                                            <p class="text-xs font-medium text-resin-secondary">{day}</p>
                                            <p class="text-xs text-resin-muted tabular-nums">{totalCount} entries</p>
                                        </div>
                                        <div class="flex gap-0.5 h-3 rounded-full overflow-hidden bg-resin-raised">
                                            {#each Object.entries(dayMoods).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)) as [feeling, count]}
                                                {@const c = count as number}
                                                {@const percentage = (c / totalCount) * 100}
                                                <div
                                                    style="width: {percentage}%; background: {feelingTones[feeling] ?? '#D8D0C4'};"
                                                    title="{feeling}: {c}"
                                                ></div>
                                            {/each}
                                        </div>
                                    </div>
                                {/if}
                            {/each}
                        </div>

                        <!-- Legend -->
                        <div class="grid grid-cols-2 gap-3 mt-6 pt-6 border-t border-resin-charcoal/8">
                            {#each Object.entries(feelingTones) as [feeling, tone]}
                                <div class="flex items-center gap-2 text-xs">
                                    <span class="w-2 h-2 rounded-full" style="background: {tone};"></span>
                                    <span class="text-resin-secondary">{feeling}</span>
                                </div>
                            {/each}
                        </div>
                    </section>
                {/if}
            {/if}
        </div>

        <!-- Right: Enjoyed List -->
        <div class="lg:col-span-5 space-y-4">
            <h3 class="text-2xl font-normal text-resin-charcoal font-serif">A history of joy</h3>

            {#if enjoyedThings.length > 0}
                <div class="space-y-3">
                    {#each enjoyedThings as item}
                        <div class="glass-card rounded-xl p-5">
                            <p class="text-base text-resin-charcoal leading-relaxed mb-3">"{item.text}"</p>
                            <span class="text-xs text-resin-muted tabular-nums">{item.date}</span>
                        </div>
                    {/each}
                </div>
            {:else}
                <div class="text-center py-12 border border-dashed border-resin-charcoal/14 rounded-xl">
                    <p class="text-resin-charcoal font-medium">Nothing logged yet</p>
                    <p class="text-sm text-resin-secondary mt-1">Tell us what you enjoyed after your next session.</p>
                </div>
            {/if}
        </div>
    </div>
</main>
