<script lang="ts">
    import { enhance } from "$app/forms";
    import { page } from "$app/stores";
    import { fade } from "svelte/transition";
    import {
        User, SlidersHorizontal, Users, Link2, Smartphone, Heart, Lock, KeyRound, ShieldCheck,
        Mail, Webhook, MessageSquare, Send, MessagesSquare, FileText, Puzzle, Globe, MonitorSmartphone,
        Zap, Star, Leaf, Flame, BatteryLow, CloudRain, LogOut, ChevronLeft, Check, CodeXml,
        UserPlus, Inbox, Clock, Info, TriangleAlert
    } from "lucide-svelte";

    let { session, profile, profileSettingsLoadFailed = false, tasteData, deviceTokens = [], deviceTokensLoadFailed = false, commandConfigs = [], commandConfigsLoadFailed = false, friends = [], friendsLoadFailed = false, incomingRequests = [], outgoingRequests = [] } = $props<{
        session: any;
        profile: any;
        profileSettingsLoadFailed?: boolean;
        tasteData?: any;
        deviceTokens?: any[];
        deviceTokensLoadFailed?: boolean;
        commandConfigs?: any[];
        commandConfigsLoadFailed?: boolean;
        friends?: any[];
        friendsLoadFailed?: boolean;
        incomingRequests?: any[];
        outgoingRequests?: any[];
    }>();

    let loading = $state(false);
    let successMessage = $state("");
    let settingsError = $state("");
    let accountDeletionError = $state("");
    let tokenError = $state("");
    let friendActionError = $state("");
    let removingFriendId = $state<string | null>(null);
    let friendRequestActionId = $state<string | null>(null);
    let deviceActionError = $state("");
    let removingDeviceId = $state<string | null>(null);
    let showDocs = $state(false);
    let generatedToken = $state("");
    let mobileShowContent = $state(false);
    let deleteConfirmation = $state("");
    let deleteCollaborationConfirmed = $state(false);
    const allowDeveloperInstall = import.meta.env.DEV;
    let calendarConnectionError = $derived(
        $page.url.searchParams.get('error') === 'calendar-connection-expired'
            ? 'The Google Calendar connection expired. Please try again.'
            : ''
    );
    type AccountCategory =
        | "profile"
        | "preferences"
        | "friends"
        | "integrations"
        | "api"
        | "privacy"
        | "taste"
        | "devices"
        | "hardened";

    const accountCategories = new Set<AccountCategory>([
        "profile",
        "preferences",
        "friends",
        "integrations",
        "api",
        "privacy",
        "taste",
        "devices",
        "hardened"
    ]);

    function categoryFromUrl(): AccountCategory {
        const section = $page.url.searchParams.get("section") as AccountCategory | null;
        return section && accountCategories.has(section) ? section : "profile";
    }

    const initialCategory = categoryFromUrl();
    let urlCategory = $state<AccountCategory>(initialCategory);
    let activeCategory = $state<AccountCategory>(initialCategory);

    $effect(() => {
        const category = categoryFromUrl();
        if (category !== urlCategory) {
            urlCategory = category;
            activeCategory = category;
        }
    });

    // Hardened mode management
    let showHardenedModal = $state(false);
    let hardenedConfirmed = $state(false);
    let showEmergencyUnlock = $state(false);
    let hardenedModeError = $state("");
    let hardenedModeSaving = $state(false);

    // Command config management
    let editingCommandType = $state<string | null>(null);
    let commandConfigForm = $state<Record<string, string>>({});
    let commandConfigError = $state("");
    let commandConfigAction = $state<"save" | "toggle" | "delete" | null>(null);

    const commandTypes = [
        { type: 'send-email', icon: Mail, label: 'Email', fields: ['email_address'] },
        { type: 'webhook', icon: Webhook, label: 'Webhook', fields: ['url'] },
        { type: 'slack', icon: MessageSquare, label: 'Slack', fields: ['webhook_url', 'channel'] },
        { type: 'telegram', icon: Send, label: 'Telegram', fields: ['bot_token', 'chat_id'] },
        { type: 'discord', icon: MessagesSquare, label: 'Discord', fields: ['webhook_url'] },
        { type: 'notion', icon: FileText, label: 'Notion', fields: ['api_key', 'database_id'] }
    ];

    const fieldLabels: Record<string, string> = {
        email_address: 'Email address',
        url: 'Webhook URL',
        webhook_url: 'Webhook URL',
        channel: 'Channel',
        bot_token: 'Bot token',
        chat_id: 'Chat ID',
        api_key: 'API key',
        api_secret: 'API secret',
        access_token: 'Access token',
        access_token_secret: 'Access token secret',
        database_id: 'Database ID'
    };

    const secretFields = new Set([
        'api_key',
        'api_secret',
        'access_token',
        'access_token_secret',
        'bot_token',
        'url',
        'webhook_url'
    ]);

    function isSecretField(field: string) {
        return secretFields.has(field);
    }

    function getCommandConfig(type: string) {
        return commandConfigs.find((c: any) => c.command_type === type);
    }

    function startEditingCommand(type: string) {
        commandConfigError = "";
        editingCommandType = type;
        const existing = getCommandConfig(type);
        if (existing?.config) {
            commandConfigForm = { ...existing.config };
        } else {
            commandConfigForm = {};
        }
    }

    function cancelEditing() {
        commandConfigError = "";
        editingCommandType = null;
        commandConfigForm = {};
    }

    const handleSettingsSubmit = () => {
        loading = true;
        successMessage = "";
        settingsError = "";
        return async ({ result, update }: { result: any; update: () => Promise<void> }) => {
            loading = false;
            if (result.type === "success" && result.data?.success === true) {
                successMessage = "Settings saved";
                setTimeout(() => {
                    successMessage = "";
                }, 3000);
            } else {
                settingsError = result.type === "failure" && typeof result.data?.error === "string"
                    ? result.data.error
                    : "Settings could not be saved. Please try again.";
            }
            await update();
        };
    };

    const formatDate = (dateString?: string, fallbackDate?: string) => {
        const dateToFormat = dateString || fallbackDate;
        if (!dateToFormat) return "Member since today";
        return new Date(dateToFormat).toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
        });
    };

    const formatRelativeTime = (dateString?: string | null) => {
        if (!dateString) return "Never";
        const date = new Date(dateString);
        if (!Number.isFinite(date.getTime())) return "Unknown";
        const now = new Date();
        const diff = now.getTime() - date.getTime();
        const minutes = Math.floor(diff / 60000);
        const hours = Math.floor(diff / 3600000);
        const days = Math.floor(diff / 86400000);

        if (minutes < 1) return "Just now";
        if (minutes < 60) return `${minutes} min ago`;
        if (hours < 24) return `${hours} hour${hours > 1 ? "s" : ""} ago`;
        if (days < 7) return `${days} day${days > 1 ? "s" : ""} ago`;
        return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    };

    const getAvailabilityTime = (hour: number, type: 'start' | 'end') => {
        const h = Math.floor(hour).toString().padStart(2, '0');
        return `${h}:00`;
    };

    const getPlatformIcon = (platform: string) => {
        if (platform === "apns" || platform === "ios") return { icon: Smartphone, label: "iOS app" };
        if (platform === "extension") return { icon: Puzzle, label: "Browser extension" };
        if (platform === "web") return { icon: Globe, label: "Web app" };
        return { icon: MonitorSmartphone, label: "Connected device" };
    };

    const isDeviceRecent = (dateString?: string | null) => {
        if (!dateString) return false;
        const time = new Date(dateString).getTime();
        return Number.isFinite(time) && Date.now() - time < 24 * 60 * 60 * 1000;
    };

    const categories = [
        { id: "profile", label: "Profile", icon: User },
        { id: "preferences", label: "Preferences", icon: SlidersHorizontal },
        { id: "friends", label: "Friends", icon: Users },
        { id: "integrations", label: "Integrations", icon: Link2 },
        { id: "devices", label: "Devices", icon: Smartphone },
        { id: "taste", label: "Taste profile", icon: Heart },
        { id: "hardened", label: "No-exit sessions", icon: Lock },
        { id: "api", label: "API", icon: KeyRound },
        { id: "privacy", label: "Privacy", icon: ShieldCheck },
    ] as const;

    const feelingIcons: Record<string, typeof Zap> = {
        "Flow State": Zap,
        Proud: Star,
        Relieved: Leaf,
        Energized: Flame,
        Drained: BatteryLow,
        Frustrated: CloudRain,
    };

    const topFeelings = $derived(
        tasteData?.feelingCounts
            ? (Object.entries(tasteData.feelingCounts) as [string, number][]).sort(
                  (a, b) => b[1] - a[1],
              )
            : [],
    );

    const totalRatings = $derived(tasteData?.ratingHistory?.length || 0);
    const avgRating = $derived(
        totalRatings > 0
            ? Math.round(
                  (tasteData.ratingHistory.reduce(
                      (acc: number, curr: any) => acc + curr.rating,
                      0,
                  ) /
                      totalRatings) *
                      10,
              ) / 10
            : 0,
    );
</script>

<main
    class="w-full h-full min-h-screen pt-24 pb-32 px-4 sm:px-6 relative z-10 flex flex-col max-w-7xl mx-auto"
