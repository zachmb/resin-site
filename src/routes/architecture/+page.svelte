<script lang="ts">
    import { Layout, Smartphone, RefreshCw, Brain, Calendar, Cloud, FileText, ListChecks, CalendarCheck, LockKeyhole, ShieldCheck } from "lucide-svelte";

    const steps = [
        { icon: FileText, title: 'You write it down', desc: 'Type the thing on your mind. No structure needed.' },
        { icon: Brain, title: 'Resin makes a plan', desc: 'It breaks your note into a few small steps and guesses how long each one takes.' },
        { icon: CalendarCheck, title: 'It finds time', desc: 'The steps get added to your day, around what is already there.' },
        { icon: ShieldCheck, title: 'You focus', desc: 'Start a session and distracting apps and sites get blocked until you are done.' }
    ];

    const stack = [
        { icon: Smartphone, name: 'iPhone app', desc: 'Built with SwiftUI. Uses Apple Screen Time to block apps.' },
        { icon: Layout, name: 'Web app', desc: 'Fast and calm. The same plans and focus as your phone.' },
        { icon: RefreshCw, name: 'Sync', desc: 'Your notes, plans, and focus stay the same on every device.' },
        { icon: Brain, name: 'AI planning', desc: 'Turns your note into steps — on your phone, or on a secure server for web and Chrome.' },
        { icon: Calendar, name: 'Calendar', desc: 'Adds your steps to Google Calendar and Apple Calendar.' },
        { icon: Cloud, name: 'Works offline', desc: 'Loads right away from a local copy, then syncs in the background.' }
    ];
</script>

<svelte:head><title>How Resin works | Resin</title></svelte:head>

<main class="arch-page">
    <div class="arch-inner">
        <section class="arch-hero animate-fade-in">
            <h1>What's under the hood</h1>
            <p class="lede">A quick look at how Resin turns a messy thought into a plan you actually start, and how we keep your stuff private.</p>
        </section>

        <section class="arch-section">
            <div class="section-head"><h2>How a note becomes done</h2><p class="sub">Four simple steps</p></div>
            <div class="steps-grid">
                {#each steps as step, i}
                    {@const Icon = step.icon}
                    <div class="arch-card">
                        <div class="card-top"><Icon size={18} strokeWidth={1.5} /><span class="step-num">{i + 1}</span></div>
                        <h3>{step.title}</h3>
                        <p>{step.desc}</p>
                    </div>
                {/each}
            </div>
        </section>

        <section class="arch-section">
            <div class="section-head"><h2>What Resin is built with</h2><p class="sub">Simple, steady pieces that work together</p></div>
            <div class="stack-grid">
                {#each stack as tech}
                    {@const Icon = tech.icon}
                    <div class="arch-card">
                        <div class="card-top"><Icon size={18} strokeWidth={1.5} /></div>
                        <h3>{tech.name}</h3>
                        <p>{tech.desc}</p>
                    </div>
                {/each}
            </div>
        </section>

        <section class="privacy-block">
            <LockKeyhole size={20} strokeWidth={1.5} />
            <h2>Your privacy comes first</h2>
            <p>Your iOS Screen Time selections stay on your device. If you enable sync, Resin stores the notes, focus timing, and Chrome blocklist domains needed to keep your devices in agreement. Resin never stores the pages you visit, form data, passwords, or browsing history.</p>
            <a href="/privacy">Read the privacy policy</a>
        </section>
    </div>
</main>

<style>
    .arch-page{--ink:#25231f;--secondary:#5e554a;--muted:#7b7266;--line:rgba(37,35,31,.08);--paper:#fdfbf7;--raised:#efe9df;--forest:#365744;min-height:100vh;padding:160px 24px 128px!important;color:var(--ink)}
    .arch-page h1,.arch-page h2,.arch-page h3,.arch-page p{margin:0}
    .arch-page h1,.arch-page h2{font-family:'DM Serif Display',ui-serif,serif!important;font-weight:400;letter-spacing:-.02em;line-height:1.06}
    .arch-inner{max-width:1024px;margin:0 auto}
    .arch-hero{text-align:center}
    .arch-page h1{font-size:clamp(44px,5.6vw,72px)}
    .arch-page .lede{max-width:36rem;margin:24px auto 0;color:var(--secondary);font-size:18px;line-height:1.6}
    .arch-section{margin-top:112px}
    .section-head{text-align:center}
    .arch-page h2{font-size:clamp(32px,3.6vw,44px)}
    .arch-page .sub{margin-top:12px;color:var(--muted);font-size:15px}
    .steps-grid{margin-top:40px;display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
    .stack-grid{margin-top:40px;display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
    .arch-card{padding:24px;border:1px solid var(--line);border-radius:12px;background:var(--paper)}
    .card-top{display:flex;align-items:center;justify-content:space-between;color:var(--secondary)}
    .step-num{color:var(--muted);font-size:14px;font-variant-numeric:tabular-nums}
    .arch-card h3{margin-top:20px;font-size:17px;font-weight:500;letter-spacing:0}
    .arch-card p{margin-top:8px;color:var(--secondary);font-size:14px;line-height:1.6}
    .privacy-block{max-width:760px;margin:112px auto 0;padding:56px 40px;border-radius:16px;color:#fff;background:var(--forest);text-align:center}
    .privacy-block > :global(svg){color:rgba(255,255,255,.76)}
    .privacy-block h2{margin-top:16px;color:#fff}
    .privacy-block p{max-width:560px;margin:16px auto 0;color:rgba(255,255,255,.8);font-size:15px;line-height:1.65}
    .privacy-block a{min-height:44px;margin-top:24px;padding:0 16px;border-radius:10px;display:inline-flex;align-items:center;color:var(--ink);background:var(--paper);text-decoration:none;font-size:14px;font-weight:500;transition:background-color .15s cubic-bezier(0.22,1,0.36,1)}
    .privacy-block a:hover{background:var(--raised)}
    @media(max-width:900px){.steps-grid{grid-template-columns:1fr 1fr}.stack-grid{grid-template-columns:1fr 1fr}}
    @media(max-width:560px){.arch-page{padding:112px 16px 80px!important}.steps-grid,.stack-grid{grid-template-columns:1fr}.arch-section{margin-top:80px}.privacy-block{margin-top:80px;padding:40px 24px}}
</style>
