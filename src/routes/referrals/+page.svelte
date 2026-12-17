<script lang="ts">
    import { Copy, Check } from "lucide-svelte";
    import type { PageData } from './$types';

    // Data from +page.server.ts load function — no more direct Supabase calls
    let { data }: { data: PageData } = $props();

    let copied = $state(false);

    function copyCode() {
        if (!data.referralCode) return;
        navigator.clipboard.writeText(data.referralCode);
        copied = true;
        setTimeout(() => (copied = false), 2000);
    }

    function getShareText(): string {
        if (!data.referralCode) return "Join me on Resin and let's focus together.";
        return `Join me on Resin. Use code ${data.referralCode} when you sign up and let's focus together.`;
    }

    function shareVia(platform: string) {
        const text = getShareText();
        const urls = {
            twitter: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`,
            copy: () => copyCode(),
            facebook: `https://www.facebook.com/sharer/sharer.php?quote=${encodeURIComponent(text)}`
        };

        if (platform === "copy") {
            copyCode();
        } else if (urls[platform as keyof typeof urls]) {
            window.open(
                urls[platform as keyof typeof urls] as string,
                "_blank",
                "noopener,noreferrer"
            );
        }
    }
</script>

<svelte:head>
    <title>Referrals & Free Tier | Resin</title>
</svelte:head>

