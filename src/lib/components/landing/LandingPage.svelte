<script lang="ts">
    import {
        ArrowRight,
        Apple,
        Check,
        ChevronDown,
        Chrome,
        CalendarDays,
        MonitorSmartphone,
        ShieldCheck,
        Gem
    } from 'lucide-svelte';
    import SessionPreview from './SessionPreview.svelte';

    let openFaq = $state<number | null>(0);

    // The three-step core loop.
    const capabilities = [
        {
            key: 'capture',
            title: 'Write it down fast',
            copy: 'No folders and no setup. Type what is on your mind from your phone, the web or Chrome, and Resin keeps it until you are ready.',
            img: '/img/landing/capture.jpg',
            alt: 'A stream running through a mountain forest',
            chips: ['A project I keep avoiding', 'Text Maya back', 'Finally start the essay']
        },
        {
            key: 'plan',
            title: 'Break it into small steps',
            copy: 'Resin turns your note into a few easy steps, guesses how long each one takes, and fits them around what is already on your calendar.',
            img: '/img/landing/plan.jpg',
            alt: 'A mountain stream over rocks',
            chips: ['Read the notes · 12 min', 'Write the intro · 25 min', 'Check it over · 15 min']
        },
        {
            key: 'focus',
            title: 'Block distractions and start',
            copy: 'Start in one tap. The step you are on stays on screen while the apps and sites that pull you away are blocked on your phone and in your browser. When you are done, they come back.',
            img: '/img/landing/focus.jpg',
            alt: 'Pine trees with a mountain peak behind them',
            chips: ['Instagram · blocked', 'Reddit · blocked', 'YouTube · blocked']
        }
    ];

    // Secondary features: compact, no photos.
    const showcase = [
        { icon: MonitorSmartphone, title: 'The same on every device', copy: 'Notes, plans and focus sessions match on your iPhone, the web and Chrome.' },
        { icon: CalendarDays, title: 'Plans that fit your day', copy: 'Steps go into the gaps between the meetings already on your calendar.' },
        { icon: ShieldCheck, title: 'Blocking, not willpower', copy: 'Distracting apps are blocked with Apple Screen Time, and sites with the Chrome add-on.' },
        { icon: Gem, title: 'See what you got done', copy: 'Each finished session becomes a stone or a fossil, so the work you did stays in view.' }
    ];

    const faqs = [
        ['Is Resin just another to-do list?', 'No. Most to-do lists want a clear task. Resin helps with the fuzzy stuff you keep putting off. It helps you pick the first small step and make time to do it.'],
        ['What does Resin block?', 'On iPhone, Resin uses Apple Screen Time to block the apps you pick. The Chrome add-on blocks the websites you pick while you are focusing.'],
        ['Can I use Resin without AI?', 'Yes. Notes, calendars, focus timers, and blocking all work without AI. The AI plan is just an extra option if you want it.'],
        ['Do my devices stay in sync?', 'Yes. Your notes, plans, and focus stay the same across your phone, the web, and Chrome.']
    ];
</script>

<svelte:head>
    <meta name="description" content="Resin helps overloaded minds turn vague intentions into realistic next actions—and protect the attention needed to begin." />
    <meta property="og:title" content="Resin — Follow through on what matters" />
    <meta property="og:description" content="Capture the thought, make a realistic plan, and protect the time to begin." />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://noteresin.com/" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="canonical" href="https://noteresin.com/" />
</svelte:head>

