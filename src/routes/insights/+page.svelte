<script lang="ts">
    import { goto } from '$app/navigation';
    import { ArrowRight } from 'lucide-svelte';
    import type { PageData } from './$types';

    let { data }: { data: PageData } = $props();

    // Profile is reactive through data prop; layout handles realtime sync
    let profile = $derived(data.profile);
    let insights = $derived(data.insights);

</script>

<main class="min-h-screen pt-24 pb-32 px-4 md:px-8">
    <div class="max-w-6xl mx-auto">
        <!-- Header -->
        <div class="mb-10 flex items-end justify-between gap-4">
            <div>
                <h1 class="text-4xl md:text-5xl font-serif font-normal text-resin-charcoal tracking-[-0.02em]">Insights</h1>
                <p class="text-[#5E554A] text-base mt-2">
                    How your planned focus time compares with what happened
                </p>
            </div>
            {#if profile?.current_streak > 0}
                <p class="text-sm text-[#5E554A] text-right">
                    <span class="block text-2xl font-medium text-resin-charcoal tabular-nums leading-none mb-1">{profile?.current_streak ?? 0}</span>
                    day streak
                </p>
            {/if}
        </div>

        <!-- Key Metrics -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <!-- Total Completed -->
            <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                <p class="text-sm text-[#5E554A]">Plans completed</p>
                <p class="text-4xl font-medium text-resin-charcoal mt-2 tabular-nums">{insights.totalCompleted}</p>
                <p class="text-xs text-[#7B7266] mt-4">
                    {#if insights.totalCompleted === 0}
                        Complete your first plan to start tracking
                    {:else if insights.totalCompleted === 1}
                        2 more to show patterns
                    {:else}
                        All time
                    {/if}
                </p>
            </div>

            <!-- Estimate Accuracy -->
            <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                <p class="text-sm text-[#5E554A]">Estimate accuracy</p>
                <p class="text-2xl font-medium mt-2 leading-10 {insights.estimateAccuracy.includes('spot on') ? 'text-resin-forest' : 'text-resin-charcoal'}">
                    {#if insights.estimateAccuracy.includes('not enough')}
                        —
                    {:else if insights.estimateAccuracy.includes('spot on')}
                        Spot on
                    {:else}
                        {insights.estimateAccuracy}
                    {/if}
                </p>
                <p class="text-xs text-[#7B7266] mt-4">
                    {#if insights.estimateAccuracy.includes('not enough')}
                        Complete tasks to calculate accuracy
                    {:else if insights.estimateAccuracy.includes('spot on')}
                        Your estimates match how long tasks take
                    {:else}
                        Estimated time vs actual time
                    {/if}
                </p>
            </div>

            <!-- Peak Productivity -->
            <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                <p class="text-sm text-[#5E554A]">Peak hour</p>
                <p class="text-4xl font-medium text-[#9A5F2B] mt-2 tabular-nums">
                    {#if insights.mostActiveHour !== null}
                        {insights.mostActiveHour}:00
                    {:else}
                        <span class="text-resin-charcoal">—</span>
                    {/if}
                </p>
                <p class="text-xs text-[#7B7266] mt-4">
                    {#if insights.mostActiveHour !== null}
                        Hour you complete the most plans
                    {:else}
                        Complete plans to find your peak time
                    {/if}
                </p>
            </div>
        </div>

        <!-- Secondary Metrics -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
            <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                <p class="text-sm text-[#5E554A]">Average time per task</p>
                <p class="text-2xl font-medium text-resin-charcoal mt-2 tabular-nums">{insights.averageCompletionTime} min</p>
            </div>

            <div class="md:col-span-2 rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                <p class="text-sm text-[#5E554A]">Recent trend</p>
                <p class="text-base font-medium text-resin-charcoal mt-2">{insights.estimationTrend}</p>
            </div>
        </div>

        <!-- Recommendations -->
        <div>
            <h2 class="text-lg font-medium text-resin-charcoal mb-4">Next steps</h2>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                {#if insights.totalCompleted === 0}
                    <div class="p-4 rounded-xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7]">
                        <p class="text-sm font-medium text-resin-charcoal">Get started</p>
                        <p class="text-sm text-[#5E554A] mt-1">Complete your first plan to see insights</p>
                    </div>
                {:else if insights.totalCompleted < 3}
                    <div class="p-4 rounded-xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7]">
                        <p class="text-sm font-medium text-resin-charcoal">Complete {3 - insights.totalCompleted} more task{3 - insights.totalCompleted === 1 ? '' : 's'}</p>
                        <p class="text-sm text-[#5E554A] mt-1">Three finished tasks are enough to show patterns</p>
                    </div>
                {/if}

                {#if insights.mostActiveHour !== null}
                    <div class="p-4 rounded-xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7]">
                        <p class="text-sm font-medium text-resin-charcoal">Plan around your peak hour</p>
                        <p class="text-sm text-[#5E554A] mt-1">You finish the most at {insights.mostActiveHour}:00</p>
                    </div>
                {/if}

                {#if !insights.estimateAccuracy.includes('spot on') && !insights.estimateAccuracy.includes('not enough')}
                    <div class="p-4 rounded-xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7]">
                        <p class="text-sm font-medium text-resin-charcoal">Adjust estimates</p>
                        <p class="text-sm text-[#5E554A] mt-1">{insights.estimationTrend.toLowerCase()}</p>
                    </div>
                {/if}

                <div class="p-4 rounded-xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7]">
                    <p class="text-sm font-medium text-resin-charcoal">Protect your streak</p>
                    <p class="text-sm text-[#5E554A] mt-1">2 flex days per month keep your streak alive</p>
                </div>
            </div>
        </div>

        <!-- CTA to Amber -->
        <div class="mt-10">
            <button
                onclick={() => goto('/amber')}
                class="inline-flex items-center gap-2 h-11 px-5 bg-resin-charcoal text-white text-sm font-medium rounded-[10px] hover:bg-resin-forest active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
            >
                View your plans
                <ArrowRight size={16} strokeWidth={1.5} />
            </button>
        </div>
    </div>
</main>
