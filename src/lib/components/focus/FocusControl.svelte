<script lang="ts">
    import { onDestroy } from "svelte";
    import { fade, slide } from "svelte/transition";
    import { ArrowRight, Check, SlidersHorizontal, Timer } from "lucide-svelte";

    let { onSessionStarted, suggestedDuration } = $props<{
        onSessionStarted?: (session: any) => void;
        suggestedDuration?: number | null;
    }>();

    let title = $state("");
    let duration = $state(25);
    let isSubmitting = $state(false);
    let showOptions = $state(false);
    let successMessage = $state("");
    let errorMessage = $state("");
    let focusInput: HTMLInputElement | null = $state(null);
    let protectionStatus = $state<"Protected" | "Waiting for device" | "Needs setup" | "Recovering">("Waiting for device");
    let protectionStatusReason = $state("");
    let syncCheckTimeout: ReturnType<typeof setTimeout> | null = null;
    let syncCheckAttempts = 0;
    let activeSyncSession: any = null;
    const MAX_SYNC_CHECK_ATTEMPTS = 6;
    const SYNC_CHECK_DELAYS_MS = [2500, 5000, 8000, 13000, 21000, 34000];
    $effect(() => {
        if (typeof suggestedDuration === "number" && Number.isFinite(suggestedDuration)) {
            duration = Math.min(90, Math.max(1, Math.round(suggestedDuration)));
            showOptions = true;
            setTimeout(() => focusInput?.focus(), 0);
        }
    });
    const protectionCopy = $derived.by(() => {
        if (protectionStatusReason === "future_session_scheduled") {
            return {
                dot: "bg-resin-earth/40",
                message: "Your session is scheduled. Protection will confirm when the window starts.",
                action: "Refresh status"
            };
        }
        if (protectionStatusReason === "session_not_active") {
            return {
                dot: "bg-resin-earth/40",
                message: "This focus window is no longer active. Start another small one whenever you're ready.",
                action: "Refresh status"
            };
        }
        if (protectionStatusReason === "active_session_confirmation_stale") {
            return {
                dot: "bg-resin-amber animate-pulse",
                message: "Protection was scheduled, but Resin has not heard from a device recently. Keep focusing; retry to verify.",
                action: "Retry sync"
            };
        }
        if (protectionStatusReason === "device_confirmation_unavailable") {
            return {
                dot: "bg-resin-amber animate-pulse",
                message: "Resin could not verify device freshness just now. Keep focusing; retry if this looks stuck.",
                action: "Retry sync"
            };
        }
        if (protectionStatusReason === "active_session_confirmed_on_extension") {
            return {
                dot: "bg-resin-forest",
                message: "Chrome extension confirmed protection. Distractions should redirect on this browser now.",
                action: "Refresh status"
            };
        }
        switch (protectionStatus) {
            case "Protected":
                return {
                    dot: "bg-resin-forest",
                    message: "A connected surface confirmed protection. Distractions should redirect now.",
                    action: "Refresh status"
                };
            case "Needs setup":
                return {
                    dot: "bg-resin-amber",
                    message: "A focus can run, but a device or distraction list still needs setup.",
                    action: "Open settings"
                };
            case "Recovering":
                return {
                    dot: "bg-resin-amber animate-pulse",
                    message: "Resin is re-checking device sync. Keep focusing; retry if this feels stale.",
                    action: "Retry sync"
                };
            default:
                return {
                    dot: "bg-resin-earth/40",
                    message: "Waiting for a connected device to apply protection.",
                    action: "Retry sync"
                };
        }
    });
    const protectionActionLabel = $derived.by(() => {
        switch (protectionCopy.action) {
            case "Open settings":
                return "Open extension settings";
            case "Refresh status":
                return "Refresh protection status";
            default:
                return "Retry protection sync";
        }
    });

    const checkProtectionSync = async (sessionData: any) => {
        if (!sessionData?.id || activeSyncSession?.id !== sessionData.id) return;

        const syncRes = await fetch(`/api/focus/sync-status?id=${encodeURIComponent(sessionData.id)}`);
        if (!syncRes.ok) {
            throw new Error("Sync status failed");
        }
        const syncData = await syncRes.json();
        if (activeSyncSession?.id !== sessionData.id) return;

        protectionStatus = syncData.protectionStatus ?? (syncData.device_scheduled ? "Recovering" : "Waiting for device");
        protectionStatusReason = syncData.statusReason ?? "";
        if (onSessionStarted) onSessionStarted({ ...sessionData, device_scheduled: syncData.device_scheduled });
    };

    const scheduleSyncCheck = (sessionData: any) => {
        if (!sessionData?.id || syncCheckAttempts >= MAX_SYNC_CHECK_ATTEMPTS) return;
        if (syncCheckTimeout) clearTimeout(syncCheckTimeout);

        const delay = SYNC_CHECK_DELAYS_MS[Math.min(syncCheckAttempts, SYNC_CHECK_DELAYS_MS.length - 1)];
        syncCheckAttempts += 1;
        syncCheckTimeout = setTimeout(async () => {
            syncCheckTimeout = null;
            if (activeSyncSession?.id !== sessionData.id) return;
            try {
                await checkProtectionSync(sessionData);

                const shouldKeepChecking =
                    (protectionStatus === "Waiting for device" || protectionStatus === "Recovering") &&
                    protectionStatusReason !== "session_not_active";
                if (shouldKeepChecking) scheduleSyncCheck(sessionData);
            } catch {
                console.error("Sync check failed");
                protectionStatus = "Recovering";
                protectionStatusReason = "sync_status_failed";
                scheduleSyncCheck(sessionData);
            }
        }, delay);
    };

    const retryProtectionSync = async () => {
        if (!activeSyncSession?.id) {
            protectionStatus = "Recovering";
            protectionStatusReason = "device_push_not_confirmed";
            return;
        }

        if (syncCheckTimeout) {
            clearTimeout(syncCheckTimeout);
            syncCheckTimeout = null;
        }
        protectionStatus = "Recovering";
        protectionStatusReason = "manual_sync_retry";
        try {
            await checkProtectionSync(activeSyncSession);
        } catch {
            console.error("Manual sync check failed");
            protectionStatus = "Recovering";
            protectionStatusReason = "sync_status_failed";
        }
        if (["Waiting for device", "Recovering"].includes(protectionStatus)) {
            scheduleSyncCheck(activeSyncSession);
        }
    };

    const startFocus = async () => {
        if (!title.trim() || isSubmitting) return;

        isSubmitting = true;
        errorMessage = "";
        try {
            const res = await fetch("/api/focus", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    title: title,
                    durationMinutes: duration,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error("Focus start failed");
            }
            if (data.status === "success") {
                const canWakeProtection = data.notificationsSent > 0 || data.extensionDevicesPresent === true;
                protectionStatus = canWakeProtection ? "Waiting for device" : "Recovering";
                protectionStatusReason = canWakeProtection ? "active_session_waiting_for_device" : "device_push_not_confirmed";
                successMessage = data.extensionDevicesPresent === true
                    ? "Focus started — waiting for the Chrome extension to confirm."
                    : data.notificationsSent > 0
                        ? "Focus started — waiting for your device to confirm."
                        : "Focus started. Open the app or extension if protection needs a nudge.";
                title = "";
                if (onSessionStarted) onSessionStarted(data.session);

                if (data.session?.id) {
                    activeSyncSession = data.session;
                    syncCheckAttempts = 0;
                    scheduleSyncCheck(data.session);
                }

                setTimeout(() => {
                    successMessage = "";
                }, 3000);
            } else {
                throw new Error("Focus start failed");
            }
        } catch {
            console.error("Failed to start focus session");
            protectionStatus = "Recovering";
            protectionStatusReason = "start_failed";
            errorMessage = "Resin couldn't start protection from here. Your thought is still yours — try again in a moment or start from the app.";
        } finally {
            isSubmitting = false;
        }
    };

    onDestroy(() => {
        if (syncCheckTimeout) clearTimeout(syncCheckTimeout);
    });

    const durations = [15, 25, 50, 90];
