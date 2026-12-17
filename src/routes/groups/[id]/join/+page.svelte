<script lang="ts">
    import { enhance } from '$app/forms';
    import { Users } from 'lucide-svelte';

    let { data } = $props();
    let isJoining = $state(false);
</script>

<svelte:head>
    <title>Join {data.groupName} | Resin</title>
</svelte:head>

<main class="join-container">
    <div class="join-card">
        <div class="join-icon"><Users size={18} strokeWidth={1.5} /></div>
        <h1 class="join-title">Join {data.groupName}</h1>
        <p class="join-message">You've been invited to join this focus group</p>

        <form method="POST" action="?/joinGroup" use:enhance={() => {
            isJoining = true;
            return async ({ result }) => {
                isJoining = false;
            };
        }} class="join-form">
            <button type="submit" class="btn-join" disabled={isJoining}>
                {isJoining ? 'Joining…' : 'Join group'}
            </button>
        </form>

        <a href="/groups" class="btn-decline">Skip for now</a>
    </div>
</main>

<style>
    .join-container {
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 100vh;
        background: #F5F0E8;
        padding: 20px;
    }

    .join-card {
        background: #FDFBF7;
        border-radius: 16px;
        padding: 40px 32px;
        max-width: 400px;
        width: 100%;
        text-align: center;
        border: 1px solid rgba(37, 35, 31, 0.08);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
    }

    .join-icon {
        width: 40px;
        height: 40px;
        margin: 0 auto 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 10px;
        background: #EFE9DF;
        color: #5E554A;
    }

    .join-title {
        font-family: var(--font-serif);
        font-size: 28px;
        font-weight: 400;
        color: #25231F;
        margin: 0 0 12px 0;
    }

    .join-message {
        font-size: 16px;
        color: #5E554A;
        margin: 0 0 32px 0;
    }

    .join-form {
        margin-bottom: 12px;
    }

    .btn-join {
        width: 100%;
        padding: 12px;
        background: #25231F;
        color: white;
        border: none;
        border-radius: 8px;
        font-size: 15px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .btn-join:hover:not(:disabled) {
        background: #365744;
    }

    .btn-join:active:not(:disabled) {
        transform: scale(0.98);
    }

    .btn-join:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }

    .btn-decline {
        display: inline-block;
        padding: 8px 16px;
        color: #5E554A;
        text-decoration: none;
        border-radius: 8px;
        font-weight: 500;
        font-size: 14px;
        transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .btn-decline:hover {
        background: #EFE9DF;
    }
</style>