>
    <!-- Header -->
    <div class="flex items-center justify-between mb-8">
        <div>
            <h1 class="text-3xl font-serif font-normal text-resin-charcoal">
                Account
            </h1>
            <p class="text-[#5E554A] mt-1">
                Profile, preferences, devices and connected services
            </p>
        </div>
    </div>

    <!-- Two-Panel Layout -->
    <div class="flex gap-6 flex-1 relative min-h-[600px]">
        <!-- Left Panel: Settings Navigation (full width on mobile when not showing content) -->
        <div
            class="flex-shrink-0 w-full sm:w-80 flex-col bg-[#FDFBF7] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.05)] border border-[rgba(37,35,31,0.08)] overflow-hidden {mobileShowContent ? 'hidden sm:flex' : 'flex'}"
        >
            <!-- Profile Card at Top -->
            <div
                class="p-6 border-b border-[rgba(37,35,31,0.08)] space-y-4"
            >
                <div class="flex items-center gap-4">
                    <div
                        class="w-12 h-12 rounded-xl bg-resin-charcoal text-white flex items-center justify-center text-lg font-medium"
                    >
                        {session?.user.email?.[0].toUpperCase() ?? "U"}
                    </div>
                    <div class="flex-1 min-w-0">
                        <h2 class="font-medium text-resin-charcoal truncate">
                            {session?.user.email?.split("@")[0] ?? "User"}
                        </h2>
                        <p class="text-xs text-[#7B7266] truncate">
                            {session?.user.email ?? ""}
                        </p>
                    </div>
                </div>
            </div>

            <!-- Settings Categories -->
            <div class="overflow-y-auto flex-1 p-2 space-y-1 custom-scrollbar">
                {#each categories as category (category.id)}
                    <button
                        onclick={() => { activeCategory = category.id; mobileShowContent = true; }}
                        class="w-full text-left h-9 px-3 rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] border {activeCategory ===
                        category.id
                            ? 'bg-[#EFE9DF] border-[rgba(37,35,31,0.08)] text-resin-charcoal'
                            : 'border-transparent text-[#5E554A] hover:bg-[#EFE9DF]/60 hover:text-resin-charcoal'}"
                    >
                        <div class="flex items-center gap-3">
                            <category.icon size={16} strokeWidth={1.5} class="shrink-0 {activeCategory === category.id ? 'text-resin-charcoal' : 'text-[#7B7266]'}" />
                            <span
                                class="font-medium text-sm"
                            >
                                {category.label}
                            </span>
                        </div>
                    </button>
                {/each}
            </div>

            <!-- Sign Out Button -->
            <div class="p-3 border-t border-[rgba(37,35,31,0.08)]">
                <form method="POST" action="/logout" class="w-full">
                    <button
                        class="w-full px-4 py-2 bg-[#B4473C]/5 text-[#B4473C] border border-[#B4473C]/20 rounded-xl text-sm font-medium hover:bg-[#B4473C]/10 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center justify-center gap-2"
                    >
                        <LogOut size={16} strokeWidth={1.5} />
                        Sign out
                    </button>
                </form>
            </div>
        </div>

        <!-- Right Panel: Settings Content (full width on mobile when content is shown) -->
        <div
            class="flex-1 flex-col bg-[#FDFBF7] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.05)] border border-[rgba(37,35,31,0.08)] overflow-hidden sm:flex {mobileShowContent ? 'flex' : 'hidden'}"
        >
            <!-- Mobile back button -->
            <button
                class="sm:hidden flex items-center gap-2 p-4 text-sm font-medium text-resin-forest border-b border-[rgba(37,35,31,0.08)]"
                onclick={() => (mobileShowContent = false)}
            >
                <ChevronLeft size={16} strokeWidth={1.5} />
                Back
            </button>
            {#if activeCategory === "profile"}
                <!-- Profile Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-[rgba(37,35,31,0.08)] space-y-1"
                >
                    <h2
                        class="text-2xl font-serif font-normal text-resin-charcoal"
                    >
                        Profile
                    </h2>
                    <p class="text-sm text-[#7B7266]">
                        View your account information
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    <!-- Email Section -->
                    <section>
                        <h3
                            class="text-xs font-medium text-[#7B7266] mb-3"
                        >
                            Account
                        </h3>
                        <div
                            class="bg-[#FDFBF7] rounded-xl p-4 border border-[rgba(37,35,31,0.08)] space-y-3"
                        >
                            <div>
	                                <div class="text-xs text-[#7B7266] font-medium">
	                                    Email address
	                                </div>
                                <div
                                    class="text-sm font-mono text-resin-charcoal mt-1"
                                >
                                    {session?.user.email ?? "—"}
                                </div>
                            </div>
                            <div class="border-t border-[rgba(37,35,31,0.08)] pt-3">
	                                <div class="text-xs text-[#7B7266] font-medium">
	                                    Member since
	                                </div>
                                <div class="text-sm text-resin-charcoal mt-1">
                                    {formatDate(
                                        profile?.created_at,
                                        session?.user.created_at,
                                    )}
                                </div>
                            </div>
                        </div>
                    </section>

                    <!-- Storage Info -->
                    <section>
                        <h3
                            class="text-xs font-medium text-[#7B7266] mb-3"
                        >
                            Storage
                        </h3>
                        <div
                            class="bg-[#FDFBF7] rounded-xl p-4 border border-[rgba(37,35,31,0.08)]"
                        >
                            <p class="text-sm text-[#5E554A]">
                                All your notes and sessions are stored in Supabase
                                with row-level security and encrypted in transit
                                and at rest. We never sell your data or share your
                                private notes.
                            </p>
                        </div>
                    </section>
                </div>
            {:else if activeCategory === "preferences"}
                <!-- Preferences Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-[rgba(37,35,31,0.08)] space-y-1"
                >
                    <h2
                        class="text-2xl font-serif font-normal text-resin-charcoal"
                    >
                        Work preferences
                    </h2>
                    <p class="text-sm text-[#7B7266]">
                        Customize how Resin organizes your deep work
                    </p>
                </div>

                <div class="overflow-y-auto flex-1 p-6 custom-scrollbar">
                    {#if profileSettingsLoadFailed}
                        <p class="mb-6 rounded-lg border border-resin-amber/30 bg-resin-amber/10 p-3 text-sm text-[#9A5F2B]" role="alert">
                            Preferences could not be loaded completely. Reload before saving so existing availability and privacy settings are not overwritten with defaults.
                        </p>
                    {/if}
                    <form
                        method="POST"
                        action="?/updateProfile"
                        use:enhance={handleSettingsSubmit}
                        class="space-y-6"
                    >
                        <!-- Weekly Availability -->
                        <section>
                            <h3
                                class="text-xs font-medium text-[#7B7266] mb-4"
                            >
                                Weekly availability
                            </h3>
                            <p class="text-sm text-[#7B7266] mb-6">
                                Set your availability for each day. Plans will schedule within these windows.
                            </p>
                            <div class="space-y-3">
                                {#each ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as day, index}
                                    <div class="bg-[#FDFBF7] rounded-xl px-4 py-3 border border-[rgba(37,35,31,0.08)]">
                                        <div class="flex items-center gap-4">
                                            <div class="w-20 flex-shrink-0">
                                                <p class="font-medium text-resin-charcoal text-sm">{day}</p>
                                            </div>
                                            <div class="flex-1 flex items-center gap-3">
                                                <div class="flex items-center gap-2">
                                                    <label for="start_{index}" class="text-xs text-[#7B7266]">From</label>
                                                    <input
                                                        type="time"
                                                        id="start_{index}"
                                                        name="availability_start_{index}"
                                                        value={getAvailabilityTime(profile?.availability_schedule?.[index]?.start ?? 16, 'start')}
                                                        class="w-28 px-4 py-2 bg-white border border-[rgba(37,35,31,0.08)] rounded-lg focus:outline-none focus:border-resin-amber text-resin-charcoal font-medium text-base"
                                                    />
                                                </div>
                                                <span class="text-[#7B7266]" aria-hidden="true">–</span>
                                                <div class="flex items-center gap-2">
                                                    <label for="end_{index}" class="text-xs text-[#7B7266]">To</label>
                                                    <input
                                                        type="time"
                                                        id="end_{index}"
                                                        name="availability_end_{index}"
                                                        value={getAvailabilityTime(profile?.availability_schedule?.[index]?.end ?? 22, 'end')}
                                                        class="w-28 px-4 py-2 bg-white border border-[rgba(37,35,31,0.08)] rounded-lg focus:outline-none focus:border-resin-amber text-resin-charcoal font-medium text-base"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                {/each}
                            </div>
                        </section>

                        <!-- Widget Settings -->
                        <section class="pt-6">
                            <h3
                                class="text-xs font-medium text-[#7B7266] mb-4"
                            >
                                App settings
                            </h3>
                            <label
                                class="flex items-start gap-4 cursor-pointer group"
                            >
                                <div
                                    class="relative flex items-center justify-center pt-1"
                                >
                                    <input
                                        type="checkbox"
                                        name="widget_enabled"
                                        class="peer sr-only"
                                        checked={profile?.widget_enabled ?? true}
                                    />
                                    <div
                                        class="w-11 h-6 bg-resin-earth/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[6px] after:left-[2px] after:bg-white after:border-[rgba(37,35,31,0.12)] after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-resin-forest transition-colors duration-150 after:duration-150 after:ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    ></div>
                                </div>
                                <div class="space-y-1 flex-1">
                                    <div
                                        class="text-sm font-medium text-resin-charcoal group-hover:text-resin-forest transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    >
                                        Show next plan widget
                                    </div>
                                    <p
                                        class="text-xs text-[#7B7266] leading-relaxed"
                                    >
                                        Enable or disable the home screen widget
                                        showing your next upcoming Amber plan.
                                    </p>
                                </div>
                            </label>
                            <label
                                class="flex items-start gap-4 cursor-pointer group mt-6"
                            >
                                <div
                                    class="relative flex items-center justify-center pt-1"
                                >
                                    <input
                                        type="checkbox"
                                        name="sync_notes"
                                        class="peer sr-only"
                                        checked={profile?.sync_notes === true}
                                    />
                                    <div
                                        class="w-11 h-6 bg-resin-earth/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[6px] after:left-[2px] after:bg-white after:border-[rgba(37,35,31,0.12)] after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-resin-forest transition-colors duration-150 after:duration-150 after:ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    ></div>
                                </div>
                                <div class="space-y-1 flex-1">
                                    <div
                                        class="text-sm font-medium text-resin-charcoal group-hover:text-resin-forest transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    >
                                        Share note context with API clients
                                    </div>
                                    <p
                                        class="text-xs text-[#7B7266] leading-relaxed"
                                    >
                                        Allow personal access tokens to include
                                        recent Amber note text in schedule API
                                        responses.
                                    </p>
                                </div>
                            </label>
                        </section>

                        <!-- Save Button -->
                        <div
                            class="border-t border-[rgba(37,35,31,0.08)] pt-6 flex items-center justify-between gap-4"
                        >
                            <div class="min-h-6">
                                {#if successMessage}
                                    <span
                                        transition:fade
                                        class="text-sm font-medium text-resin-forest flex items-center gap-2"
                                    >
                                        <Check size={16} strokeWidth={1.5} />
                                        {successMessage}
                                    </span>
                                {:else if settingsError}
                                    <span class="text-sm font-medium text-[#B4473C]" role="alert">
                                        {settingsError}
                                    </span>
                                {/if}
                            </div>
                            <button
                                type="submit"
                                disabled={loading || profileSettingsLoadFailed}
                                class="h-10 px-5 bg-resin-forest text-white rounded-lg font-medium text-sm hover:bg-resin-charcoal transition-[color,background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:opacity-50 flex items-center gap-2"
                            >
                                {#if loading}
                                    <svg
                                        class="animate-spin h-4 w-4"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                    >
                                        <circle
                                            class="opacity-25"
                                            cx="12"
                                            cy="12"
                                            r="10"
                                            stroke="currentColor"
                                            stroke-width="4"
                                        ></circle>
                                        <path
                                            class="opacity-75"
                                            fill="currentColor"
                                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                        ></path>
                                    </svg>
                                {/if}
                                Save changes
                            </button>
                        </div>
                    </form>
                </div>
            {:else if activeCategory === "friends"}
                <!-- Friends Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-[rgba(37,35,31,0.08)] space-y-1"
                >
                    <h2
                        class="text-2xl font-serif font-normal text-resin-charcoal"
                    >
                        Friends
                    </h2>
                    <p class="text-sm text-[#7B7266]">
                        Connect with other Resin users to share progress
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    {#if friendActionError}
                        <p class="rounded-lg border border-[#B4473C]/20 bg-[#B4473C]/5 p-3 text-sm text-[#B4473C]" role="alert">
                            {friendActionError}
                        </p>
                    {/if}
                    {#if friendsLoadFailed}
                        <p class="rounded-lg border border-resin-amber/30 bg-resin-amber/10 p-3 text-sm text-[#9A5F2B]" role="alert">
                            Friends and pending requests could not be loaded completely. Reload before assuming a connection or request is absent.
                        </p>
                    {/if}
                    <!-- Add Friend Section -->
                    <section
                        class="bg-[#FDFBF7] rounded-xl p-6 border border-[rgba(37,35,31,0.08)]"
                    >
                        <h3
                            class="font-medium text-resin-charcoal mb-4 flex items-center gap-2"
                        >
                            <UserPlus size={16} strokeWidth={1.5} class="text-[#7B7266]" />
                            Add a friend
                        </h3>
                        <form
                            method="POST"
                            action="?/addFriend"
                            use:enhance={() => {
                                loading = true;
                                friendActionError = "";
                                return async ({ result, update }) => {
                                    loading = false;
                                    if (result.type === "success" && result.data?.success === true) {
                                        successMessage = "Friend request sent";
                                        setTimeout(() => {
                                            successMessage = "";
                                        }, 3000);
                                        await update();
                                    } else {
                                        friendActionError = result.type === "failure" && typeof result.data?.error === "string"
                                            ? result.data.error
                                            : "Friend request could not be sent. Please try again.";
                                    }
                                };
                            }}
                            class="space-y-4"
                        >
                            <div>
                                <label
                                    for="friend_email"
                                    class="block text-sm font-medium text-resin-charcoal mb-2"
                                >
                                    Email address
                                </label>
                                <input
                                    type="email"
                                    id="friend_email"
                                    name="friend_email"
                                    placeholder="Email"
                                    class="w-full h-10 px-3 bg-white border border-[rgba(37,35,31,0.12)] rounded-lg focus:outline-none focus:border-resin-amber transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] text-resin-charcoal placeholder-[#7B7266]"
                                    required
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={loading}
                                class="w-full h-10 px-4 bg-resin-forest text-white rounded-lg font-medium text-sm hover:bg-resin-charcoal transition-[color,background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {#if loading}
                                    <svg
                                        class="animate-spin h-4 w-4"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                    >
                                        <circle
                                            class="opacity-25"
                                            cx="12"
                                            cy="12"
                                            r="10"
                                            stroke="currentColor"
                                            stroke-width="4"
                                        ></circle>
                                        <path
                                            class="opacity-75"
                                            fill="currentColor"
                                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                        ></path>
                                    </svg>
                                {/if}
                                Send friend request
                            </button>
                            {#if successMessage}
                                <div
                                    transition:fade
                                    class="p-3 bg-resin-forest/10 border border-[rgba(37,35,31,0.08)] text-resin-forest text-sm font-medium rounded-lg"
                                >
                                    {successMessage}
                                </div>
                            {/if}
                        </form>
                    </section>

                    <!-- Friends List -->
                    <section
                        class="bg-[#FDFBF7] rounded-xl p-6 border border-[rgba(37,35,31,0.08)]"
                    >
                        <h3
                            class="font-medium text-resin-charcoal mb-4 flex items-center gap-2"
                        >
                            <Users size={16} strokeWidth={1.5} class="text-[#7B7266]" />
                            Your friends
                        </h3>
                        {#if friends.length > 0}
                            <div class="space-y-2">
                                {#each friends as friend (friend.id)}
                                    <div
                                        class="flex items-center justify-between p-3 bg-white rounded-lg border border-[rgba(37,35,31,0.08)] hover:border-[rgba(37,35,31,0.16)] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    >
                                        <div>
                                            <p class="text-sm font-medium text-resin-charcoal">
                                                {friend.displayName}
                                            </p>
                                            <p class="text-xs text-[#7B7266]">
                                                Friends since {new Date(friend.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                            </p>
                                        </div>
                                        <form
                                            method="POST"
                                            action="?/removeFriend"
                                            use:enhance={({ cancel }) => {
                                                if (!window.confirm(`Remove ${friend.displayName} from your friends?`)) {
                                                    cancel();
                                                    return;
                                                }
                                                removingFriendId = friend.id;
                                                friendActionError = "";
                                                return async ({ result, update }) => {
                                                    removingFriendId = null;
                                                    if (result.type === "success" && result.data?.success === true) {
                                                        successMessage = "Friend removed";
                                                        setTimeout(() => {
                                                            successMessage = "";
                                                        }, 3000);
                                                    } else {
                                                        friendActionError = result.type === "failure" && typeof result.data?.error === "string"
                                                            ? result.data.error
                                                            : "Friend could not be removed. Please try again.";
                                                    }
                                                    await update();
                                                };
                                            }}
                                        >
                                            <input type="hidden" name="friendship_id" value={friend.id} />
                                            <button
                                                type="submit"
                                                disabled={removingFriendId !== null}
                                                class="px-3 py-1.5 text-xs font-medium text-[#B4473C] bg-[#B4473C]/5 border border-[#B4473C]/20 rounded-lg hover:bg-[#B4473C]/10 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                {removingFriendId === friend.id ? "Removing…" : "Remove"}
                                            </button>
                                        </form>
                                    </div>
                                {/each}
                            </div>
                        {:else if !friendsLoadFailed}
                            <div
                                class="bg-[#FDFBF7] rounded-lg p-8 border border-dashed border-[rgba(37,35,31,0.08)] text-center"
                            >
                                <p class="text-sm text-resin-charcoal font-medium">
                                    No friends yet
                                </p>
                                <p class="text-xs text-[#7B7266] mt-1">
                                    Send a friend request by email to connect
                                </p>
                            </div>
                        {/if}
                    </section>

                    <!-- Incoming Friend Requests -->
                    {#if incomingRequests.length > 0}
                        <section
                            class="bg-[#FDFBF7] rounded-xl p-6 border border-[rgba(37,35,31,0.08)]"
                        >
                            <h3
                                class="font-medium text-resin-charcoal mb-4 flex items-center gap-2"
                            >
                                <Inbox size={16} strokeWidth={1.5} class="text-[#7B7266]" />
                                Friend requests
                            </h3>
                            <div class="space-y-3">
                                {#each incomingRequests as request (request.id)}
                                    <div
                                        class="flex items-center justify-between p-4 bg-resin-amber/5 rounded-lg border border-resin-amber/20"
                                    >
                                        <div>
                                            <p class="text-sm font-medium text-resin-charcoal">
                                                {request.fromDisplayName}
                                            </p>
                                            <p class="text-xs text-[#7B7266]">
                                                sent {new Date(request.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                            </p>
                                        </div>
                                        <div class="flex gap-2">
                                            <form
                                                method="POST"
                                                action="?/acceptFriend"
                                                use:enhance={() => {
                                                    friendRequestActionId = request.id;
                                                    friendActionError = "";
                                                    return async ({ result, update }) => {
                                                        friendRequestActionId = null;
                                                        if (result.type === "success" && result.data?.success === true) {
                                                            successMessage = "Friend request accepted";
                                                            setTimeout(() => {
                                                                successMessage = "";
                                                            }, 3000);
                                                        } else {
                                                            friendActionError = result.type === "failure" && typeof result.data?.error === "string"
                                                                ? result.data.error
                                                                : "Friend request could not be accepted. Please try again.";
                                                        }
                                                        await update();
                                                    };
                                                }}
                                                class="inline"
                                            >
                                                <input type="hidden" name="request_id" value={request.id} />
                                                <button
                                                    type="submit"
                                                    disabled={friendRequestActionId !== null}
                                                    class="px-3 py-1.5 text-xs font-medium text-resin-forest bg-resin-forest/10 hover:bg-resin-forest/20 rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    {friendRequestActionId === request.id ? "Working…" : "Accept"}
                                                </button>
                                            </form>
                                            <form
                                                method="POST"
                                                action="?/rejectFriend"
                                                use:enhance={() => {
                                                    friendRequestActionId = request.id;
                                                    friendActionError = "";
                                                    return async ({ result, update }) => {
                                                        friendRequestActionId = null;
                                                        if (result.type === "success" && result.data?.success === true) {
                                                            successMessage = "Friend request rejected";
                                                            setTimeout(() => {
                                                                successMessage = "";
                                                            }, 3000);
                                                        } else {
                                                            friendActionError = result.type === "failure" && typeof result.data?.error === "string"
                                                                ? result.data.error
                                                                : "Friend request could not be rejected. Please try again.";
                                                        }
                                                        await update();
                                                    };
                                                }}
                                                class="inline"
                                            >
                                                <input type="hidden" name="request_id" value={request.id} />
                                                <button
                                                    type="submit"
                                                    disabled={friendRequestActionId !== null}
                                                    class="px-3 py-1.5 text-xs font-medium text-[#7B7266] bg-resin-earth/5 hover:bg-resin-earth/10 rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    {friendRequestActionId === request.id ? "Working…" : "Reject"}
                                                </button>
                                            </form>
                                        </div>
                                    </div>
                                {/each}
                            </div>
                        </section>
                    {/if}

                    <!-- Outgoing Friend Requests -->
                    {#if outgoingRequests.length > 0}
                        <section
                            class="bg-[#FDFBF7] rounded-xl p-6 border border-[rgba(37,35,31,0.08)]"
                        >
                            <h3
                                class="font-medium text-resin-charcoal mb-4 flex items-center gap-2"
                            >
                                <Clock size={16} strokeWidth={1.5} class="text-[#7B7266]" />
                                Sent requests
                            </h3>
                            <div class="space-y-2">
                                {#each outgoingRequests as request (request.id)}
                                    <div
                                        class="flex items-center justify-between p-3 bg-white rounded-lg border border-[rgba(37,35,31,0.08)] hover:border-[rgba(37,35,31,0.16)] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    >
                                        <div>
                                            <p class="text-sm font-medium text-resin-charcoal">
                                                {request.toDisplayName}
                                            </p>
                                            <p class="text-xs text-[#7B7266]">
                                                sent {new Date(request.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                            </p>
                                        </div>
                                        <form
                                            method="POST"
                                            action="?/cancelFriendRequest"
                                            use:enhance={() => {
                                                friendRequestActionId = request.id;
                                                friendActionError = "";
                                                return async ({ result, update }) => {
                                                    friendRequestActionId = null;
                                                    if (result.type === "success" && result.data?.success === true) {
                                                        successMessage = "Request canceled";
                                                        setTimeout(() => {
                                                            successMessage = "";
                                                        }, 3000);
                                                    } else {
                                                        friendActionError = result.type === "failure" && typeof result.data?.error === "string"
                                                            ? result.data.error
                                                            : "Friend request could not be canceled. Please try again.";
                                                    }
                                                    await update();
                                                };
                                            }}
                                        >
                                            <input type="hidden" name="request_id" value={request.id} />
                                            <button
                                                type="submit"
                                                disabled={friendRequestActionId !== null}
                                                class="px-3 py-1.5 text-xs font-medium text-[#7B7266] bg-resin-earth/5 hover:bg-resin-earth/10 rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                {friendRequestActionId === request.id ? "Canceling…" : "Cancel"}
                                            </button>
                                        </form>
                                    </div>
                                {/each}
                            </div>
                        </section>
                    {/if}
                </div>
            {:else if activeCategory === "integrations"}
                <!-- Integrations Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-[rgba(37,35,31,0.08)] space-y-1"
                >
                    <h2
                        class="text-2xl font-serif font-normal text-resin-charcoal"
                    >
                        Integrations
                    </h2>
                    <p class="text-sm text-[#7B7266]">
                        Connect external services to Resin
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    <!-- Google Calendar -->
                    <section
                        class="bg-[#FDFBF7] rounded-xl p-6 border border-[rgba(37,35,31,0.08)]"
                    >
                        <div class="flex items-start gap-4">
                            <div
                                class="w-12 h-12 rounded-xl bg-white border border-[rgba(37,35,31,0.08)] flex items-center justify-center flex-shrink-0"
                            >
                                <svg class="w-6 h-6" viewBox="0 0 24 24">
                                    <path
                                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                        fill="#4285F4"
                                    />
                                    <path
                                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                        fill="#34A853"
                                    />
                                    <path
                                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                                        fill="#FBBC05"
                                    />
                                    <path
                                        d="M12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                        fill="#EA4335"
                                    />
                                </svg>
                            </div>
                            <div class="flex-1">
                                <h3
                                    class="font-medium text-resin-charcoal mb-1"
                                >
                                    Google Calendar
                                </h3>
                                <p class="text-sm text-[#7B7266] mb-4">
                                    Find open focus windows in your calendar
                                </p>
                                {#if calendarConnectionError}
                                    <p class="text-sm text-[#B4473C] mb-4" role="alert">
                                        {calendarConnectionError}
                                    </p>
                                {/if}
                                <form
                                    method="POST"
                                    action="?/signInWithGoogle"
                                    use:enhance
                                >
                                    <button
                                        type="submit"
                                        class="px-4 py-2 bg-resin-charcoal text-white rounded-lg text-sm font-medium hover:bg-resin-forest transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    >
                                        Reconnect
                                    </button>
                                </form>
                            </div>
                        </div>
                    </section>

                    <!-- Resin Web Shield Extension -->
                    <section
                        class="bg-resin-charcoal text-white rounded-xl p-6 relative overflow-hidden"
                    >
                        <div class="relative z-10">
                            <div class="flex items-start gap-4 mb-6">
                                <div
                                    class="w-12 h-12 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center flex-shrink-0"
                                >
                                    <img
                                        src="/resinext-logo.png"
                                        alt="Resin Web Shield"
                                        class="w-7 h-7 object-contain"
                                    />
                                </div>
                                <div class="flex-1">
                                    <h3 class="font-medium text-lg mb-1">
                                        Resin Web Shield extension
                                    </h3>
                                    <p class="text-sm text-white/60">
                                        Block distracting sites in your browser and
                                        sync sessions
                                    </p>
                                </div>
                            </div>

                            {#if allowDeveloperInstall}
                            <div class="space-y-4 mb-8">
                                <div class="flex items-center gap-3">
                                    <div
                                        class="w-5 h-5 rounded-md bg-white/10 text-white/80 text-xs font-medium tabular-nums flex items-center justify-center"
                                    >
                                        1
                                    </div>
                                    <p class="text-xs text-white/80">
                                        <span class="font-medium"
                                            >Clone repo:</span
                                        > zachmb/resinext
                                    </p>
                                </div>
                                <div class="flex items-center gap-3">
                                    <div
                                        class="w-5 h-5 rounded-md bg-white/10 text-white/80 text-xs font-medium tabular-nums flex items-center justify-center"
                                    >
                                        2
                                    </div>
                                    <p class="text-xs text-white/80">
                                        <span class="font-medium">Build:</span> npm
                                        install && npm run build
                                    </p>
                                </div>
                                <div class="flex items-center gap-3">
                                    <div
                                        class="w-5 h-5 rounded-md bg-white/10 text-white/80 text-xs font-medium tabular-nums flex items-center justify-center"
                                    >
                                        3
                                    </div>
                                    <p class="text-xs text-white/80">
                                        <span class="font-medium">Load:</span> Use
                                        "Load Unpacked" on the /dist folder
                                    </p>
                                </div>
                            </div>

                            <div class="bg-white/5 rounded-xl p-4 mb-6">
                                <p
                                    class="text-xs font-medium text-white/70 mb-2"
                                >
                                    OAuth redirect URI
                                </p>
                                <div class="flex items-center gap-2">
                                    <code
                                        class="flex-1 text-xs font-mono text-white/60 truncate"
	                                        >https://vqzaadhoccgtywewtkrm.supabase.co/auth/v1/callback</code
                                    >
                                    <button
                                        onclick={() =>
                                            navigator.clipboard.writeText(
	                                                "https://vqzaadhoccgtywewtkrm.supabase.co/auth/v1/callback",
                                            )}
                                        class="text-xs font-medium text-white/60 hover:text-white transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                    >
                                        Copy
                                    </button>
                                </div>
                                <p class="text-xs text-white/60 mt-2">
                                    Add this to your Supabase "Allowed Redirect
                                    URLs" for Google sign-in
                                </p>
                            </div>

                            <button
                                onclick={() =>
                                    window.open(
                                        "https://github.com/zachmb/resinext",
                                        "_blank",
                                        "noopener,noreferrer",
                                    )}
                                class="w-full h-10 bg-white text-resin-charcoal rounded-lg font-medium text-sm hover:bg-[#EFE9DF] transition-[color,background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
                            >
                                View repository
                            </button>
                            {:else}
                            <div class="rounded-xl border border-white/10 bg-white/5 p-4 mb-6">
                                <p class="text-xs font-medium text-white/70 mb-2">
                                    In review
                                </p>
                                <p class="text-sm text-white/70 leading-relaxed">
                                    Resin Web Shield is being reviewed for the Chrome Web Store. Installation will be available here once it is published.
                                </p>
                            </div>
                            <a
                                href="/extension"
                                class="flex items-center justify-center w-full h-10 bg-white text-resin-charcoal rounded-lg font-medium text-sm text-center hover:bg-[#EFE9DF] transition-[color,background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
                            >
                                Learn more
                            </a>
                            {/if}
                        </div>
                    </section>

                    <!-- Command Automations -->
                    <section
                        class="bg-[#FDFBF7] rounded-xl p-6 border border-[rgba(37,35,31,0.08)]"
                    >
                        <div class="mb-6">
                            <h3
                                class="font-medium text-resin-charcoal mb-2"
                            >
                                Command automations
                            </h3>
                            <p class="text-sm text-[#7B7266] mb-4">
                                Connect external services to your notes. Use <code class="bg-resin-earth/5 px-1.5 py-0.5 rounded text-xs font-mono">claw: [service]</code> syntax in your notes to trigger integrations like email, Slack, Discord, and more.
                                New integrations stay paused until you explicitly enable them.
                            </p>
                        </div>

                        {#if commandConfigsLoadFailed}
                            <p class="rounded-lg border border-resin-amber/30 bg-resin-amber/10 p-3 text-sm text-[#9A5F2B]" role="alert">
                                Saved integrations could not be loaded. Reload before changing credentials or assuming an integration is inactive.
                            </p>
                        {:else}
                        <div class="space-y-3">
                            {#each commandTypes as cmdType}
                                {@const existingConfig = getCommandConfig(cmdType.type)}
                                <div
                                    class="flex items-center justify-between p-3 bg-white rounded-lg border border-[rgba(37,35,31,0.08)] hover:border-[rgba(37,35,31,0.16)] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                >
                                    <div class="flex items-center gap-3 flex-1 min-w-0">
                                        <cmdType.icon size={16} strokeWidth={1.5} class="w-4 flex-shrink-0 text-[#7B7266]" />
                                        <div class="flex-1 min-w-0">
                                            <div class="font-medium text-sm text-resin-charcoal">
                                                {cmdType.label}
                                            </div>
                                            <div class="text-xs text-[#7B7266]">
                                                {existingConfig
                                                    ? existingConfig.enabled ? 'Active' : 'Paused'
                                                    : 'Not configured'}
                                            </div>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-2">
                                        {#if existingConfig}
                                            <form
                                                method="POST"
                                                action="?/toggleCommandConfig"
                                                use:enhance={({ cancel }) => {
                                                    if (!existingConfig.enabled && !window.confirm(`Enable the ${cmdType.label} integration? Notes using its claw command may trigger external actions.`)) {
                                                        cancel();
                                                        return;
                                                    }
                                                    commandConfigError = "";
                                                    commandConfigAction = "toggle";
                                                    return async ({ result, update }) => {
                                                        commandConfigAction = null;
                                                        if (result.type === "success" && result.data?.success === true) {
                                                            await update();
                                                        } else {
                                                            startEditingCommand(cmdType.type);
                                                            commandConfigError = result.type === "failure" && typeof result.data?.error === "string"
                                                                ? result.data.error
                                                                : "Integration status could not be changed.";
                                                        }
                                                    };
                                                }}
                                            >
                                                <input type="hidden" name="configId" value={existingConfig.id} />
                                                <input type="hidden" name="enabled" value={existingConfig.enabled ? 'false' : 'true'} />
                                                <button
                                                    type="submit"
                                                    disabled={commandConfigAction !== null}
                                                    class="px-3 py-1.5 text-xs font-medium text-resin-earth bg-resin-earth/10 hover:bg-resin-earth/20 rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    {commandConfigAction === "toggle" ? "Updating…" : existingConfig.enabled ? 'Pause' : 'Enable'}
                                                </button>
                                            </form>
                                        {/if}
                                        <button
                                            type="button"
                                            onclick={() => startEditingCommand(cmdType.type)}
                                            class="px-3 py-1.5 text-xs font-medium text-resin-forest bg-resin-forest/10 hover:bg-resin-forest/20 rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                        >
                                            {existingConfig ? 'Edit' : 'Set up'}
                                        </button>
                                    </div>
                                </div>

                                {#if editingCommandType === cmdType.type}
                                    <div
                                        class="p-4 bg-[#EFE9DF]/60 rounded-lg border border-[rgba(37,35,31,0.08)] mt-2 space-y-3"
                                    >
                                        <h4 class="font-medium text-sm text-resin-charcoal">
                                            Configure {cmdType.label}
                                        </h4>

                                        {#if existingConfig && !existingConfig.enabled}
                                            <p class="text-xs text-[#7B7266]">
                                                This integration is paused. Saving credentials will not enable it.
                                            </p>
                                        {/if}

                                        {#if commandConfigError}
                                            <p class="rounded-lg border border-[#B4473C]/20 bg-[#B4473C]/5 p-3 text-sm text-[#B4473C]" role="alert">
                                                {commandConfigError}
                                            </p>
                                        {/if}

                                        {#each cmdType.fields as field}
                                            <div>
	                                                <label
                                                        for={`command-${cmdType.type}-${field}`}
	                                                    class="block text-xs font-medium text-resin-earth mb-1"
	                                                >
                                                    {fieldLabels[field] || field}
                                                </label>
	                                                <input
                                                        id={`command-${cmdType.type}-${field}`}
	                                                    type={isSecretField(field) ? 'password' : 'text'}
                                                    bind:value={commandConfigForm[field]}
                                                    placeholder={isSecretField(field) && existingConfig?.configured_fields?.includes(field)
                                                        ? "Leave blank to keep existing"
                                                        : `Enter ${fieldLabels[field] || field}`}
                                                    class="w-full px-3 py-2 text-sm bg-white border border-[rgba(37,35,31,0.08)] rounded-lg text-resin-charcoal placeholder-[#7B7266] focus:outline-none focus:border-resin-amber focus:ring-1 focus:ring-resin-amber/30"
                                                />
                                                {#if isSecretField(field) && existingConfig?.configured_fields?.includes(field)}
                                                    <p class="mt-1 text-xs text-[#7B7266]">
                                                        Saved securely. The existing value is hidden and will be kept unless you enter a replacement.
                                                    </p>
                                                {/if}
                                            </div>
                                        {/each}

                                        <div class="flex gap-2 pt-2">
                                            <form
                                                method="POST"
                                                action="?/saveCommandConfig"
                                                use:enhance={() => {
                                                    commandConfigError = "";
                                                    commandConfigAction = "save";
                                                    return async ({ result, update }) => {
                                                        commandConfigAction = null;
                                                        if (result.type === "success" && result.data?.success === true) {
                                                            cancelEditing();
                                                            await update();
                                                        } else {
                                                            commandConfigError = result.type === "failure" && typeof result.data?.error === "string"
                                                                ? result.data.error
                                                                : "Configuration could not be saved. Your existing integration was not changed.";
                                                        }
                                                    };
                                                }}
                                            >
                                                <input type="hidden" name="commandType" value={cmdType.type} />
                                                <input type="hidden" name="config" value={JSON.stringify(commandConfigForm)} />
                                                <button
                                                    type="submit"
                                                    disabled={commandConfigAction !== null}
                                                    class="flex-1 px-3 py-2 text-xs font-medium text-white bg-resin-forest hover:bg-resin-forest/90 rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    {commandConfigAction === "save" ? "Saving…" : "Save"}
                                                </button>
                                            </form>
                                            <button
                                                type="button"
                                                onclick={cancelEditing}
                                                disabled={commandConfigAction !== null}
                                                class="flex-1 px-3 py-2 text-xs font-medium text-resin-forest bg-resin-forest/10 hover:bg-resin-forest/20 rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                Cancel
                                            </button>
                                            {#if getCommandConfig(cmdType.type)}
                                                <form
                                                method="POST"
                                                action="?/deleteCommandConfig"
                                                use:enhance={({ cancel }) => {
                                                    if (!window.confirm(`Delete the ${cmdType.label} integration and its saved credentials?`)) {
                                                        cancel();
                                                        return;
                                                    }
                                                    commandConfigError = "";
                                                    commandConfigAction = "delete";
                                                    return async ({ result, update }) => {
                                                        commandConfigAction = null;
                                                        if (result.type === "success" && result.data?.success === true) {
                                                            cancelEditing();
                                                            await update();
                                                        } else {
                                                            commandConfigError = result.type === "failure" && typeof result.data?.error === "string"
                                                                ? result.data.error
                                                                : "Configuration could not be deleted. The integration may still be active.";
                                                        }
                                                    };
                                                    }}
                                                >
                                                    <input type="hidden" name="configId" value={getCommandConfig(cmdType.type)?.id || ''} />
                                                    <button
                                                        type="submit"
                                                        disabled={commandConfigAction !== null}
                                                        class="px-3 py-2 text-xs font-medium text-[#B4473C] bg-[#B4473C]/5 hover:bg-[#B4473C]/10 rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:cursor-not-allowed disabled:opacity-50"
                                                    >
                                                        {commandConfigAction === "delete" ? "Deleting…" : "Delete"}
                                                    </button>
                                                </form>
                                            {/if}
                                        </div>
                                    </div>
                                {/if}
                            {/each}
                        </div>
                        {/if}
                    </section>
                </div>
            {:else if activeCategory === "api"}
                <!-- API Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-[rgba(37,35,31,0.08)] space-y-1"
                >
                    <h2
                        class="text-2xl font-serif font-normal text-resin-charcoal"
                    >
                        Developer API
                    </h2>
                    <p class="text-sm text-[#7B7266]">
                        Access your data programmatically
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    <!-- API Badge -->
                    <section>
                        <div class="flex items-center gap-2 mb-4">
                            <h3
                                class="text-xs font-medium text-resin-forest"
                            >
                                Pro feature
                            </h3>
                            <span
                                class="px-2 py-0.5 bg-resin-forest/10 text-resin-forest text-xs font-medium rounded-md"
                            >
                                Available
                            </span>
                        </div>
                        <p class="text-sm text-[#7B7266] mb-6">
                            Generate a Personal Access Token to authorize
                            external applications to read your schedule via API.
                        </p>
                    </section>

                    <!-- Docs Toggle -->
                    <section>
                        <button
                            onclick={() => (showDocs = !showDocs)}
                            class="text-sm font-medium text-resin-forest hover:text-resin-charcoal transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] underline underline-offset-4"
                        >
                            {showDocs ? "Hide API docs" : "View API docs"}
                        </button>

                        {#if showDocs}
                            <div
                                transition:fade={{ duration: 200 }}
                                class="bg-[#FDFBF7] rounded-xl p-6 border border-[rgba(37,35,31,0.08)] mt-4"
                            >
                                <h4
                                    class="font-medium text-resin-charcoal mb-4 flex items-center gap-2"
                                >
                                    <CodeXml size={16} strokeWidth={1.5} class="text-[#7B7266]" />
                                    API documentation
                                </h4>
                                <div class="space-y-4 text-sm">
                                    <div>
                                        <div
                                            class="flex items-center gap-2 mb-2"
                                        >
                                            <span
                                                class="px-2 py-0.5 bg-resin-charcoal text-white font-medium rounded text-xs"
                                                >GET</span
                                            >
                                            <code
                                                class="font-mono text-resin-forest font-medium"
                                                >/api/schedule</code
                                            >
                                        </div>
                                        <p class="text-[#7B7266]">
                                            Retrieve your active Amber Session
                                            blocks as JSON.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        {/if}
                    </section>

                    <!-- Token Display -->
                    <section>
                        <h3
                            class="text-xs font-medium text-[#7B7266] mb-3"
                        >
                            Personal access token
                        </h3>
                        <div
                            class="bg-[#EFE9DF]/60 border border-[rgba(37,35,31,0.08)] rounded-xl p-4 font-mono text-sm text-[#5E554A] mb-4 break-all max-h-24 overflow-y-auto"
                        >
                            {#if generatedToken}
                                {generatedToken}
                            {:else}
                                <span class="text-[#7B7266]"
                                    >Generate a new token to reveal it once. Existing tokens are hidden for safety.</span
                                >
                            {/if}
                        </div>
                        <div class="flex flex-wrap gap-3">
                            <form
                                method="POST"
                                action="?/generateToken"
                                use:enhance={({ cancel }) => {
                                    if (!window.confirm('Generate a new token? Any existing API token will stop working immediately.')) {
                                        cancel();
                                        return;
                                    }
                                    loading = true;
                                    tokenError = "";
                                    return async ({ result, update }) => {
                                        loading = false;
                                        const token = result.type === "success" && typeof result.data === "object" && result.data && "token" in result.data
                                            ? String(result.data.token)
                                            : "";
                                        if (token) {
                                            generatedToken = token;
                                            successMessage = "Token generated. Copy it now — it will be hidden after you leave this page.";
                                            setTimeout(() => {
                                                successMessage = "";
                                            }, 6000);
                                        } else {
                                            tokenError = result.type === "failure" && typeof result.data?.error === "string"
                                                ? result.data.error
                                                : "Token generation failed. Your existing token was not changed.";
                                        }
                                        await update();
                                    };
                                }}
                            >
                                <button
                                    type="submit"
                                    disabled={loading}
                                    class="h-10 px-5 bg-resin-amber text-resin-charcoal rounded-lg font-medium text-sm hover:bg-resin-amber/90 transition-[color,background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:opacity-50 flex items-center gap-2"
                                >
                                    {#if loading}
                                        <svg
                                            class="animate-spin h-4 w-4"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                        >
                                            <circle
                                                class="opacity-25"
                                                cx="12"
                                                cy="12"
                                                r="10"
                                                stroke="currentColor"
                                                stroke-width="4"
                                            ></circle>
                                            <path
                                                class="opacity-75"
                                                fill="currentColor"
                                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                            ></path>
                                        </svg>
                                    {/if}
                                    {loading
                                        ? "Generating…"
                                        : "Generate New Token"}
                                </button>
                            </form>
                            <form
                                method="POST"
                                action="?/revokeToken"
                                use:enhance={({ cancel }) => {
                                    if (!window.confirm('Revoke this token? Connected API clients will lose access immediately.')) {
                                        cancel();
                                        return;
                                    }
                                    loading = true;
                                    tokenError = "";
                                    return async ({ result, update }) => {
                                        loading = false;
                                        if (result.type === "success" && result.data?.success === true) {
                                            generatedToken = "";
                                            successMessage = "Token revoked. API clients cannot use the old token anymore.";
                                            setTimeout(() => {
                                                successMessage = "";
                                            }, 6000);
                                        } else {
                                            tokenError = result.type === "failure" && typeof result.data?.error === "string"
                                                ? result.data.error
                                                : "Token revocation failed. The existing token may still work.";
                                        }
                                        await update();
                                    };
                                }}
                            >
                                <button
                                    type="submit"
                                    disabled={loading}
                                    class="h-10 px-5 bg-[#FDFBF7] text-[#5E554A] border border-[rgba(37,35,31,0.12)] rounded-lg font-medium text-sm hover:bg-[#EFE9DF] transition-[color,background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:opacity-50"
                                >
                                    Revoke token
                                </button>
                            </form>
                        </div>
                        {#if tokenError}
                            <p class="mt-3 rounded-lg border border-[#B4473C]/20 bg-[#B4473C]/5 p-3 text-sm text-[#B4473C]" role="alert">
                                {tokenError}
                            </p>
                        {/if}
                    </section>
                </div>
            {:else if activeCategory === "privacy"}
                <!-- Privacy Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-[rgba(37,35,31,0.08)] space-y-1"
                >
                    <h2
                        class="text-2xl font-serif font-normal text-resin-charcoal"
                    >
                        Privacy and security
                    </h2>
                    <p class="text-sm text-[#7B7266]">
                        How we protect your data
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    <!-- Encryption Info -->
                    <section>
                        <h3
                            class="text-xs font-medium text-[#7B7266] mb-3"
                        >
                            Data protection
                        </h3>
                        <div
                            class="bg-[#FDFBF7] rounded-xl p-6 border border-[rgba(37,35,31,0.08)] space-y-4"
                        >
                            <div>
                                <h4
                                    class="font-medium text-resin-charcoal mb-2"
                                >
                                    Encrypted &amp; isolated
                                </h4>
                                <p class="text-sm text-[#7B7266]">
                                    Your notes and session data are isolated with
                                    row-level security and encrypted in transit
                                    and at rest. We never sell your data or share
                                    your private content.
                                </p>
                            </div>
                            <div class="border-t border-[rgba(37,35,31,0.08)] pt-4">
                                <h4
                                    class="font-medium text-resin-charcoal mb-2"
                                >
                                    No selling data
                                </h4>
                                <p class="text-sm text-[#7B7266]">
                                    We never sell or share your personal
                                    information with third parties.
                                </p>
                            </div>
                        </div>
                    </section>

                    <!-- Links -->
                    <section>
                        <h3
                            class="text-xs font-medium text-[#7B7266] mb-3"
                        >
                            Documentation
                        </h3>
                        <div class="space-y-2">
                            <a
                                href="/privacy"
                                class="block p-4 bg-[#FDFBF7] rounded-xl border border-[rgba(37,35,31,0.08)] hover:border-[rgba(37,35,31,0.16)] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                            >
                                <div
                                    class="font-medium text-resin-charcoal mb-1"
                                >
                                    Privacy policy
                                </div>
                                <p class="text-xs text-[#7B7266]">
                                    Learn how we use and protect your data
                                </p>
                            </a>
                            <a
                                href="/terms"
                                class="block p-4 bg-[#FDFBF7] rounded-xl border border-[rgba(37,35,31,0.08)] hover:border-[rgba(37,35,31,0.16)] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                            >
                                <div
                                    class="font-medium text-resin-charcoal mb-1"
                                >
                                    Terms of service
                                </div>
                                <p class="text-xs text-[#7B7266]">
                                    Our terms and conditions
                                </p>
                            </a>
                        </div>
                    </section>

                    <section>
                        <h3
                            class="text-xs font-medium text-[#B4473C] mb-3"
                        >
                            Account deletion
                        </h3>
                        <div
                            class="bg-[#B4473C]/5 rounded-xl p-6 border border-[#B4473C]/20 space-y-4"
                        >
                            <div>
                                <h4 class="font-medium text-resin-charcoal mb-2">
                                    Delete your Resin account
                                </h4>
                                <p class="text-sm text-[#5E554A]">
                                    This permanently removes your account,
                                    profile, devices, focus history, friend
                                    links, integrations, and saved Resin data.
                                    There is no shame exit: if Resin is not
                                    helping, you can leave cleanly.
                                </p>
                                <p class="mt-3 text-xs text-[#5E554A]">
                                    Apple subscriptions are managed separately:
                                    if you have Resin Pro, cancel it in iPhone
                                    Settings, then your name, then Subscriptions.
                                    Need help? Email support@noteresin.com
                                </p>
                                <p class="mt-3 text-xs font-medium text-resin-charcoal">
                                    Groups and boards you created—including their shared notes and session history—will be deleted for every member.
                                </p>
                            </div>
                            <form
                                method="POST"
                                action="?/deleteAccount"
                                use:enhance={() => {
                                    loading = true;
                                    accountDeletionError = "";
                                    return async ({ result, update }) => {
                                        loading = false;
                                        if (result.type === "redirect") {
                                            await update();
                                            return;
                                        }
                                        accountDeletionError = result.type === "failure" && typeof result.data?.error === "string"
                                            ? result.data.error
                                            : "Your account could not be deleted. Please try again or contact support@noteresin.com.";
                                    };
                                }}
                                class="space-y-3"
                            >
                                <label class="block">
                                    <span
                                        class="text-xs font-medium text-[#5E554A]"
                                    >
                                        Type DELETE to confirm
                                    </span>
                                    <input
                                        name="delete_confirmation"
                                        bind:value={deleteConfirmation}
                                        autocomplete="off"
                                        placeholder="DELETE"
                                        class="mt-1 w-full rounded-lg border border-[#B4473C]/20 bg-[#FDFBF7] px-3 py-2 text-sm text-resin-charcoal focus:outline-none focus:ring-2 focus:ring-[#B4473C]/30"
                                    />
                                </label>
                                <label class="flex items-start gap-2 text-xs text-[#5E554A]">
                                    <input
                                        type="checkbox"
                                        name="delete_collaboration_confirmation"
                                        bind:checked={deleteCollaborationConfirmed}
                                        class="mt-0.5 rounded border-[#B4473C]/20 text-[#B4473C] focus:ring-[#B4473C]/30"
                                    />
                                    <span>I understand that shared groups and boards I created will also be permanently deleted.</span>
                                </label>
                                {#if accountDeletionError}
                                    <p class="rounded-lg border border-[#B4473C]/20 bg-[#FDFBF7] p-3 text-sm text-[#B4473C]" role="alert">
                                        {accountDeletionError}
                                    </p>
                                {/if}
                                <button
                                    type="submit"
                                    disabled={deleteConfirmation !== "DELETE" || !deleteCollaborationConfirmed || loading}
                                    class="px-4 py-2 rounded-lg bg-[#B4473C] text-white text-sm font-medium hover:bg-[#9C3B31] disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                >
                                    {loading ? "Deleting…" : "Permanently delete account"}
                                </button>
                            </form>
                        </div>
                    </section>
                </div>
            {:else if activeCategory === "taste"}
                <!-- Taste Profile Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-[rgba(37,35,31,0.08)] space-y-1"
                >
                    <h2
                        class="text-2xl font-serif font-normal text-resin-charcoal"
                    >
                        Taste profile
                    </h2>
                    <p class="text-sm text-[#7B7266]">
                        How your sessions felt, from your reflections
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    <!-- Stats -->
                    {#if totalRatings > 0 || topFeelings.length > 0}
                        <section class="grid grid-cols-2 gap-4 mb-4">
                            <div
                                class="bg-[#FDFBF7] rounded-xl p-4 border border-[rgba(37,35,31,0.08)]"
                            >
                                <p
                                    class="text-xs text-[#7B7266] mb-2"
                                >
                                    Feedback logs
                                </p>
                                <p
                                    class="text-2xl font-medium tabular-nums text-resin-charcoal"
                                >
                                    {totalRatings}
                                </p>
                            </div>
                            {#if totalRatings > 0}
                                <div
                                    class="bg-[#FDFBF7] rounded-xl p-4 border border-[rgba(37,35,31,0.08)]"
                                >
                                    <p
                                        class="text-xs text-[#7B7266] mb-2"
                                    >
                                        Average rating
                                    </p>
                                    <p
                                        class="text-2xl font-medium tabular-nums text-resin-charcoal"
                                    >
                                        {avgRating > 0 ? `${avgRating}/5` : "-"}
                                    </p>
                                </div>
                            {/if}
                        </section>
                    {/if}

                    <!-- Top Feelings -->
                    {#if topFeelings.length > 0}
                        <section
                            class="bg-[#FDFBF7] rounded-xl p-6 border border-[rgba(37,35,31,0.08)]"
                        >
                            <h3
                                class="font-medium text-resin-charcoal mb-4 flex items-center gap-2"
                            >
                                Top feelings
                            </h3>
                            <div class="space-y-3">
                                {#each topFeelings as [feeling, count]}
                                    {@const FeelingIcon = feelingIcons[feeling]}
                                    <div class="flex items-center gap-3">
                                        <div
                                            class="w-8 h-8 rounded-lg bg-[#EFE9DF] flex items-center justify-center text-[#7B7266]"
                                        >
                                            {#if FeelingIcon}
                                                <FeelingIcon size={16} strokeWidth={1.5} />
                                            {/if}
                                        </div>
                                        <div class="flex-1">
                                            <div
                                                class="flex justify-between items-center mb-1"
                                            >
                                                <span
                                                    class="font-medium text-sm text-resin-charcoal"
                                                    >{feeling}</span
                                                >
                                                <span
                                                    class="text-xs tabular-nums text-[#7B7266]"
                                                    >{count}</span
                                                >
                                            </div>
                                            <div
                                                class="w-full bg-[rgba(37,35,31,0.08)] rounded-full h-1 overflow-hidden"
                                            >
                                                <div
                                                    class="bg-resin-amber h-1"
                                                    style="width: {(count /
                                                        topFeelings[0][1]) *
                                                        100}%"
                                                ></div>
                                            </div>
                                        </div>
                                    </div>
                                {/each}
                            </div>
                        </section>
                    {:else}
                        <div
                            class="bg-[#FDFBF7] rounded-xl p-6 border border-dashed border-[rgba(37,35,31,0.08)] text-center"
                        >
                            <p class="text-sm text-resin-charcoal font-medium">
                                No feelings logged yet
                            </p>
                            <p class="text-xs text-[#7B7266] mt-1">
                                Reflect on a finished plan to log how it felt
                            </p>
                        </div>
                    {/if}

                    <!-- Enjoyed Things -->
                    {#if tasteData?.enjoyedThings && tasteData.enjoyedThings.length > 0}
                        <section
                            class="bg-[#FDFBF7] rounded-xl p-6 border border-[rgba(37,35,31,0.08)]"
                        >
                            <h3 class="font-medium text-resin-charcoal mb-4">
                                What you enjoyed
                            </h3>
                            <div class="space-y-3 max-h-64 overflow-y-auto">
                                {#each tasteData.enjoyedThings as item}
                                    <div
                                        class="bg-[#FDFBF7] rounded-lg p-3 border border-[rgba(37,35,31,0.08)]"
                                    >
                                        <p
                                            class="text-sm text-resin-charcoal mb-2"
                                        >
                                            "{item.text}"
                                        </p>
                                        <span
                                            class="text-xs text-[#7B7266]"
                                            >{item.date}</span
                                        >
                                    </div>
                                {/each}
                            </div>
                        </section>
                    {/if}
                </div>
            {:else if activeCategory === "devices"}
                <!-- Devices Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-[rgba(37,35,31,0.08)] space-y-1"
                >
                    <h2
                        class="text-2xl font-serif font-normal text-resin-charcoal"
                    >
                        Connected devices
                    </h2>
                    <p class="text-sm text-[#7B7266]">
                        Manage your registered devices for focus syncing
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    {#if deviceActionError}
                        <p
                            class="rounded-lg border border-[#B4473C]/20 bg-[#B4473C]/5 p-3 text-sm text-[#B4473C]"
                            role="alert"
                        >
                            {deviceActionError}
                        </p>
                    {/if}
                    {#if deviceTokensLoadFailed}
                        <p
                            class="rounded-lg border border-resin-amber/30 bg-resin-amber/10 p-3 text-sm text-[#9A5F2B]"
                            role="alert"
                        >
                            Connected devices could not be loaded. Reload before assuming no other devices have access to focus sync.
                        </p>
                    {/if}
                    {#if deviceTokens && deviceTokens.length > 0}
                        <div class="space-y-3">
                            {#each deviceTokens as device (device.id)}
                                {@const PlatformIcon = getPlatformIcon(device.platform).icon}
                                <div
                                    class="bg-[#FDFBF7] rounded-xl p-4 border border-[rgba(37,35,31,0.08)] flex items-center justify-between"
                                >
                                    <div class="flex items-center gap-4 flex-1">
                                        <div class="w-8 h-8 rounded-lg bg-[#EFE9DF] flex items-center justify-center text-[#7B7266] flex-shrink-0">
                                            <PlatformIcon size={16} strokeWidth={1.5} />
                                        </div>
                                        <div class="flex-1 min-w-0">
                                            <h3
                                                class="font-medium text-resin-charcoal"
                                            >
                                                {device.device_name ||
                                                    getPlatformIcon(device.platform)
                                                        .label}
                                            </h3>
                                            <p
                                                class="text-xs text-[#7B7266]"
                                            >
                                                Last seen{" "}
                                                {formatRelativeTime(
                                                    device.last_used_at
                                                )}
                                            </p>
                                            <p
                                                class="text-xs font-medium {device.is_active && isDeviceRecent(device.last_used_at) ? 'text-resin-forest' : device.is_active ? 'text-[#9A5F2B]' : 'text-[#7B7266]'}"
                                            >
                                                {device.is_active && isDeviceRecent(device.last_used_at)
                                                    ? "Active recently"
                                                    : device.is_active
                                                        ? "Not seen recently"
                                                        : "Disabled"}
                                            </p>
                                        </div>
                                    </div>
                                    <form
                                        method="POST"
                                        action="?/removeDevice"
                                        use:enhance={({ cancel }) => {
                                            const deviceName = device.device_name || getPlatformIcon(device.platform).label;
                                            if (!window.confirm(`Remove ${deviceName}? Resin will stop syncing focus sessions to this device.`)) {
                                                cancel();
                                                return;
                                            }
                                            removingDeviceId = device.id;
                                            deviceActionError = "";
                                            return async ({ result, update }) => {
                                                removingDeviceId = null;
                                                if (result.type === "success" && result.data?.success === true) {
                                                    successMessage = `${deviceName} removed`;
                                                    setTimeout(() => successMessage = "", 3000);
                                                } else {
                                                    deviceActionError = result.type === "failure" && typeof result.data?.error === "string"
                                                        ? result.data.error
                                                        : "Device removal failed. It may still receive focus sync updates.";
                                                }
                                                await update();
                                            };
                                        }}
                                        class="flex-shrink-0 ml-4"
                                    >
                                        <input
                                            type="hidden"
                                            name="device_id"
                                            value={device.id}
                                        />
                                        <button
                                            type="submit"
                                            disabled={removingDeviceId !== null}
                                            class="px-3 py-2 text-sm font-medium text-[#B4473C] bg-[#B4473C]/5 border border-[#B4473C]/20 rounded-lg hover:bg-[#B4473C]/10 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            {removingDeviceId === device.id ? "Removing…" : "Remove"}
                                        </button>
                                    </form>
                                </div>
                            {/each}
                        </div>
                    {:else if !deviceTokensLoadFailed}
                        <div
                            class="bg-[#FDFBF7] rounded-xl p-8 border border-dashed border-[rgba(37,35,31,0.08)] text-center"
                        >
                            <p class="text-base text-resin-charcoal font-medium">
                                No devices connected
                            </p>
                            <p class="text-sm text-[#7B7266] mt-2">
                                Download the iOS app or browser extension to
                                sync focus sessions across devices.
                            </p>
                        </div>
                    {/if}
                </div>
            {:else if activeCategory === "hardened"}
                <!-- Hardened Mode Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-[rgba(37,35,31,0.08)] space-y-1"
                >
                    <h2
                        class="text-2xl font-serif font-normal text-resin-charcoal"
                    >
                        No-exit focus sessions
                    </h2>
                    <p class="text-sm text-[#7B7266]">
                        Lock Resin during focus to prevent uninstalling and switching apps
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    <div class="bg-[#FDFBF7] rounded-xl p-6 border border-[rgba(37,35,31,0.08)] space-y-4">
                        <div>
                            <h3 class="font-medium text-resin-charcoal mb-2">What hardened mode does</h3>
                            <p class="text-sm text-[#7B7266] leading-relaxed">
                                When you enable hardened mode and start a focus session, Resin becomes un-deletable. The delete button disappears from your home screen. This forces you to complete the session or wait for it to expire before you can remove the app.
                            </p>
                        </div>
                        <div class="pt-2 border-t border-[rgba(37,35,31,0.08)]">
                            <p class="text-xs text-[#7B7266] flex items-start gap-2"><Info size={16} strokeWidth={1.5} class="shrink-0" />This uses Apple's Family Controls framework, the same technology as parental controls.</p>
                        </div>
                    </div>

                    {#if profileSettingsLoadFailed}
                        <p class="rounded-lg border border-resin-amber/30 bg-resin-amber/10 p-3 text-sm text-[#9A5F2B]" role="alert">
                            Hardened mode status could not be loaded. Reload before enabling or unlocking it.
                        </p>
                    {:else}
                    <div class="space-y-3">
                        <div class="flex items-center justify-between">
                            <div>
                                <p class="font-medium text-resin-charcoal">
                                    {profile?.hardened_mode_enabled ? 'Enabled' : 'Disabled'}
                                </p>
                                <p class="text-sm text-[#7B7266]">
                                    {profile?.hardened_mode_enabled
                                        ? 'Your next focus session will activate hardened mode'
                                        : 'Off. Enable it below to use it in your next session'}
                                </p>
                            </div>
                            {#if profile?.hardened_mode_enabled}
                                <button
                                    type="button"
                                    onclick={() => {
                                        hardenedModeError = "";
                                        showEmergencyUnlock = true;
                                    }}
                                    class="px-4 py-2 text-sm font-medium text-[#B4473C] bg-[#B4473C]/5 border border-[#B4473C]/20 rounded-lg hover:bg-[#B4473C]/10 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                >
                                    Emergency unlock
                                </button>
                            {:else}
                                <button
                                    type="button"
                                    onclick={() => {
                                        hardenedModeError = "";
                                        showHardenedModal = true;
                                    }}
                                    class="px-4 py-2 text-sm font-medium text-white bg-resin-forest hover:bg-resin-forest/90 rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                >
                                    Enable hardened mode
                                </button>
                            {/if}
                        </div>
                    </div>
                    {/if}

                    <div class="bg-[#FDFBF7] rounded-xl p-4 border border-[rgba(37,35,31,0.08)] space-y-3">
                        <h4 class="font-medium text-resin-charcoal text-sm">How it works</h4>
                        <ol class="text-sm text-[#7B7266] space-y-2 list-decimal list-inside">
                            <li>Enable hardened mode on this page</li>
                            <li>Start a focus session on your iOS app</li>
                            <li>Resin becomes un-deletable during the session</li>
                            <li>When the session ends, you can delete it normally</li>
                        </ol>
                    </div>

                    <div class="bg-resin-amber/10 rounded-xl p-4 border border-resin-amber/30 space-y-2">
                        <p class="text-xs font-medium text-[#9A5F2B] flex items-center gap-2"><TriangleAlert size={16} strokeWidth={1.5} />Important</p>
                        <p class="text-xs text-[#9A5F2B]">
                            If Resin crashes while hardened mode is active, use emergency unlock here, then open the iOS app so it can refresh device-level protection. You are not trapped.
                        </p>
                    </div>
                </div>
            {/if}
        </div>
    </div>

    <!-- Hardened Mode Confirmation Modal -->
    {#if showHardenedModal}
        <div class="fixed inset-0 bg-[#25231F]/40 flex items-center justify-center z-50" transition:fade={{ duration: 180 }}>
            <div class="bg-[#FDFBF7] rounded-2xl border border-[rgba(37,35,31,0.08)] shadow-[0_8px_24px_rgba(0,0,0,0.06)] max-w-md w-full mx-4 overflow-hidden">
                <div class="px-6 pt-6">
                    <h2 class="text-2xl font-serif font-normal text-resin-charcoal">Enable hardened mode?</h2>
                </div>
                <div class="p-6 space-y-4">
                    <p class="text-resin-charcoal">
                        Once you enable this, your next focus session will make Resin <strong class="font-medium">un-deletable</strong>. You won't be able to remove the app until the session ends.
                    </p>
                    <div class="bg-resin-amber/10 p-4 rounded-lg space-y-2 text-sm">
                        <p class="font-medium text-[#9A5F2B]">This means:</p>
                        <ul class="list-disc list-inside text-[#9A5F2B] space-y-1">
                            <li>Delete button will be hidden</li>
                            <li>Can't uninstall during your focus session</li>
                            <li>Forces full commitment to the session</li>
                        </ul>
                    </div>
                    {#if hardenedModeError}
                        <p class="rounded-lg border border-[#B4473C]/20 bg-[#B4473C]/5 p-3 text-sm text-[#B4473C]" role="alert">
                            {hardenedModeError}
                        </p>
                    {/if}
                    {#if !hardenedConfirmed}
                        <p class="text-sm text-[#7B7266]">
                            Confirm twice to continue
                        </p>
                        <button
                            type="button"
                            onclick={() => hardenedConfirmed = true}
                            class="w-full h-10 px-4 bg-resin-amber hover:bg-resin-amber/90 text-resin-charcoal font-medium rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        >
                            I understand, continue
                        </button>
                    {:else}
                        <form
                            method="POST"
                            action="?/toggleHardenedMode"
                            use:enhance={({ formData }) => {
                                formData.append('enabled', 'true');
                                hardenedModeSaving = true;
                                hardenedModeError = '';
                                return async ({ result }) => {
                                    hardenedModeSaving = false;
                                    if (result.type === 'success' && result.data?.success === true) {
                                        showHardenedModal = false;
                                        hardenedConfirmed = false;
                                        successMessage = 'Hardened mode enabled';
                                        setTimeout(() => successMessage = '', 3000);
                                    } else {
                                        hardenedModeError = result.type === 'failure' && typeof result.data?.error === 'string'
                                            ? result.data.error
                                            : 'Hardened mode could not be enabled. Please try again.';
                                    }
                                };
                            }}
                            class="space-y-3"
                        >
                            <button
                                type="submit"
                                disabled={hardenedModeSaving}
                                class="w-full h-10 px-4 bg-resin-forest hover:bg-resin-forest/90 text-white font-medium rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                            >
                                {hardenedModeSaving ? 'Enabling…' : 'Enable hardened mode'}
                            </button>
                            <button
                                type="button"
                                onclick={() => {
                                    hardenedModeError = '';
                                    showHardenedModal = false;
                                    hardenedConfirmed = false;
                                }}
                                disabled={hardenedModeSaving}
                                class="w-full h-10 px-4 bg-resin-earth/10 hover:bg-resin-earth/20 text-resin-charcoal font-medium rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                            >
                                Cancel
                            </button>
                        </form>
                    {/if}
                </div>
            </div>
        </div>
    {/if}

    <!-- Emergency Unlock Modal -->
    {#if showEmergencyUnlock}
        <div class="fixed inset-0 bg-[#25231F]/40 flex items-center justify-center z-50" transition:fade={{ duration: 180 }}>
            <div class="bg-[#FDFBF7] rounded-2xl border border-[rgba(37,35,31,0.08)] shadow-[0_8px_24px_rgba(0,0,0,0.06)] max-w-md w-full mx-4 overflow-hidden">
                <div class="px-6 pt-6">
                    <h2 class="text-2xl font-serif font-normal text-resin-charcoal">Emergency unlock</h2>
                </div>
                <div class="p-6 space-y-4">
                    <p class="text-resin-charcoal">
                        This disables hardened mode in your account. If iOS still shows protection, open Resin once so the app can refresh the device state.
                    </p>
                    <p class="text-sm text-[#7B7266]">
                        Use this if Resin crashed, the plan changed, or you simply can’t do this right now.
                    </p>
                    {#if hardenedModeError}
                        <p class="rounded-lg border border-[#B4473C]/20 bg-[#B4473C]/5 p-3 text-sm text-[#B4473C]" role="alert">
                            {hardenedModeError}
                        </p>
                    {/if}
                    <form
                        method="POST"
                        action="?/emergencyUnlock"
                        use:enhance={() => {
                            hardenedModeSaving = true;
                            hardenedModeError = '';
                            return async ({ result }) => {
                                hardenedModeSaving = false;
                                if (result.type === 'success' && result.data?.success === true) {
                                    showEmergencyUnlock = false;
                                    successMessage = 'Hardened mode disabled. Open the iOS app if device protection still appears active.';
                                    setTimeout(() => successMessage = '', 3000);
                                    // Reload to update profile
                                    setTimeout(() => location.reload(), 500);
                                } else {
                                    hardenedModeError = result.type === 'failure' && typeof result.data?.error === 'string'
                                        ? result.data.error
                                        : 'Emergency unlock failed. Please try again or contact support.';
                                }
                            };
                        }}
                        class="space-y-3"
                    >
                        <button
                            type="submit"
                            disabled={hardenedModeSaving}
                            class="w-full h-10 px-4 bg-[#B4473C] hover:bg-[#9C3B31] text-white font-medium rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        >
                            {hardenedModeSaving ? 'Unlocking…' : 'Unlock Now'}
                        </button>
                        <button
                            type="button"
                            onclick={() => {
                                hardenedModeError = '';
                                showEmergencyUnlock = false;
                            }}
                            disabled={hardenedModeSaving}
                            class="w-full h-10 px-4 bg-resin-earth/10 hover:bg-resin-earth/20 text-resin-charcoal font-medium rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        >
                            Cancel
                        </button>
                    </form>
                </div>
            </div>
        </div>
    {/if}
</main>
