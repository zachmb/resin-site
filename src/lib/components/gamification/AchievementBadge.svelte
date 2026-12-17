<script lang="ts">
    import * as Icons from 'lucide-svelte';

    let {
        achievementId = '',
        name = '',
        description = '',
        icon = 'star',
        unlockedAt = null as string | null,
        isNew = false
    }: {
        achievementId: string;
        name: string;
        description: string;
        icon: string;
        unlockedAt: string | null;
        isNew: boolean;
    } = $props();

    const isUnlocked = $derived(unlockedAt !== null);

    // Map icon strings to lucide components
    const iconComponent = (iconName: string) => {
        const IconMap: Record<string, any> = {
            sprout: Icons.Sprout,
            flame: Icons.Flame,
            trophy: Icons.Trophy,
            crown: Icons.Crown,
            gem: Icons.Gem,
            diamond: Icons.Diamond,
            leaf: Icons.Leaf,
            tree: Icons.Trees,
            sparkles: Icons.Sparkles,
            sun: Icons.Sun,
            zap: Icons.Zap,
            star: Icons.Star,
            lock: Icons.Lock
        };
        return IconMap[iconName] || Icons.Star;
    };

    const formatDate = (isoString: string | null) => {
        if (!isoString) return '';
        const date = new Date(isoString);
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: '2-digit'
        });
    };

    const IconComp = $derived(iconComponent(icon));
    const LockIcon = Icons.Lock;
</script>

<div class="flex flex-col items-center gap-2 p-4 rounded-xl" title={description}>
    {#if isUnlocked}
        <div
            class={`w-16 h-16 rounded-full flex items-center justify-center bg-[#F3DFC7]/70 border border-resin-amber/20 ${
                isNew ? 'ring-2 ring-resin-amber ring-offset-2 ring-offset-[#FDFBF7]' : ''
            }`}
        >
            <IconComp size={24} strokeWidth={1.5} class="text-[#9A5F2B]" />
        </div>
        <p class="text-xs font-medium text-resin-charcoal text-center line-clamp-2">{name}</p>
        <p class="text-xs text-[#7B7266] tabular-nums">{formatDate(unlockedAt)}</p>
    {:else}
        <div class="w-16 h-16 rounded-full flex items-center justify-center bg-[#EFE9DF]">
            <LockIcon size={18} strokeWidth={1.5} class="text-[#7B7266]" />
        </div>
        <p class="text-xs font-medium text-[#7B7266] text-center line-clamp-2">{name}</p>
        <p class="text-xs text-[#7B7266]">Locked</p>
    {/if}
</div>
