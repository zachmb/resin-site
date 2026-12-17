<script lang="ts">
    import { enhance } from "$app/forms";
    import { page } from "$app/stores";
    import { fade } from "svelte/transition";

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
        { type: 'send-email', icon: '📧', label: 'Email', fields: ['email_address'] },
        { type: 'webhook', icon: '🔗', label: 'Webhook', fields: ['url'] },
        { type: 'slack', icon: '💬', label: 'Slack', fields: ['webhook_url', 'channel'] },
        { type: 'telegram', icon: '✈️', label: 'Telegram', fields: ['bot_token', 'chat_id'] },
        { type: 'discord', icon: '🎮', label: 'Discord', fields: ['webhook_url'] },
        { type: 'notion', icon: '📝', label: 'Notion', fields: ['api_key', 'database_id'] }
    ];

    const fieldLabels: Record<string, string> = {
        email_address: 'Email Address',
        url: 'Webhook URL',
        webhook_url: 'Webhook URL',
        channel: 'Channel',
        bot_token: 'Bot Token',
        chat_id: 'Chat ID',
        api_key: 'API Key',
        api_secret: 'API Secret',
        access_token: 'Access Token',
        access_token_secret: 'Access Token Secret',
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
                successMessage = "Settings saved successfully!";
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
        if (platform === "apns" || platform === "ios") return { icon: "📱", label: "iOS App" };
        if (platform === "extension") return { icon: "🧩", label: "Browser Extension" };
        if (platform === "web") return { icon: "🌐", label: "Web App" };
        return { icon: "🔒", label: "Connected Device" };
    };

    const isDeviceRecent = (dateString?: string | null) => {
        if (!dateString) return false;
        const time = new Date(dateString).getTime();
        return Number.isFinite(time) && Date.now() - time < 24 * 60 * 60 * 1000;
    };

    const categories = [
        { id: "profile", label: "Profile", icon: "👤" },
        { id: "preferences", label: "Preferences", icon: "⚙️" },
        { id: "friends", label: "Friends", icon: "👥" },
        { id: "integrations", label: "Integrations", icon: "🔗" },
        { id: "devices", label: "Devices", icon: "📱" },
        { id: "taste", label: "Taste Profile", icon: "✦" },
        { id: "hardened", label: "No Exit Sessions", icon: "🔒" },
        { id: "api", label: "API", icon: "🔑" },
        { id: "privacy", label: "Privacy", icon: "🔐" },
    ] as const;

    const feelingIcons: Record<string, string> = {
        "Flow State": "⚡",
        Proud: "⭐",
        Relieved: "🍃",
        Energized: "🔥",
        Drained: "🪫",
        Frustrated: "🌧️",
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
            <h1 class="text-3xl font-serif font-bold text-resin-charcoal">
                Account Settings
            </h1>
            <p class="text-resin-earth/70 mt-1">
                Manage your profile and preferences
            </p>
        </div>
    </div>

    <!-- Two-Panel Layout -->
    <div class="flex gap-6 flex-1 relative min-h-[600px]">
        <!-- Left Panel: Settings Navigation (full width on mobile when not showing content) -->
        <div
            class="flex-shrink-0 w-full sm:w-80 flex-col bg-white/60 backdrop-blur-md rounded-lg shadow-premium border border-resin-forest/5 overflow-hidden {mobileShowContent ? 'hidden sm:flex' : 'flex'}"
        >
            <!-- Profile Card at Top -->
            <div
                class="p-6 border-b border-resin-forest/5 bg-white/40 space-y-4"
            >
                <div class="flex items-center gap-4">
                    <div
                        class="w-14 h-14 rounded-xl bg-resin-charcoal text-white flex items-center justify-center text-xl font-bold shadow-sm"
                    >
                        {session?.user.email?.[0].toUpperCase() ?? "U"}
                    </div>
                    <div class="flex-1 min-w-0">
                        <h2 class="font-bold text-resin-charcoal truncate">
                            {session?.user.email?.split("@")[0] ?? "User"}
                        </h2>
                        <p class="text-xs text-resin-earth/60 truncate">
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
                        class="w-full text-left p-4 rounded-lg transition-all duration-200 border border-transparent {activeCategory ===
                        category.id
                            ? 'bg-resin-forest/5 border-resin-forest/10 relative before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:w-1 before:h-8 before:bg-resin-forest before:rounded-r-md'
                            : 'hover:bg-black/5'}"
                    >
                        <div class="flex items-center gap-3">
                            <span class="text-lg">{category.icon}</span>
                            <span
                                class="font-semibold text-sm text-resin-charcoal"
                            >
                                {category.label}
                            </span>
                        </div>
                    </button>
                {/each}
            </div>

            <!-- Sign Out Button -->
            <div class="p-3 border-t border-resin-forest/5 bg-white/30">
                <form method="POST" action="/logout" class="w-full">
                    <button
                        class="w-full px-4 py-2.5 bg-red-400/10 text-red-600 border border-red-400/20 rounded-xl text-sm font-semibold hover:bg-red-400/20 transition-all flex items-center justify-center gap-2"
                    >
                        <svg
                            class="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                            ></path>
                        </svg>
                        Sign Out
                    </button>
                </form>
            </div>
        </div>

        <!-- Right Panel: Settings Content (full width on mobile when content is shown) -->
        <div
            class="flex-1 flex-col bg-white/60 backdrop-blur-md rounded-lg shadow-premium border border-resin-forest/5 overflow-hidden sm:flex {mobileShowContent ? 'flex' : 'hidden'}"
        >
            <!-- Mobile back button -->
            <button
                class="sm:hidden flex items-center gap-2 p-4 text-sm font-semibold text-resin-forest border-b border-resin-forest/5"
                onclick={() => (mobileShowContent = false)}
            >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" /></svg>
                Back
            </button>
            {#if activeCategory === "profile"}
                <!-- Profile Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-resin-forest/5 bg-white/40 space-y-2"
                >
                    <h2
                        class="text-2xl font-serif font-bold text-resin-charcoal"
                    >
                        Your Profile
                    </h2>
                    <p class="text-sm text-resin-earth/60">
                        View your account information
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    <!-- Email Section -->
                    <section>
                        <h3
                            class="text-xs font-bold text-resin-earth/40 uppercase tracking-widest mb-3"
                        >
                            Account
                        </h3>
                        <div
                            class="bg-white/50 rounded-xl p-4 border border-resin-forest/5 space-y-3"
                        >
                            <div>
	                                <div class="text-xs text-resin-earth/60 font-semibold">
	                                    Email Address
	                                </div>
                                <div
                                    class="text-sm font-mono text-resin-charcoal mt-1"
                                >
                                    {session?.user.email ?? "—"}
                                </div>
                            </div>
                            <div class="border-t border-resin-forest/5 pt-3">
	                                <div class="text-xs text-resin-earth/60 font-semibold">
	                                    Member Since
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
                            class="text-xs font-bold text-resin-earth/40 uppercase tracking-widest mb-3"
                        >
                            Storage
                        </h3>
                        <div
                            class="bg-white/50 rounded-xl p-4 border border-resin-forest/5"
                        >
                            <p class="text-sm text-resin-charcoal/80">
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
                    class="flex-shrink-0 px-6 py-6 border-b border-resin-forest/5 bg-white/40 space-y-2"
                >
                    <h2
                        class="text-2xl font-serif font-bold text-resin-charcoal"
                    >
                        Work Preferences
                    </h2>
                    <p class="text-sm text-resin-earth/60">
                        Customize how Resin organizes your deep work
                    </p>
                </div>

                <div class="overflow-y-auto flex-1 p-6 custom-scrollbar">
                    {#if profileSettingsLoadFailed}
                        <p class="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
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
                                class="text-xs font-bold text-resin-earth/40 uppercase tracking-widest mb-4"
                            >
                                Weekly Availability
                            </h3>
                            <p class="text-sm text-resin-earth/60 mb-6">
                                Set your availability for each day. Plans will schedule within these windows.
                            </p>
                            <div class="space-y-3">
                                {#each ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as day, index}
                                    <div class="bg-white/40 rounded-xl p-4 border border-resin-forest/5 hover:border-resin-forest/15 transition-all">
                                        <div class="flex items-center gap-4">
                                            <div class="w-20 flex-shrink-0">
                                                <p class="font-semibold text-resin-charcoal text-sm">{day}</p>
                                            </div>
                                            <div class="flex-1 flex items-center gap-3">
                                                <div class="flex items-center gap-2">
                                                    <label for="start_{index}" class="text-xs text-resin-earth/70">From:</label>
                                                    <input
                                                        type="time"
                                                        id="start_{index}"
                                                        name="availability_start_{index}"
                                                        value={getAvailabilityTime(profile?.availability_schedule?.[index]?.start ?? 16, 'start')}
                                                        class="w-28 px-4 py-2 bg-white border border-resin-forest/20 rounded-lg focus:outline-none focus:border-resin-forest/30 text-resin-charcoal font-medium text-base"
                                                    />
                                                </div>
                                                <div class="text-resin-earth/40">→</div>
                                                <div class="flex items-center gap-2">
                                                    <label for="end_{index}" class="text-xs text-resin-earth/70">To:</label>
                                                    <input
                                                        type="time"
                                                        id="end_{index}"
                                                        name="availability_end_{index}"
                                                        value={getAvailabilityTime(profile?.availability_schedule?.[index]?.end ?? 22, 'end')}
                                                        class="w-28 px-4 py-2 bg-white border border-resin-forest/20 rounded-lg focus:outline-none focus:border-resin-forest/30 text-resin-charcoal font-medium text-base"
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
                                class="text-xs font-bold text-resin-earth/40 uppercase tracking-widest mb-4"
                            >
                                App Settings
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
                                        class="w-11 h-6 bg-resin-earth/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[6px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-resin-forest shadow-inner"
                                    ></div>
                                </div>
                                <div class="space-y-1 flex-1">
                                    <div
                                        class="text-sm font-semibold text-resin-charcoal group-hover:text-resin-forest transition-colors"
                                    >
                                        Show Next Plan Widget
                                    </div>
                                    <p
                                        class="text-xs text-resin-earth/70 font-light leading-relaxed"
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
                                        class="w-11 h-6 bg-resin-earth/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[6px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-resin-forest shadow-inner"
                                    ></div>
                                </div>
                                <div class="space-y-1 flex-1">
                                    <div
                                        class="text-sm font-semibold text-resin-charcoal group-hover:text-resin-forest transition-colors"
                                    >
                                        Share Note Context with API Clients
                                    </div>
                                    <p
                                        class="text-xs text-resin-earth/70 font-light leading-relaxed"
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
                            class="border-t border-resin-forest/5 pt-6 flex items-center justify-between gap-4"
                        >
                            <div class="min-h-6">
                                {#if successMessage}
                                    <span
                                        transition:fade
                                        class="text-sm font-bold text-resin-forest flex items-center gap-2"
                                    >
                                        <svg
                                            class="w-4 h-4"
                                            fill="none"
                                            stroke="currentColor"
                                            viewBox="0 0 24 24"
                                        >
                                            <path
                                                stroke-linecap="round"
                                                stroke-linejoin="round"
                                                stroke-width="3"
                                                d="M5 13l4 4L19 7"
                                            ></path>
                                        </svg>
                                        {successMessage}
                                    </span>
                                {:else if settingsError}
                                    <span class="text-sm font-semibold text-red-700" role="alert">
                                        {settingsError}
                                    </span>
                                {/if}
                            </div>
                            <button
                                type="submit"
                                disabled={loading || profileSettingsLoadFailed}
                                class="px-6 py-2.5 bg-resin-forest text-white rounded-xl font-bold text-sm hover:bg-resin-charcoal transition-all shadow-sm disabled:opacity-50 flex items-center gap-2"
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
                                Save Changes
                            </button>
                        </div>
                    </form>
                </div>
            {:else if activeCategory === "friends"}
                <!-- Friends Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-resin-forest/5 bg-white/40 space-y-2"
                >
                    <h2
                        class="text-2xl font-serif font-bold text-resin-charcoal"
                    >
                        Friends
                    </h2>
                    <p class="text-sm text-resin-earth/60">
                        Connect with other Resin users to share progress
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    {#if friendActionError}
                        <p class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
                            {friendActionError}
                        </p>
                    {/if}
                    {#if friendsLoadFailed}
                        <p class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
                            Friends and pending requests could not be loaded completely. Reload before assuming a connection or request is absent.
                        </p>
                    {/if}
                    <!-- Add Friend Section -->
                    <section
                        class="bg-white/50 rounded-xl p-6 border border-resin-forest/5"
                    >
                        <h3
                            class="font-semibold text-resin-charcoal mb-4 flex items-center gap-2"
                        >
                            <span>➕</span>
                            Add a Friend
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
                                        successMessage = "Friend request sent!";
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
                                    class="block text-sm font-semibold text-resin-charcoal mb-2"
                                >
                                    Email Address
                                </label>
                                <input
                                    type="email"
                                    id="friend_email"
                                    name="friend_email"
                                    placeholder="Enter friend's email"
                                    class="w-full px-4 py-3 bg-white/70 border border-resin-forest/10 rounded-xl focus:outline-none focus:border-resin-forest/30 focus:bg-white transition-all text-resin-charcoal placeholder-resin-earth/40"
                                    required
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={loading}
                                class="w-full px-4 py-3 bg-resin-forest text-white rounded-xl font-bold text-sm hover:bg-resin-charcoal transition-all disabled:opacity-50 flex items-center justify-center gap-2"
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
                                Send Friend Request
                            </button>
                            {#if successMessage}
                                <div
                                    transition:fade
                                    class="p-3 bg-resin-forest/10 border border-resin-forest/20 text-resin-forest text-sm font-semibold rounded-lg"
                                >
                                    {successMessage}
                                </div>
                            {/if}
                        </form>
                    </section>

                    <!-- Friends List -->
                    <section
                        class="bg-white/50 rounded-xl p-6 border border-resin-forest/5"
                    >
                        <h3
                            class="font-semibold text-resin-charcoal mb-4 flex items-center gap-2"
                        >
                            <span>👥</span>
                            Your Friends
                        </h3>
                        {#if friends.length > 0}
                            <div class="space-y-2">
                                {#each friends as friend (friend.id)}
                                    <div
                                        class="flex items-center justify-between p-3 bg-white rounded-lg border border-resin-forest/5 hover:border-resin-forest/10 transition-colors"
                                    >
                                        <div>
                                            <p class="text-sm font-semibold text-resin-charcoal">
                                                {friend.displayName}
                                            </p>
                                            <p class="text-xs text-resin-earth/60">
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
                                                class="px-3 py-1.5 text-xs font-bold text-red-600 bg-red-400/10 border border-red-400/20 rounded-lg hover:bg-red-400/20 transition-all disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                {removingFriendId === friend.id ? "Removing…" : "Remove"}
                                            </button>
                                        </form>
                                    </div>
                                {/each}
                            </div>
                        {:else if !friendsLoadFailed}
                            <div
                                class="bg-white/50 rounded-lg p-8 border border-dashed border-resin-forest/10 text-center"
                            >
                                <p class="text-sm text-resin-charcoal font-medium">
                                    No friends yet
                                </p>
                                <p class="text-xs text-resin-earth/60 mt-1">
                                    Send a friend request to get started!
                                </p>
                            </div>
                        {/if}
                    </section>

                    <!-- Incoming Friend Requests -->
                    {#if incomingRequests.length > 0}
                        <section
                            class="bg-white/50 rounded-xl p-6 border border-resin-forest/5"
                        >
                            <h3
                                class="font-semibold text-resin-charcoal mb-4 flex items-center gap-2"
                            >
                                <span>📩</span>
                                Friend Requests
                            </h3>
                            <div class="space-y-3">
                                {#each incomingRequests as request (request.id)}
                                    <div
                                        class="flex items-center justify-between p-4 bg-resin-amber/5 rounded-lg border border-resin-amber/20"
                                    >
                                        <div>
                                            <p class="text-sm font-semibold text-resin-charcoal">
                                                {request.fromDisplayName}
                                            </p>
                                            <p class="text-xs text-resin-earth/60">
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
                                                            successMessage = "Friend request accepted!";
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
                                                    class="px-3 py-1.5 text-xs font-bold text-resin-forest bg-resin-forest/10 hover:bg-resin-forest/20 rounded-lg transition-all disabled:cursor-not-allowed disabled:opacity-50"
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
                                                    class="px-3 py-1.5 text-xs font-bold text-resin-earth/60 bg-resin-earth/5 hover:bg-resin-earth/10 rounded-lg transition-all disabled:cursor-not-allowed disabled:opacity-50"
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
                            class="bg-white/50 rounded-xl p-6 border border-resin-forest/5"
                        >
                            <h3
                                class="font-semibold text-resin-charcoal mb-4 flex items-center gap-2"
                            >
                                <span>⏳</span>
                                Pending Requests Sent
                            </h3>
                            <div class="space-y-2">
                                {#each outgoingRequests as request (request.id)}
                                    <div
                                        class="flex items-center justify-between p-3 bg-white rounded-lg border border-resin-forest/5 hover:border-resin-forest/10 transition-colors"
                                    >
                                        <div>
                                            <p class="text-sm font-semibold text-resin-charcoal">
                                                {request.toDisplayName}
                                            </p>
                                            <p class="text-xs text-resin-earth/60">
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
                                                class="px-3 py-1.5 text-xs font-bold text-resin-earth/60 bg-resin-earth/5 hover:bg-resin-earth/10 rounded-lg transition-all disabled:cursor-not-allowed disabled:opacity-50"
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
                    class="flex-shrink-0 px-6 py-6 border-b border-resin-forest/5 bg-white/40 space-y-2"
                >
                    <h2
                        class="text-2xl font-serif font-bold text-resin-charcoal"
                    >
                        Integrations
                    </h2>
                    <p class="text-sm text-resin-earth/60">
                        Connect external services to Resin
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    <!-- Google Calendar -->
                    <section
                        class="bg-white/50 rounded-xl p-6 border border-resin-forest/5"
                    >
                        <div class="flex items-start gap-4">
                            <div
                                class="w-12 h-12 rounded-xl bg-white border border-resin-forest/5 shadow-sm flex items-center justify-center flex-shrink-0"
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
                                    class="font-semibold text-resin-charcoal mb-1"
                                >
                                    Google Calendar
                                </h3>
                                <p class="text-sm text-resin-earth/70 mb-4">
                                    Find perfect focus windows in your calendar
                                </p>
                                {#if calendarConnectionError}
                                    <p class="text-sm text-red-600 mb-4" role="alert">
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
                                        class="px-4 py-2 bg-resin-charcoal text-white rounded-lg text-sm font-bold hover:bg-resin-forest transition-all"
                                    >
                                        Reconnect
                                    </button>
                                </form>
                            </div>
                        </div>
                    </section>

                    <!-- Resin Web Shield Extension -->
                    <section
                        class="bg-resin-charcoal text-white rounded-xl p-6 shadow-xl relative overflow-hidden group"
                    >
                        <div
                            class="absolute -right-12 -bottom-12 w-48 h-48 bg-resin-amber/5 rounded-full blur-3xl group-hover:bg-resin-amber/10 transition-all duration-1000"
                        ></div>

                        <div class="relative z-10">
                            <div class="flex items-start gap-4 mb-6">
                                <div
                                    class="w-12 h-12 rounded-xl bg-white/10 backdrop-blur-md border border-white/10 flex items-center justify-center flex-shrink-0"
                                >
                                    <img
                                        src="/resinext-logo.png"
                                        alt="Resin Web Shield"
                                        class="w-7 h-7 object-contain"
                                    />
                                </div>
                                <div class="flex-1">
                                    <h3 class="font-bold text-lg mb-1">
                                        Resin Web Shield Extension
                                    </h3>
                                    <p class="text-sm text-white/60">
                                        Enforce focus across your browser and
                                        sync sessions.
                                    </p>
                                </div>
                            </div>

                            {#if allowDeveloperInstall}
                            <div class="space-y-4 mb-8">
                                <div class="flex items-center gap-3">
                                    <div
                                        class="w-5 h-5 rounded-full bg-resin-amber text-white text-[10px] font-bold flex items-center justify-center"
                                    >
                                        1
                                    </div>
                                    <p class="text-xs text-white/80">
                                        <span class="font-bold"
                                            >Clone repo:</span
                                        > zachmb/resinext
                                    </p>
                                </div>
                                <div class="flex items-center gap-3">
                                    <div
                                        class="w-5 h-5 rounded-full bg-resin-amber text-white text-[10px] font-bold flex items-center justify-center"
                                    >
                                        2
                                    </div>
                                    <p class="text-xs text-white/80">
                                        <span class="font-bold">Build:</span> npm
                                        install && npm run build
                                    </p>
                                </div>
                                <div class="flex items-center gap-3">
                                    <div
                                        class="w-5 h-5 rounded-full bg-resin-amber text-white text-[10px] font-bold flex items-center justify-center"
                                    >
                                        3
                                    </div>
                                    <p class="text-xs text-white/80">
                                        <span class="font-bold">Load:</span> Use
                                        "Load Unpacked" on the /dist folder
                                    </p>
                                </div>
                            </div>

                            <div class="bg-white/5 rounded-xl p-4 mb-6">
                                <p
                                    class="text-[10px] font-bold text-resin-amber uppercase tracking-widest mb-2"
                                >
                                    OAuth Redirect URI
                                </p>
                                <div class="flex items-center gap-2">
                                    <code
                                        class="flex-1 text-[10px] font-mono text-white/60 truncate"
	                                        >https://vqzaadhoccgtywewtkrm.supabase.co/auth/v1/callback</code
                                    >
                                    <button
                                        onclick={() =>
                                            navigator.clipboard.writeText(
	                                                "https://vqzaadhoccgtywewtkrm.supabase.co/auth/v1/callback",
                                            )}
                                        class="text-[10px] font-bold text-white/40 hover:text-white transition-colors uppercase"
                                    >
                                        Copy
                                    </button>
                                </div>
                                <p class="text-[9px] text-white/40 mt-2 italic">
                                    Add this to your Supabase "Allowed Redirect
                                    URLs" for Google Sign-In.
                                </p>
                            </div>

                            <button
                                onclick={() =>
                                    window.open(
                                        "https://github.com/zachmb/resinext",
                                        "_blank",
                                        "noopener,noreferrer",
                                    )}
                                class="w-full py-3 bg-white text-resin-charcoal rounded-xl font-bold text-sm hover:bg-resin-amber hover:text-white transition-all shadow-lg active:scale-95"
                            >
                                View Repository →
                            </button>
                            {:else}
                            <div class="rounded-xl border border-resin-amber/20 bg-white/5 p-5 mb-6">
                                <p class="text-xs font-bold uppercase tracking-widest text-resin-amber mb-2">
                                    In review
                                </p>
                                <p class="text-sm text-white/70 leading-relaxed">
                                    Resin Web Shield is being reviewed for the Chrome Web Store. Installation will be available here once it is published.
                                </p>
                            </div>
                            <a
                                href="/extension"
                                class="block w-full py-3 bg-white text-resin-charcoal rounded-xl font-bold text-sm text-center hover:bg-resin-amber hover:text-white transition-all shadow-lg active:scale-95"
                            >
                                Learn More →
                            </a>
                            {/if}
                        </div>
                    </section>

                    <!-- Command Automations -->
                    <section
                        class="bg-white/50 rounded-xl p-6 border border-resin-forest/5"
                    >
                        <div class="mb-6">
                            <h3
                                class="font-semibold text-resin-charcoal mb-2"
                            >
                                Command Automations
                            </h3>
                            <p class="text-sm text-resin-earth/70 mb-4">
                                Connect external services to your notes. Use <code class="bg-resin-earth/5 px-1.5 py-0.5 rounded text-xs font-mono">claw: [service]</code> syntax in your notes to trigger integrations like email, Slack, Discord, and more.
                                New integrations stay paused until you explicitly enable them.
                            </p>
                        </div>

                        {#if commandConfigsLoadFailed}
                            <p class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
                                Saved integrations could not be loaded. Reload before changing credentials or assuming an integration is inactive.
                            </p>
                        {:else}
                        <div class="space-y-3">
                            {#each commandTypes as cmdType}
                                {@const existingConfig = getCommandConfig(cmdType.type)}
                                <div
                                    class="flex items-center justify-between p-3 bg-white rounded-lg border border-resin-forest/5 hover:border-resin-forest/10 transition-colors"
                                >
                                    <div class="flex items-center gap-3 flex-1 min-w-0">
                                        <span class="text-lg w-8 flex-shrink-0">{cmdType.icon}</span>
                                        <div class="flex-1 min-w-0">
                                            <div class="font-semibold text-sm text-resin-charcoal">
                                                {cmdType.label}
                                            </div>
                                            <div class="text-xs text-resin-earth/60">
                                                {existingConfig
                                                    ? existingConfig.enabled ? '✓ Active' : 'Paused'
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
                                                    class="px-3 py-1.5 text-xs font-bold text-resin-earth bg-resin-earth/10 hover:bg-resin-earth/20 rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    {commandConfigAction === "toggle" ? "Updating…" : existingConfig.enabled ? 'Pause' : 'Enable'}
                                                </button>
                                            </form>
                                        {/if}
                                        <button
                                            type="button"
                                            onclick={() => startEditingCommand(cmdType.type)}
                                            class="px-3 py-1.5 text-xs font-bold text-resin-forest bg-resin-forest/10 hover:bg-resin-forest/20 rounded-lg transition-colors"
                                        >
                                            {existingConfig ? 'Edit' : 'Setup'}
                                        </button>
                                    </div>
                                </div>

                                {#if editingCommandType === cmdType.type}
                                    <div
                                        class="p-4 bg-resin-amber/5 rounded-lg border border-resin-amber/20 mt-3 space-y-3"
                                    >
                                        <h4 class="font-semibold text-sm text-resin-charcoal">
                                            Configure {cmdType.label}
                                        </h4>

                                        {#if existingConfig && !existingConfig.enabled}
                                            <p class="text-xs text-resin-earth/65">
                                                This integration is paused. Saving credentials will not enable it.
                                            </p>
                                        {/if}

                                        {#if commandConfigError}
                                            <p class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
                                                {commandConfigError}
                                            </p>
                                        {/if}

                                        {#each cmdType.fields as field}
                                            <div>
	                                                <label
                                                        for={`command-${cmdType.type}-${field}`}
	                                                    class="block text-xs font-bold text-resin-earth mb-1"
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
                                                    class="w-full px-3 py-2 text-sm bg-white border border-resin-forest/20 rounded-lg text-resin-charcoal placeholder-resin-earth/40 focus:outline-none focus:border-resin-forest/30 focus:ring-1 focus:ring-resin-forest/20"
                                                />
                                                {#if isSecretField(field) && existingConfig?.configured_fields?.includes(field)}
                                                    <p class="mt-1 text-[11px] text-resin-earth/55">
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
                                                    class="flex-1 px-3 py-2 text-xs font-bold text-white bg-resin-forest hover:bg-resin-forest/90 rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    {commandConfigAction === "save" ? "Saving…" : "Save"}
                                                </button>
                                            </form>
                                            <button
                                                type="button"
                                                onclick={cancelEditing}
                                                disabled={commandConfigAction !== null}
                                                class="flex-1 px-3 py-2 text-xs font-bold text-resin-forest bg-resin-forest/10 hover:bg-resin-forest/20 rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-50"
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
                                                        class="px-3 py-2 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-50"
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
                    class="flex-shrink-0 px-6 py-6 border-b border-resin-forest/5 bg-white/40 space-y-2"
                >
                    <h2
                        class="text-2xl font-serif font-bold text-resin-charcoal"
                    >
                        Developer API
                    </h2>
                    <p class="text-sm text-resin-earth/60">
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
                                class="text-xs font-bold text-resin-forest uppercase tracking-widest"
                            >
                                Pro Feature
                            </h3>
                            <span
                                class="px-2 py-1 bg-resin-forest/10 text-resin-forest text-[10px] font-bold uppercase tracking-wider rounded-full"
                            >
                                Available
                            </span>
                        </div>
                        <p class="text-sm text-resin-earth/80 mb-6">
                            Generate a Personal Access Token to authorize
                            external applications to read your schedule via API.
                        </p>
                    </section>

                    <!-- Docs Toggle -->
                    <section>
                        <button
                            onclick={() => (showDocs = !showDocs)}
                            class="text-sm font-semibold text-resin-forest hover:text-resin-charcoal transition-colors underline underline-offset-4"
                        >
                            {showDocs ? "Hide API Docs" : "View API Docs"}
                        </button>

                        {#if showDocs}
                            <div
                                transition:fade={{ duration: 200 }}
                                class="bg-white/50 rounded-xl p-6 border border-resin-forest/10 mt-4"
                            >
                                <h4
                                    class="font-bold text-resin-charcoal mb-4 flex items-center gap-2"
                                >
                                    <svg
                                        class="w-4 h-4 text-resin-forest"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                    >
                                        <path
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                            stroke-width="2"
                                            d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
                                        ></path>
                                    </svg>
                                    API Documentation
                                </h4>
                                <div class="space-y-4 text-sm">
                                    <div>
                                        <div
                                            class="flex items-center gap-2 mb-2"
                                        >
                                            <span
                                                class="px-2 py-0.5 bg-resin-charcoal text-white font-bold rounded text-[10px] uppercase"
                                                >GET</span
                                            >
                                            <code
                                                class="font-mono text-resin-forest font-semibold"
                                                >/api/schedule</code
                                            >
                                        </div>
                                        <p class="text-resin-earth/80">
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
                            class="text-xs font-bold text-resin-earth/40 uppercase tracking-widest mb-3"
                        >
                            Personal Access Token
                        </h3>
                        <div
                            class="bg-white/50 border border-resin-amber/20 rounded-xl p-4 font-mono text-sm text-resin-charcoal/80 mb-4 break-all max-h-24 overflow-y-auto"
                        >
                            {#if generatedToken}
                                {generatedToken}
                            {:else}
                                <span class="text-resin-earth/40 italic"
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
                                    class="px-6 py-2.5 bg-resin-amber text-resin-charcoal rounded-xl font-bold text-sm hover:bg-resin-amber/90 transition-all shadow-sm disabled:opacity-50 flex items-center gap-2"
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
                                        ? "Generating..."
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
                                    class="px-6 py-2.5 bg-white/70 text-resin-earth border border-resin-earth/20 rounded-xl font-bold text-sm hover:bg-white transition-all shadow-sm disabled:opacity-50"
                                >
                                    Revoke Token
                                </button>
                            </form>
                        </div>
                        {#if tokenError}
                            <p class="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
                                {tokenError}
                            </p>
                        {/if}
                    </section>
                </div>
            {:else if activeCategory === "privacy"}
                <!-- Privacy Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-resin-forest/5 bg-white/40 space-y-2"
                >
                    <h2
                        class="text-2xl font-serif font-bold text-resin-charcoal"
                    >
                        Privacy & Security
                    </h2>
                    <p class="text-sm text-resin-earth/60">
                        How we protect your data
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    <!-- Encryption Info -->
                    <section>
                        <h3
                            class="text-xs font-bold text-resin-earth/40 uppercase tracking-widest mb-3"
                        >
                            Data Protection
                        </h3>
                        <div
                            class="bg-white/50 rounded-xl p-6 border border-resin-forest/5 space-y-4"
                        >
                            <div>
                                <h4
                                    class="font-semibold text-resin-charcoal mb-2"
                                >
                                    Encrypted &amp; isolated
                                </h4>
                                <p class="text-sm text-resin-earth/80">
                                    Your notes and session data are isolated with
                                    row-level security and encrypted in transit
                                    and at rest. We never sell your data or share
                                    your private content.
                                </p>
                            </div>
                            <div class="border-t border-resin-forest/5 pt-4">
                                <h4
                                    class="font-semibold text-resin-charcoal mb-2"
                                >
                                    No Selling Data
                                </h4>
                                <p class="text-sm text-resin-earth/80">
                                    We never sell or share your personal
                                    information with third parties.
                                </p>
                            </div>
                        </div>
                    </section>

                    <!-- Links -->
                    <section>
                        <h3
                            class="text-xs font-bold text-resin-earth/40 uppercase tracking-widest mb-3"
                        >
                            Documentation
                        </h3>
                        <div class="space-y-2">
                            <a
                                href="/privacy"
                                class="block p-4 bg-white/50 rounded-xl border border-resin-forest/5 hover:border-resin-forest/20 transition-all"
                            >
                                <div
                                    class="font-semibold text-resin-charcoal mb-1"
                                >
                                    Privacy Policy
                                </div>
                                <p class="text-xs text-resin-earth/60">
                                    Learn how we use and protect your data
                                </p>
                            </a>
                            <a
                                href="/terms"
                                class="block p-4 bg-white/50 rounded-xl border border-resin-forest/5 hover:border-resin-forest/20 transition-all"
                            >
                                <div
                                    class="font-semibold text-resin-charcoal mb-1"
                                >
                                    Terms of Service
                                </div>
                                <p class="text-xs text-resin-earth/60">
                                    Our terms and conditions
                                </p>
                            </a>
                        </div>
                    </section>

                    <section>
                        <h3
                            class="text-xs font-bold text-red-500/70 uppercase tracking-widest mb-3"
                        >
                            Account Deletion
                        </h3>
                        <div
                            class="bg-red-50/80 rounded-xl p-6 border border-red-200/70 space-y-4"
                        >
                            <div>
                                <h4 class="font-semibold text-red-950 mb-2">
                                    Delete your Resin account
                                </h4>
                                <p class="text-sm text-red-900/80">
                                    This permanently removes your account,
                                    profile, devices, focus history, friend
                                    links, integrations, and saved Resin data.
                                    There is no shame exit: if Resin is not
                                    helping, you can leave cleanly.
                                </p>
                                <p class="mt-3 text-xs text-red-900/70">
                                    Apple subscriptions are managed separately:
                                    if you have Resin Pro, cancel it in iPhone
                                    Settings → your name → Subscriptions.
                                    Need help? Email support@noteresin.com.
                                </p>
                                <p class="mt-3 text-xs font-semibold text-red-950">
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
                                        class="text-xs font-semibold text-red-950/70"
                                    >
                                        Type DELETE to confirm
                                    </span>
                                    <input
                                        name="delete_confirmation"
                                        bind:value={deleteConfirmation}
                                        autocomplete="off"
                                        placeholder="DELETE"
                                        class="mt-1 w-full rounded-lg border border-red-200 bg-white/80 px-3 py-2 text-sm text-resin-charcoal focus:outline-none focus:ring-2 focus:ring-red-500/30"
                                    />
                                </label>
                                <label class="flex items-start gap-2 text-xs text-red-950/80">
                                    <input
                                        type="checkbox"
                                        name="delete_collaboration_confirmation"
                                        bind:checked={deleteCollaborationConfirmed}
                                        class="mt-0.5 rounded border-red-300 text-red-700 focus:ring-red-500/30"
                                    />
                                    <span>I understand that shared groups and boards I created will also be permanently deleted.</span>
                                </label>
                                {#if accountDeletionError}
                                    <p class="rounded-lg border border-red-300 bg-white/80 p-3 text-sm text-red-900" role="alert">
                                        {accountDeletionError}
                                    </p>
                                {/if}
                                <button
                                    type="submit"
                                    disabled={deleteConfirmation !== "DELETE" || !deleteCollaborationConfirmed || loading}
                                    class="px-4 py-2 rounded-lg bg-red-700 text-white font-semibold hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                                >
                                    {loading ? "Deleting..." : "Permanently delete account"}
                                </button>
                            </form>
                        </div>
                    </section>
                </div>
            {:else if activeCategory === "taste"}
                <!-- Taste Profile Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-resin-forest/5 bg-white/40 space-y-2"
                >
                    <h2
                        class="text-2xl font-serif font-bold text-resin-charcoal"
                    >
                        Taste Profile
                    </h2>
                    <p class="text-sm text-resin-earth/60">
                        Your emotional landscape and feedback insights
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    <!-- Stats -->
                    {#if totalRatings > 0 || topFeelings.length > 0}
                        <section class="grid grid-cols-2 gap-4 mb-4">
                            <div
                                class="bg-white/50 rounded-xl p-4 border border-resin-forest/5"
                            >
                                <p
                                    class="text-xs text-resin-earth/40 font-semibold uppercase tracking-widest mb-2"
                                >
                                    Feedback Logs
                                </p>
                                <p
                                    class="text-2xl font-bold text-resin-charcoal"
                                >
                                    {totalRatings}
                                </p>
                            </div>
                            {#if totalRatings > 0}
                                <div
                                    class="bg-white/50 rounded-xl p-4 border border-resin-forest/5"
                                >
                                    <p
                                        class="text-xs text-resin-earth/40 font-semibold uppercase tracking-widest mb-2"
                                    >
                                        Avg Rating
                                    </p>
                                    <p
                                        class="text-2xl font-bold text-resin-amber"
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
                            class="bg-white/50 rounded-xl p-6 border border-resin-forest/5"
                        >
                            <h3
                                class="font-semibold text-resin-charcoal mb-4 flex items-center gap-2"
                            >
                                <span class="text-lg">✦</span>
                                Top Feelings
                            </h3>
                            <div class="space-y-3">
                                {#each topFeelings as [feeling, count]}
                                    <div class="flex items-center gap-3">
                                        <div
                                            class="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-lg"
                                        >
                                            {feelingIcons[feeling] || "·"}
                                        </div>
                                        <div class="flex-1">
                                            <div
                                                class="flex justify-between items-center mb-1"
                                            >
                                                <span
                                                    class="font-bold text-sm text-resin-charcoal"
                                                    >{feeling}</span
                                                >
                                                <span
                                                    class="text-xs text-resin-earth/50"
                                                    >{count}</span
                                                >
                                            </div>
                                            <div
                                                class="w-full bg-resin-forest/10 rounded-full h-1.5 overflow-hidden"
                                            >
                                                <div
                                                    class="bg-gradient-to-r from-resin-amber to-resin-forest h-1.5"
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
                            class="bg-white/50 rounded-xl p-6 border border-dashed border-resin-forest/10 text-center"
                        >
                            <p class="text-sm text-resin-charcoal font-medium">
                                No feelings logged yet
                            </p>
                            <p class="text-xs text-resin-earth/60 mt-1">
                                Reflect on a plan to see your landscape grow.
                            </p>
                        </div>
                    {/if}

                    <!-- Enjoyed Things -->
                    {#if tasteData?.enjoyedThings && tasteData.enjoyedThings.length > 0}
                        <section
                            class="bg-white/50 rounded-xl p-6 border border-resin-forest/5"
                        >
                            <h3 class="font-semibold text-resin-charcoal mb-4">
                                A History of Joy
                            </h3>
                            <div class="space-y-3 max-h-64 overflow-y-auto">
                                {#each tasteData.enjoyedThings as item}
                                    <div
                                        class="bg-white/50 rounded-lg p-3 border border-resin-forest/5"
                                    >
                                        <p
                                            class="text-sm text-resin-charcoal italic mb-2"
                                        >
                                            "{item.text}"
                                        </p>
                                        <span
                                            class="text-xs text-resin-earth/50"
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
                    class="flex-shrink-0 px-6 py-6 border-b border-resin-forest/5 bg-white/40 space-y-2"
                >
                    <h2
                        class="text-2xl font-serif font-bold text-resin-charcoal"
                    >
                        Connected Devices
                    </h2>
                    <p class="text-sm text-resin-earth/60">
                        Manage your registered devices for focus syncing
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    {#if deviceActionError}
                        <p
                            class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
                            role="alert"
                        >
                            {deviceActionError}
                        </p>
                    {/if}
                    {#if deviceTokensLoadFailed}
                        <p
                            class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
                            role="alert"
                        >
                            Connected devices could not be loaded. Reload before assuming no other devices have access to focus sync.
                        </p>
                    {/if}
                    {#if deviceTokens && deviceTokens.length > 0}
                        <div class="space-y-3">
                            {#each deviceTokens as device (device.id)}
                                <div
                                    class="bg-white/50 rounded-xl p-4 border border-resin-forest/5 flex items-center justify-between"
                                >
                                    <div class="flex items-center gap-4 flex-1">
                                        <div class="text-2xl">
                                            {getPlatformIcon(device.platform).icon}
                                        </div>
                                        <div class="flex-1 min-w-0">
                                            <h3
                                                class="font-semibold text-resin-charcoal"
                                            >
                                                {device.device_name ||
                                                    getPlatformIcon(device.platform)
                                                        .label}
                                            </h3>
                                            <p
                                                class="text-xs text-resin-earth/60"
                                            >
                                                Last seen:{" "}
                                                {formatRelativeTime(
                                                    device.last_used_at
                                                )}
                                            </p>
                                            <p
                                                class="text-xs font-semibold {device.is_active && isDeviceRecent(device.last_used_at) ? 'text-resin-forest' : device.is_active ? 'text-resin-amber' : 'text-resin-earth/45'}"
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
                                            class="px-3 py-2 text-sm font-semibold text-red-600 bg-red-400/10 border border-red-400/20 rounded-lg hover:bg-red-400/20 transition-all disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            {removingDeviceId === device.id ? "Removing…" : "Remove"}
                                        </button>
                                    </form>
                                </div>
                            {/each}
                        </div>
                    {:else if !deviceTokensLoadFailed}
                        <div
                            class="bg-white/50 rounded-xl p-8 border border-dashed border-resin-forest/10 text-center"
                        >
                            <p class="text-lg text-resin-charcoal font-medium">
                                No devices connected
                            </p>
                            <p class="text-sm text-resin-earth/60 mt-2">
                                Download the iOS app or browser extension to
                                sync focus sessions across devices.
                            </p>
                        </div>
                    {/if}
                </div>
            {:else if activeCategory === "hardened"}
                <!-- Hardened Mode Content -->
                <div
                    class="flex-shrink-0 px-6 py-6 border-b border-resin-forest/5 bg-white/40 space-y-2"
                >
                    <h2
                        class="text-2xl font-serif font-bold text-resin-charcoal"
                    >
                        🔒 No Exit Focus Sessions
                    </h2>
                    <p class="text-sm text-resin-earth/60">
                        Lock Resin during focus to prevent uninstalling and switching apps
                    </p>
                </div>

                <div
                    class="overflow-y-auto flex-1 p-6 space-y-6 custom-scrollbar"
                >
                    <div class="bg-gradient-to-br from-resin-amber/10 to-resin-forest/5 rounded-xl p-6 border border-resin-forest/10 space-y-4">
                        <div>
                            <h3 class="font-semibold text-resin-charcoal mb-2">What is Hardened Mode?</h3>
                            <p class="text-sm text-resin-earth/70 leading-relaxed">
                                When you enable Hardened Mode and start a focus session, Resin becomes un-deletable. The delete button disappears from your home screen. This forces you to complete the session or wait for it to expire before you can remove the app.
                            </p>
                        </div>
                        <div class="pt-2 border-t border-resin-forest/10">
                            <p class="text-xs text-resin-earth/60 font-medium">💡 This feature uses Apple's Family Controls framework — the same technology as parental controls.</p>
                        </div>
                    </div>

                    {#if profileSettingsLoadFailed}
                        <p class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
                            Hardened Mode status could not be loaded. Reload before enabling or unlocking it.
                        </p>
                    {:else}
                    <div class="space-y-3">
                        <div class="flex items-center justify-between">
                            <div>
                                <p class="font-semibold text-resin-charcoal">
                                    {profile?.hardened_mode_enabled ? '✓ Enabled' : 'Disabled'}
                                </p>
                                <p class="text-sm text-resin-earth/60">
                                    {profile?.hardened_mode_enabled
                                        ? 'Your next focus session will activate hardened mode'
                                        : 'Click below to enable hardened mode'}
                                </p>
                            </div>
                            {#if profile?.hardened_mode_enabled}
                                <button
                                    type="button"
                                    onclick={() => {
                                        hardenedModeError = "";
                                        showEmergencyUnlock = true;
                                    }}
                                    class="px-4 py-2 text-sm font-semibold text-red-600 bg-red-400/10 border border-red-400/20 rounded-lg hover:bg-red-400/20 transition-all"
                                >
                                    🚨 Emergency Unlock
                                </button>
                            {:else}
                                <button
                                    type="button"
                                    onclick={() => {
                                        hardenedModeError = "";
                                        showHardenedModal = true;
                                    }}
                                    class="px-4 py-2 text-sm font-semibold text-white bg-resin-forest hover:bg-resin-forest/90 rounded-lg transition-all"
                                >
                                    Enable Hardened Mode
                                </button>
                            {/if}
                        </div>
                    </div>
                    {/if}

                    <div class="bg-white/50 rounded-xl p-4 border border-resin-forest/5 space-y-3">
                        <h4 class="font-semibold text-resin-charcoal text-sm">How it works:</h4>
                        <ol class="text-sm text-resin-earth/70 space-y-2 list-decimal list-inside">
                            <li>Enable hardened mode on this page</li>
                            <li>Start a focus session on your iOS app</li>
                            <li>Resin becomes un-deletable during the session</li>
                            <li>When the session ends, you can delete it normally</li>
                        </ol>
                    </div>

                    <div class="bg-amber-50 rounded-xl p-4 border border-amber-200/50 space-y-2">
                        <p class="text-xs font-semibold text-amber-900">⚠️ Important:</p>
                        <p class="text-xs text-amber-800">
                            If Resin crashes while hardened mode is active, use Emergency Unlock here, then open the iOS app so it can refresh device-level protection. You are not trapped.
                        </p>
                    </div>
                </div>
            {/if}
        </div>
    </div>

    <!-- Hardened Mode Confirmation Modal -->
    {#if showHardenedModal}
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50" transition:fade>
            <div class="bg-white rounded-lg shadow-xl max-w-md w-full mx-4 overflow-hidden">
                <div class="bg-gradient-to-r from-resin-forest to-resin-amber p-6">
                    <h2 class="text-2xl font-bold text-white">🔒 Enable Hardened Mode?</h2>
                </div>
                <div class="p-6 space-y-4">
                    <p class="text-resin-charcoal">
                        Once you enable this, your next focus session will make Resin <strong>un-deletable</strong>. You won't be able to remove the app until the session ends.
                    </p>
                    <div class="bg-amber-50 p-4 rounded-lg space-y-2 text-sm">
                        <p class="font-semibold text-amber-900">This means:</p>
                        <ul class="list-disc list-inside text-amber-800 space-y-1">
                            <li>Delete button will be hidden</li>
                            <li>Can't uninstall during your focus session</li>
                            <li>Forces full commitment to the session</li>
                        </ul>
                    </div>
                    {#if hardenedModeError}
                        <p class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
                            {hardenedModeError}
                        </p>
                    {/if}
                    {#if !hardenedConfirmed}
                        <p class="text-sm text-resin-earth/60">
                            Click the button below twice to confirm:
                        </p>
                        <button
                            type="button"
                            onclick={() => hardenedConfirmed = true}
                            class="w-full px-4 py-3 bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded-lg transition-all"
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
                                        successMessage = 'Hardened mode enabled!';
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
                                class="w-full px-4 py-3 bg-resin-forest hover:bg-resin-forest/90 text-white font-semibold rounded-lg transition-all"
                            >
                                {hardenedModeSaving ? 'Enabling…' : '✓ Enable Hardened Mode'}
                            </button>
                            <button
                                type="button"
                                onclick={() => {
                                    hardenedModeError = '';
                                    showHardenedModal = false;
                                    hardenedConfirmed = false;
                                }}
                                disabled={hardenedModeSaving}
                                class="w-full px-4 py-3 bg-resin-earth/10 hover:bg-resin-earth/20 text-resin-charcoal font-semibold rounded-lg transition-all"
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
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50" transition:fade>
            <div class="bg-white rounded-lg shadow-xl max-w-md w-full mx-4 overflow-hidden">
                <div class="bg-gradient-to-r from-red-600 to-red-700 p-6">
                    <h2 class="text-2xl font-bold text-white">🚨 Emergency Unlock</h2>
                </div>
                <div class="p-6 space-y-4">
                    <p class="text-resin-charcoal">
                        This disables hardened mode in your account. If iOS still shows protection, open Resin once so the app can refresh the device state.
                    </p>
                    <p class="text-sm text-resin-earth/60">
                        Use this if Resin crashed, the plan changed, or you simply can’t do this right now.
                    </p>
                    {#if hardenedModeError}
                        <p class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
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
                            class="w-full px-4 py-3 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-all"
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
                            class="w-full px-4 py-3 bg-resin-earth/10 hover:bg-resin-earth/20 text-resin-charcoal font-semibold rounded-lg transition-all"
                        >
                            Cancel
                        </button>
                    </form>
                </div>
            </div>
        </div>
    {/if}
</main>
