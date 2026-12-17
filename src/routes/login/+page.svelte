<script lang="ts">
    import { Apple, Check, LockKeyhole } from 'lucide-svelte';
    import { page } from '$app/stores';

    export let form;
    $: next = $page.url.searchParams.get('next') ?? '/';
    $: isStarting = $page.url.searchParams.get('mode') === 'start';

    const steps = [
        { number: '1', label: 'Capture', copy: 'Write the messy thought' },
        { number: '2', label: 'Plan', copy: 'See a clear next move' },
        { number: '3', label: 'Protect', copy: 'Start with fewer distractions' }
    ];
</script>

<svelte:head>
    <title>{isStarting ? 'Start free' : 'Sign in'} | Resin</title>
    <meta name="description" content="Start Resin free or sign back in. Turn one messy intention into a realistic next action and a protected start." />
</svelte:head>

<main class="login-page">
    <section class="login-story">
        <a class="story-brand" href="/" aria-label="Resin home"><img src="/logo.png" alt=""><span>Resin</span></a>
        <div class="story-copy">
            <p class="story-kicker">The follow-through system</p>
            <h1>Turn what you mean to do into what you actually start</h1>
            <p>Shape one messy intention into a realistic next action, then protect the attention needed to begin.</p>
            <div class="journey" aria-label="How Resin works">
                {#each steps as step}
                    <div class="journey-step">
                        <span>{step.number}</span>
                        <div><strong>{step.label}</strong><small>{step.copy}</small></div>
                    </div>
                {/each}
            </div>
        </div>
    </section>

    <section class="login-panel">
        <div class="login-card">
            <a class="mobile-brand" href="/"><img src="/logo.png" alt=""><span>Resin</span></a>
            <span class="login-kicker">{isStarting ? 'Start free' : 'Welcome back'}</span>
            <h2>{isStarting ? 'Start the thing that matters' : 'Pick up where you left off'}</h2>
            <p class="login-copy">Create an account or sign in with one secure tap.</p>
            {#if $page.url.searchParams.get('error')}<p class="notice error" role="alert">That sign-in link expired or could not be completed. Please try again.</p>{/if}
            {#if $page.url.searchParams.get('deleted')}<p class="notice success" role="status">Your Resin account has been deleted. You can start fresh whenever you are ready.</p>{/if}
            <div class="auth-actions">
                <form method="POST" action="?/signInWithApple"><input type="hidden" name="next" value={next}><button class="apple-button"><Apple size={18} strokeWidth={1.75}/> Continue with Apple</button></form>
                <form method="POST" action="?/signInWithGoogle"><input type="hidden" name="next" value={next}><button class="google-button"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg> Continue with Google</button></form>
            </div>
            <div class="trust-list">
                <span><Check size={16} strokeWidth={1.75}/> No password to remember</span>
                <span><Check size={16} strokeWidth={1.75}/> No credit card</span>
                <span><LockKeyhole size={16} strokeWidth={1.5}/> Calendar access comes later, only if you connect it</span>
            </div>
            {#if form?.error}<p class="notice error" role="alert">{form.error}</p>{/if}
            <p class="legal">By continuing, you agree to Resin’s <a href="/terms">Terms</a> and acknowledge the <a href="/privacy">Privacy Policy</a>.</p>
            <a class="back-link" href="/">Back to home</a>
        </div>
    </section>
</main>

<style>
    .login-page{--ink:#25231f;--secondary:#5e554a;--muted:#7b7266;--line:rgba(37,35,31,.08);--paper:#fdfbf7;--raised:#efe9df;--forest:#365744;--ease:cubic-bezier(0.22,1,0.36,1);min-height:100vh!important;padding:0!important;display:grid;grid-template-columns:1.08fr .92fr;background:#f5f0e8;color:var(--ink)}
    .login-page h1,.login-page h2,.login-page p{margin:0}
    .login-story{min-height:100vh;padding:32px max(40px,calc((100vw - 1160px)/2));padding-right:max(40px,7vw);display:flex;flex-direction:column;color:#fff;background:var(--forest)}
    .story-brand,.mobile-brand{display:flex;align-items:center;gap:12px;color:inherit;text-decoration:none}
    .story-brand img,.mobile-brand img{display:block;width:36px;height:36px;border-radius:10px}
    .story-brand span,.mobile-brand span{font-family:'DM Serif Display',ui-serif,serif;font-size:20px;font-weight:400}
    .story-copy{max-width:640px;margin:auto 0}
    .story-kicker{color:rgba(255,255,255,.7);font-size:14px}
    .story-copy h1{margin-top:16px;color:#fff!important;font-size:clamp(44px,4.4vw,64px);line-height:1.04}
    .story-copy>p{max-width:36rem;margin-top:24px;color:rgba(255,255,255,.8);font-size:17px;line-height:1.6}
    .journey{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:32px}
    .journey-step{min-width:0;padding:16px;border:1px solid rgba(255,255,255,.14);border-radius:12px;display:flex;flex-direction:column;gap:12px}
    .journey-step>span{color:rgba(255,255,255,.6);font-size:14px;font-variant-numeric:tabular-nums}
    .journey-step div{min-width:0}
    .journey-step strong,.journey-step small{display:block}
    .journey-step strong{font-size:15px;font-weight:500}
    .journey-step small{margin-top:4px;color:rgba(255,255,255,.7);font-size:13px;line-height:1.4}
        .login-panel{min-height:100vh;padding:96px 32px 48px;display:grid;place-items:center}
    .login-card{width:min(100%,420px)}
    .mobile-brand{display:none;color:var(--ink)}
    .login-kicker{color:var(--secondary);font-size:14px}
    .login-card h2{margin-top:8px;font-family:'DM Serif Display',ui-serif,serif;font-weight:400;font-size:36px;line-height:1.06;letter-spacing:-.02em}
    .login-copy{margin-top:12px!important;color:var(--secondary);font-size:15px}
    .auth-actions{display:grid;gap:8px;margin-top:28px}
    .auth-actions button{width:100%;min-height:48px;border-radius:10px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:15px;font-weight:500;cursor:pointer;transition:background-color .15s var(--ease),transform .15s var(--ease)}
    .auth-actions button:active{transform:scale(.98)}
    .apple-button{border:0;color:#fff;background:var(--ink)}.apple-button:hover{background:#000}
    .google-button{border:1px solid rgba(37,35,31,.14);color:var(--ink);background:var(--paper)}.google-button:hover{background:var(--raised)}
    .trust-list{margin-top:16px;padding:16px;border:1px solid var(--line);border-radius:12px;display:grid;gap:8px;color:var(--secondary);background:var(--paper);font-size:14px}
    .trust-list span{display:flex;align-items:center;gap:8px}
    .trust-list :global(svg){color:var(--forest);flex:none}
    .legal{margin-top:20px!important;color:var(--muted);text-align:center;font-size:13px;line-height:1.55}
    .legal a{color:var(--forest)}
    .back-link{display:block;margin-top:20px;color:var(--secondary);text-align:center;text-decoration:none;font-size:14px}
    .back-link:hover{color:var(--ink);text-decoration:underline;text-underline-offset:4px}
    .notice{margin-top:16px!important;padding:12px;border-radius:10px;font-size:14px;line-height:1.5}
    .notice.error{color:#9a3d33;background:#f5e2de}
    .notice.success{color:var(--forest);background:#e2ebe3}
    @media(max-width:850px){.login-page{grid-template-columns:1fr}.login-story{display:none}.login-panel{padding:64px 20px 44px}.mobile-brand{display:flex;margin-bottom:48px}.login-card h2{font-size:36px}}
    @media(max-width:430px){.login-panel{place-items:start center}.mobile-brand{margin-bottom:40px}.login-card h2{font-size:32px}}
</style>