<div class="min-h-screen bg-[#F5F0E8]">
    <div class="max-w-3xl mx-auto px-4 py-12">
        <!-- Header -->
        <div class="mb-8">
            <h1 class="text-4xl font-serif font-normal text-resin-charcoal mb-2 tracking-[-0.02em]">Invite friends, get Resin Pro</h1>
            <p class="text-base text-[#5E554A]">
                {data.isFree
                    ? "Invite 3 friends and earn a free month of Resin Pro."
                    : "You're on Resin Pro. Thanks for supporting Resin."}
            </p>
        </div>

        <!-- Free Tier Status -->
        {#if data.isFree}
            <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] shadow-[0_1px_2px_rgba(0,0,0,0.05)] p-6 mb-6">
                <div class="flex items-baseline justify-between mb-4">
                    <h2 class="text-lg font-medium text-resin-charcoal">Free month progress</h2>
                    <span class="text-2xl font-medium text-resin-charcoal tabular-nums">{data.referralCount} of 3</span>
                </div>

                <div class="space-y-2">
                    {#each [1, 2, 3] as i}
                        <div class="flex items-center gap-3 h-9">
                            <div
                                class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium tabular-nums {i <= data.referralCount
                                    ? 'bg-resin-forest text-white'
                                    : 'bg-[#EFE9DF] text-[#7B7266]'}"
                            >
                                {#if i <= data.referralCount}<Check size={14} strokeWidth={1.5} />{:else}{i}{/if}
                            </div>
                            <span
                                class="flex-1 text-sm {i <= data.referralCount
                                    ? 'text-resin-charcoal'
                                    : 'text-[#7B7266]'}"
                            >
                                {i <= data.referralCount ? "Friend referred" : `Refer friend ${i}`}
                            </span>
                            {#if i <= data.referralCount}
                                <span class="text-xs text-resin-forest">Done</span>
                            {/if}
                        </div>
                    {/each}
                </div>

                {#if data.referralCount >= 3}
                    <div class="mt-4 p-4 rounded-xl bg-[#E2EBE3] border border-resin-forest/20">
                        <p class="text-sm text-resin-forest">You've earned a free month of Resin Pro. We'll credit your account and email you when it's applied.</p>
                    </div>
                {/if}
            </div>
        {/if}

        <!-- Referral Code -->
        <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] shadow-[0_1px_2px_rgba(0,0,0,0.05)] p-6 mb-6">
            <h2 class="text-lg font-medium text-resin-charcoal mb-4">Your referral code</h2>

            {#if data.referralCode}
                <div class="flex items-center gap-3 p-2 pl-4 bg-[#EFE9DF]/60 rounded-xl border border-[rgba(37,35,31,0.08)]">
                    <code class="flex-1 text-base font-mono text-resin-charcoal">{data.referralCode}</code>
                    <button
                        onclick={copyCode}
                        class="h-9 px-4 rounded-lg text-sm font-medium flex items-center gap-2 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] {copied
                            ? 'bg-resin-forest text-white'
                            : 'bg-resin-charcoal text-white hover:bg-resin-forest'}"
                    >
                        {#if copied}<Check size={16} strokeWidth={1.5} />{:else}<Copy size={16} strokeWidth={1.5} />{/if}
                        {copied ? "Copied" : "Copy"}
                    </button>
                </div>

                <p class="text-xs text-[#7B7266] mt-3">
                    When a friend signs up with this code, you both get rewards
                </p>
            {:else}
                <div class="p-4 rounded-xl border border-resin-amber/30 bg-[#F3DFC7]/50 text-sm text-[#9A5F2B]">
                    Your referral code isn't available yet. Contact support before sharing an invite.
                </div>
            {/if}
        </div>

        <!-- Share Options -->
        <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] shadow-[0_1px_2px_rgba(0,0,0,0.05)] p-6 mb-6">
            <h2 class="text-lg font-medium text-resin-charcoal mb-4">Share your code</h2>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
                <button
                    onclick={() => shareVia("twitter")}
                    disabled={!data.referralCode}
                    class="h-11 px-4 rounded-[10px] border border-[rgba(37,35,31,0.08)] bg-[#EFE9DF]/60 text-sm font-medium text-resin-charcoal hover:bg-[#EFE9DF] active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    X (Twitter)
                </button>
                <button
                    onclick={() => shareVia("copy")}
                    disabled={!data.referralCode}
                    class="h-11 px-4 rounded-[10px] border border-[rgba(37,35,31,0.08)] bg-[#EFE9DF]/60 text-sm font-medium text-resin-charcoal hover:bg-[#EFE9DF] active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <Copy size={16} strokeWidth={1.5} class="text-[#5E554A]" /> Copy code
                </button>
                <button
                    onclick={() => shareVia("facebook")}
                    disabled={!data.referralCode}
                    class="h-11 px-4 rounded-[10px] border border-[rgba(37,35,31,0.08)] bg-[#EFE9DF]/60 text-sm font-medium text-resin-charcoal hover:bg-[#EFE9DF] active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    Facebook
                </button>
            </div>

            <p class="text-xs text-[#7B7266] mt-4">Or share this text</p>
            <p class="text-sm text-[#5E554A] mt-2 p-3 bg-[#EFE9DF]/60 rounded-lg">{getShareText()}</p>
        </div>

        <!-- Referral History -->
        {#if data.referrals.length > 0}
            <div class="rounded-2xl border border-[rgba(37,35,31,0.08)] bg-[#FDFBF7] shadow-[0_1px_2px_rgba(0,0,0,0.05)] p-6">
                <h2 class="text-lg font-medium text-resin-charcoal mb-4">Your referrals</h2>

                <div class="divide-y divide-[rgba(37,35,31,0.08)]">
                    {#each data.referrals as referral}
                        <div class="flex items-center justify-between py-3">
                            <div>
                                <p class="text-sm font-medium text-resin-charcoal">{referral.referredUserName}</p>
                                <p class="text-xs text-[#7B7266] tabular-nums">
                                    Referred on {new Date(referral.referral_date).toLocaleDateString()}
                                </p>
                            </div>
                            <span
                                class="text-xs {referral.reward_applied
                                    ? 'text-resin-forest'
                                    : 'text-[#9A5F2B]'}"
                            >
                                {referral.reward_applied ? "Rewarded" : "Pending"}
                            </span>
                        </div>
                    {/each}
                </div>
            </div>
        {/if}

        <!-- How It Works -->
        <div class="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
                <p class="text-sm text-[#7B7266] tabular-nums mb-2">1</p>
                <h3 class="text-sm font-medium text-resin-charcoal mb-1">Share your code</h3>
                <p class="text-sm text-[#5E554A]">Give friends your referral code</p>
            </div>
            <div>
                <p class="text-sm text-[#7B7266] tabular-nums mb-2">2</p>
                <h3 class="text-sm font-medium text-resin-charcoal mb-1">They sign up</h3>
                <p class="text-sm text-[#5E554A]">They enter your code when creating their account</p>
            </div>
            <div>
                <p class="text-sm text-[#7B7266] tabular-nums mb-2">3</p>
                <h3 class="text-sm font-medium text-resin-charcoal mb-1">You both get Pro time</h3>
                <p class="text-sm text-[#5E554A]">You each earn free Resin Pro time</p>
            </div>
        </div>
    </div>
</div>