<main class="landing-shell">
    <!-- HERO: full-bleed scene, headline on the darkened left, live session rising from the bottom edge -->
    <section class="hero">
        <div class="hero-media" aria-hidden="true">
            <img class="hero-bg" src="/img/landing/hero.jpg" alt="" aria-hidden="true" fetchpriority="high" />
            <div class="hero-scrim"></div>
        </div>
        <div class="hero-inner animate-fade-in">
            <h1>You know what matters<br /><span>Now start it</span></h1>
            <p class="hero-lede">Got something you keep meaning to do? Resin turns it into small steps, finds time for it in your day, and blocks distractions so you can start.</p>
            <div class="hero-actions">
                <a class="btn btn-primary" href="/login?mode=start&next=/">Make my first plan <ArrowRight size={18} strokeWidth={1.75} /></a>
                <a class="btn btn-ghost" href="https://testflight.apple.com/join/yV53qa1z" target="_blank" rel="noopener noreferrer"><Apple size={18} strokeWidth={1.75} /> Join the iPhone beta</a>
            </div>
            <p class="hero-note"><Check size={14} strokeWidth={2} /> Unlimited local planning on iPhone <span></span> No card required</p>
        </div>
        <div class="hero-preview animate-fade-in">
            <SessionPreview />
        </div>
    </section>

    <!-- CAPABILITIES: the three-step core loop -->
    <section class="cap-section">
        <div class="cap-head">
            <h2>Stop putting it off and start it</h2>
            <p class="cap-sub">Three steps for busy, messy days: write it down, break it into steps, and block distractions so you can begin.</p>
        </div>
        <div class="cap-stack">
            {#each capabilities as cap, i}
                <article class="cap-card">
                    <div class="cap-copy">
                        <span class="cap-num">{i + 1}</span>
                        <h3>{cap.title}</h3>
                        <p>{cap.copy}</p>
                        <div class="cap-chips">{#each cap.chips as chip}<span>{chip}</span>{/each}</div>
                    </div>
                    <div class="cap-media"><img src={cap.img} alt={cap.alt} loading="lazy" width="1100" height="820" /></div>
                </article>
            {/each}
        </div>
    </section>

    <!-- SHOWCASE: compact list of what else Resin does -->
    <section class="showcase-section">
        <div class="showcase-head">
            <h2>A few more things Resin does</h2>
            <p>Small pieces that make it easier to start and to finish.</p>
        </div>
        <div class="showcase-grid">
            {#each showcase as card}
                {@const Icon = card.icon}
                <article class="showcase-item">
                    <Icon size={18} strokeWidth={1.5} />
                    <h3>{card.title}</h3>
                    <p>{card.copy}</p>
                </article>
            {/each}
        </div>
        <div class="platform-strip">
            <span><Apple size={16} strokeWidth={1.5} /> iPhone</span>
            <span><Chrome size={16} strokeWidth={1.5} /> Chrome</span>
            <span><CalendarDays size={16} strokeWidth={1.5} /> Calendar</span>
            <span><ShieldCheck size={16} strokeWidth={1.5} /> Screen Time</span>
        </div>
    </section>

    <!-- FAQ -->
    <section class="faq-section">
        <div class="faq-head">
            <h2>Before you begin</h2>
        </div>
        <div class="faq-list">
            {#each faqs as faq, index}
                <div class="faq-item">
                    <button onclick={() => openFaq = openFaq === index ? null : index} aria-expanded={openFaq === index} aria-controls={`faq-answer-${index}`}>
                        <span>{faq[0]}</span><ChevronDown size={18} strokeWidth={1.5} class={openFaq === index ? 'faq-icon open' : 'faq-icon'} />
                    </button>
                    {#if openFaq === index}<p id={`faq-answer-${index}`}>{faq[1]}</p>{/if}
                </div>
            {/each}
        </div>
    </section>

    <!-- FINAL CTA -->
    <section class="final-cta">
        <div class="final-inner">
            <h2>Carry less and start one thing</h2>
            <div class="hero-actions">
                <a class="btn btn-primary" href="/login?mode=start&next=/">Make my first plan <ArrowRight size={18} strokeWidth={1.75} /></a>
                <a class="btn btn-secondary" href="https://testflight.apple.com/join/yV53qa1z" target="_blank" rel="noopener noreferrer"><Apple size={18} strokeWidth={1.75} /> Join the iPhone beta</a>
            </div>
            <p class="final-note">Unlimited local planning on iPhone · No card required · AI optional</p>
        </div>
    </section>
</main>

<style>
    .landing-shell { --ink:#25231f; --secondary:#5e554a; --muted:#7b7266; --line:rgba(37,35,31,.08); --amber:#c98042; --forest:#365744; --bg:#f5f0e8; --paper:#fdfbf7; --raised:#efe9df; --ease:cubic-bezier(0.22,1,0.36,1); --gutter:max(24px,calc((100vw - 1180px)/2)); color:var(--ink); background:var(--bg); overflow-x:clip; font-family:'DM Sans',system-ui,sans-serif; -webkit-font-smoothing:antialiased; }
    .landing-shell :global(*) { box-sizing:border-box; }
    h1,h2,h3,p { margin:0; }
    h1,h2 { font-family:'DM Serif Display',ui-serif,serif; font-weight:400; letter-spacing:-.02em; line-height:1.04; }
    h3 { font-weight:500; letter-spacing:0; }
    .btn { min-height:48px; padding:0 20px; border-radius:10px; display:inline-flex; align-items:center; justify-content:center; gap:8px; text-decoration:none; font-size:15px; font-weight:500; transition:background-color .15s var(--ease), border-color .15s var(--ease), transform .15s var(--ease); }
    .btn:active { transform:scale(.98); }
    .btn-primary { color:#fff; background:var(--ink); }.btn-primary:hover { background:var(--forest); }
    .btn-ghost { color:#fff; background:rgba(20,18,14,.28); border:1px solid rgba(255,255,255,.4); }.btn-ghost:hover { background:rgba(20,18,14,.44); }
    .btn-secondary { color:var(--ink); background:var(--paper); border:1px solid rgba(37,35,31,.14); }.btn-secondary:hover { background:var(--raised); }

    /* HERO */
    .hero { position:relative; padding:160px var(--gutter) 0; }
    .hero-media { position:absolute; inset:0 0 200px 0; overflow:hidden; background:#2a2c24; }
    .hero-bg { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
    /* Neutral scrim: darkens the left third and the top so the copy reads without text shadows. */
    .hero-scrim { position:absolute; inset:0; background:linear-gradient(90deg, rgba(18,18,14,.72) 0%, rgba(18,18,14,.52) 38%, rgba(18,18,14,.12) 70%, rgba(18,18,14,0) 100%), linear-gradient(180deg, rgba(18,18,14,.24) 0%, rgba(18,18,14,0) 28%); }
    .hero-inner { position:relative; max-width:880px; }
    .hero h1 { color:#fff; font-size:clamp(44px,6vw,80px); }.hero h1 span { color:#f0c79a; }
    .hero-lede { max-width:34rem; margin-top:24px; color:rgba(255,255,255,.88); font-size:clamp(16px,1.4vw,19px); line-height:1.55; }
    .hero-actions { display:flex; flex-wrap:wrap; gap:12px; margin-top:32px; }
    .hero-note { margin-top:20px; display:flex; flex-wrap:wrap; align-items:center; gap:4px 8px; color:rgba(255,255,255,.76); font-size:13px; }.hero-note span { width:4px; height:4px; border-radius:50%; background:rgba(255,255,255,.5); }
    .hero-preview { position:relative; max-width:1180px; margin:80px auto 0; animation-delay:.08s; }

    /* CAPABILITIES */
    .cap-section { padding:128px var(--gutter) 96px; }
    .cap-head { max-width:640px; }.cap-head h2 { font-size:clamp(36px,4.4vw,56px); }.cap-sub { margin-top:20px; color:var(--secondary); font-size:17px; line-height:1.6; }
    .cap-stack { margin-top:48px; display:grid; gap:16px; }
    .cap-card { border:1px solid var(--line); border-radius:16px; overflow:hidden; display:grid; grid-template-columns:1.2fr .8fr; min-height:320px; background:var(--paper); }
    .cap-copy { padding:clamp(32px,4vw,56px); display:flex; flex-direction:column; justify-content:center; }
    .cap-num { color:var(--muted); font-size:13px; font-variant-numeric:tabular-nums; }
    .cap-card h3 { margin-top:12px; font-family:'DM Serif Display',ui-serif,serif; font-weight:400; font-size:clamp(28px,2.8vw,36px); line-height:1.1; letter-spacing:-.01em; }
    .cap-card .cap-copy p { margin-top:16px; max-width:48ch; color:var(--secondary); font-size:15px; line-height:1.65; }
    .cap-chips { margin-top:24px; display:flex; flex-wrap:wrap; gap:8px; }.cap-chips span { padding:4px 8px; border-radius:6px; color:var(--secondary); background:var(--raised); font-size:13px; }
    .cap-media { position:relative; overflow:hidden; }.cap-media img { width:100%; height:100%; object-fit:cover; display:block; }

    /* SHOWCASE */
    .showcase-section { padding:96px var(--gutter); border-top:1px solid var(--line); }
    .showcase-head { max-width:760px; }.showcase-head h2 { font-size:clamp(36px,4.4vw,56px); }.showcase-head p { margin-top:16px; color:var(--secondary); font-size:17px; line-height:1.6; }
    .showcase-grid { margin-top:48px; display:grid; grid-template-columns:repeat(4,1fr); gap:32px; }
    .showcase-item { padding-top:20px; border-top:1px solid rgba(37,35,31,.14); }
    .showcase-item :global(svg) { color:var(--secondary); }
    .showcase-item h3 { margin-top:16px; font-size:17px; }
    .showcase-item p { margin-top:8px; color:var(--secondary); font-size:14px; line-height:1.6; }
    .platform-strip { margin-top:48px; padding-top:24px; border-top:1px solid var(--line); display:flex; flex-wrap:wrap; gap:32px; }.platform-strip span { display:flex; align-items:center; gap:8px; font-size:14px; font-weight:500; color:var(--secondary); }

    /* FAQ */
    .faq-section { padding:96px var(--gutter); border-top:1px solid var(--line); display:grid; grid-template-columns:.7fr 1.3fr; gap:64px; }
    .faq-head h2 { font-size:clamp(36px,4vw,48px); }
    .faq-list { border-top:1px solid rgba(37,35,31,.14); }.faq-item { border-bottom:1px solid rgba(37,35,31,.14); }
    .faq-item button { width:100%; min-height:72px; padding:20px 0; border:0; display:flex; align-items:center; justify-content:space-between; gap:20px; color:var(--ink); background:transparent; text-align:left; cursor:pointer; font-size:17px; font-weight:500; }
    :global(.faq-icon) { color:var(--muted); transition:transform .18s cubic-bezier(0.22,1,0.36,1); flex-shrink:0; }:global(.faq-icon.open) { transform:rotate(180deg); }
    .faq-item > p { max-width:680px; padding:0 40px 24px 0; color:var(--secondary); font-size:15px; line-height:1.65; }

    /* FINAL CTA */
    .final-cta { padding:128px 24px; border-top:1px solid var(--line); background:var(--raised); text-align:center; }
    .final-cta h2 { font-size:clamp(40px,5vw,64px); }
    .final-cta .hero-actions { justify-content:center; }
    .final-note { margin-top:20px; color:var(--muted); font-size:13px; }

    @media(max-width:900px) {
        .cap-card { grid-template-columns:1fr; min-height:0; }
        .cap-media { height:200px; order:-1; }
        .faq-section { grid-template-columns:1fr; gap:32px; }
        .showcase-grid { grid-template-columns:repeat(2,1fr); }
    }
    @media(max-width:560px) {
        .hero { padding-top:112px; }
        .hero-media { bottom:160px; }
        .hero-scrim { background:linear-gradient(180deg, rgba(18,18,14,.5) 0%, rgba(18,18,14,.62) 60%, rgba(18,18,14,.4) 100%); }
        .hero-note { font-size:12px; }
        .hero-preview { margin-top:48px; }
        .cap-section { padding:96px var(--gutter) 64px; }
        .showcase-section,.faq-section { padding:64px var(--gutter); }
        .final-cta { padding:80px 24px; }
        .showcase-grid { grid-template-columns:1fr; gap:24px; }
        .hero-actions { flex-direction:column; }.btn { width:100%; }
    }
</style>