</script>

<div
    class="rounded-2xl border border-resin-charcoal/8 bg-resin-paper p-6 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:p-8"
>
    <div class="mb-6 flex items-center gap-3">
        <div
            class="flex h-10 w-10 items-center justify-center rounded-lg bg-resin-raised text-resin-secondary"
        >
            <Timer size={18} strokeWidth={1.5} aria-hidden="true" />
        </div>
        <div>
            <h3 class="text-lg font-medium text-resin-charcoal">Start a focus session</h3>
            <p class="text-sm text-resin-muted">Type one thing, pick a length, start</p>
        </div>
    </div>

    <div class="space-y-4">
        <div class="relative">
            <input
                type="text"
                bind:value={title}
                bind:this={focusInput}
                placeholder="What are you working on"
                class="w-full rounded-lg border border-resin-charcoal/8 bg-white px-4 py-3 text-resin-charcoal placeholder:text-resin-muted transition-colors focus:border-resin-amber/40 focus:outline-none focus:ring-2 focus:ring-resin-amber/20"
            />
            {#if title.length > 0}
                <button
                    transition:fade={{ duration: 150 }}
                    onclick={() => (showOptions = !showOptions)}
                    class="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-resin-muted transition-colors hover:text-resin-charcoal"
                    aria-label="Toggle options"
                    title="Toggle options"
                >
                    <SlidersHorizontal size={18} strokeWidth={1.5} />
                </button>
            {/if}
        </div>

        {#if showOptions || title.length > 0}
            <div transition:slide={{ duration: 200 }} class="flex flex-wrap items-center gap-2 pt-1">
                {#each durations as d}
                    <button
                        onclick={() => (duration = d)}
                        class="rounded-lg px-3 py-2 text-sm font-medium tabular-nums transition-colors {duration === d
                            ? 'bg-resin-charcoal text-white'
                            : 'border border-resin-charcoal/8 bg-white text-resin-secondary hover:bg-resin-raised'}"
                    >
                        {d} min
                    </button>
                {/each}
                <div class="flex-1"></div>
                <button
                    onclick={startFocus}
                    disabled={!title.trim() || isSubmitting}
                    class="flex items-center gap-2 rounded-lg bg-resin-forest px-4 py-2 text-sm font-medium text-white transition-[background-color,transform] hover:bg-resin-charcoal active:scale-[0.98] disabled:opacity-50"
                >
                    {#if isSubmitting}
                        <span
                            class="h-3 w-3 animate-spin rounded-full border-2 border-t-white"
                        ></span>
                    {:else}
                        <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
                    {/if}
                    Start focus
                </button>
            </div>
        {/if}

        <div
            class="flex items-start justify-between gap-3 rounded-lg border border-resin-charcoal/8 bg-resin-raised/50 px-4 py-3"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            aria-labelledby="focus-control-protection-label focus-control-protection-status"
            aria-describedby="focus-control-protection-copy"
        >
            <div class="min-w-0">
                <p id="focus-control-protection-label" class="text-xs text-resin-muted">Protection status</p>
                <div class="mt-1 flex items-center gap-2">
                    <span class="h-2 w-2 rounded-full {protectionCopy.dot}" aria-hidden="true"></span>
                    <p id="focus-control-protection-status" class="text-sm font-medium text-resin-charcoal">{protectionStatus}</p>
                </div>
                <p id="focus-control-protection-copy" class="mt-1 text-xs text-resin-secondary">{protectionCopy.message}</p>
            </div>
            <button
                type="button"
                aria-label={protectionActionLabel}
                onclick={() => {
                    if (protectionCopy.action === "Open settings") {
                        window.location.href = "/extension-settings";
                        return;
                    }
                    retryProtectionSync();
                }}
                class="shrink-0 text-xs font-medium text-resin-forest transition-colors hover:text-resin-charcoal"
            >
                {protectionCopy.action}
            </button>
        </div>

        {#if successMessage}
            <p
                transition:fade={{ duration: 150 }}
                class="flex items-center gap-2 text-sm text-resin-forest"
            >
                <Check size={16} strokeWidth={1.5} aria-hidden="true" />
                {successMessage}
            </p>
        {/if}

        {#if errorMessage}
            <p
                transition:fade={{ duration: 150 }}
                class="text-sm text-resin-error"
            >
                {errorMessage}
            </p>
        {/if}
    </div>
</div>
