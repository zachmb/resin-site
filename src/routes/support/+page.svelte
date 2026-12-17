<script lang="ts">
    import { ArrowRight, ChevronDown, Chrome, CircleUserRound, CreditCard, LockKeyhole, Mail, Smartphone } from 'lucide-svelte';
    const topics=[
        {icon:Smartphone,title:'iPhone app',copy:'Screen Time, focus sessions, notes, and calendar.'},
        {icon:Chrome,title:'Chrome extension',copy:'Site access, blocking, sync, and block lists.'},
        {icon:CreditCard,title:'Billing and Pro',copy:'Trials, renewals, and getting your purchase back.'},
        {icon:CircleUserRound,title:'Account and data',copy:'Sign-in, syncing, privacy, and deleting your account.'}
    ];
    const answers=[
        ['Why does Resin ask for Screen Time access?','Apple makes apps ask before they can block other apps. The apps you pick stay on your phone — Resin never sees your app list or your Screen Time history.'],
        ['Why does Chrome ask for site access?','The add-on needs your OK once so it can block the sites you picked while you focus. It never reads your pages, forms, cookies, passwords, typing, or history. If you say no, focus still works — it just will not block sites in the browser.'],
        ['Why does Chrome say protection needs setup?','Usually it means site access is off, Pro is not active, or the browser has not caught up yet. Open the popup, tap Retry sync, and Resin will turn on, keep checking, or tell you the one thing to fix.'],
        ['How do I manage or cancel Pro?','Apple handles Pro. Open iPhone Settings → your name → Subscriptions to change or cancel it.'],
        ['Can I delete my account?','Yes. Go to Account → Privacy and tap Delete Account. That will not cancel your Apple subscription, so cancel Pro in iPhone Settings too. Cannot get into the app? Email support@noteresin.com.']
    ];
</script>

<svelte:head><title>Support | Resin</title><meta name="description" content="Get help with Resin — the iPhone app, web app, and Chrome extension."/></svelte:head>
<main class="support-page">
    <header class="animate-fade-in"><h1>How can we help?</h1><p>Pick a topic below, or email a real person on our team.</p><a href="mailto:support@noteresin.com?subject=Resin%20support"><Mail size={16} strokeWidth={1.75}/> Email support</a><small>We usually reply within two business days.</small></header>
    <section class="topic-grid">{#each topics as topic}{@const Icon = topic.icon}<article><Icon size={18} strokeWidth={1.5}/><h2>{topic.title}</h2><p>{topic.copy}</p><a href="mailto:support@noteresin.com?subject=Resin%20support%20-%20{encodeURIComponent(topic.title)}">Ask about this <ArrowRight size={14} strokeWidth={1.75}/></a></article>{/each}</section>
    <section class="quick-help"><div><h2>A few things worth knowing</h2></div><div class="answers">{#each answers as a}<details><summary><span>{a[0]}</span><ChevronDown size={18} strokeWidth={1.5}/></summary><p>{a[1]}</p></details>{/each}</div></section>
    <section class="support-trust"><LockKeyhole size={20} strokeWidth={1.5}/><div><h2>Have a privacy or security question?</h2><p>We will never ask for your password, Apple ID, Google password, or the contents of your notes.</p></div><a href="/privacy">Read the privacy policy</a></section>
</main>
<style>
    .support-page{--ink:#25231f;--secondary:#5e554a;--muted:#7b7266;--line:rgba(37,35,31,.08);--paper:#fdfbf7;--raised:#efe9df;--forest:#365744;--ease:cubic-bezier(0.22,1,0.36,1);padding:160px max(24px,calc((100vw - 1080px)/2)) 96px!important;color:var(--ink)}
    .support-page h1,.support-page h2{margin:0;letter-spacing:-.01em}
    .support-page p{margin:0}
    .support-page h1,.quick-help h2{font-family:'DM Serif Display',ui-serif,serif!important;font-weight:400!important;letter-spacing:-.02em}
    .support-page>header{text-align:center}
    .support-page h1{font-size:clamp(44px,5.6vw,72px);line-height:1.04}
    .support-page>header>p{margin-top:16px;color:var(--secondary);font-size:17px}
    .support-page>header>a{min-height:48px;margin-top:24px;padding:0 20px;border-radius:10px;display:inline-flex;align-items:center;gap:8px;color:#fff;background:var(--ink);text-decoration:none;font-size:15px;font-weight:500;transition:background-color .15s var(--ease),transform .15s var(--ease)}
    .support-page>header>a:hover{background:var(--forest)}.support-page>header>a:active{transform:scale(.98)}
    .support-page>header>small{display:block;margin-top:12px;color:var(--muted);font-size:13px}
    .topic-grid{margin-top:64px;display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
    .topic-grid article{padding:24px;border:1px solid var(--line);border-radius:12px;background:var(--paper);display:flex;flex-direction:column}
    .topic-grid article>:global(svg){color:var(--secondary)}
    .topic-grid h2{margin-top:20px;font-size:17px;font-weight:500}
    .topic-grid p{margin-top:8px;margin-bottom:20px;color:var(--secondary);font-size:14px;line-height:1.55}
    .topic-grid a{margin-top:auto;display:inline-flex;align-items:center;gap:8px;color:var(--forest);text-decoration:none;font-size:14px;font-weight:500}
    .topic-grid a:hover{text-decoration:underline;text-underline-offset:4px}
    .quick-help{margin-top:96px;display:grid;grid-template-columns:.6fr 1.4fr;gap:64px}
    .quick-help h2{font-size:clamp(32px,3.6vw,44px);line-height:1.06}
    .answers{border-top:1px solid rgba(37,35,31,.14)}
    .answers details{border-bottom:1px solid rgba(37,35,31,.14)}
    .answers summary{min-height:64px;padding:20px 0;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:20px;list-style:none;font-size:17px;font-weight:500}
    .answers summary::-webkit-details-marker{display:none}
    .answers summary :global(svg){flex:none;color:var(--muted);transition:transform .18s var(--ease)}
    .answers details[open] summary :global(svg){transform:rotate(180deg)}
    .answers p{padding:0 40px 24px 0;color:var(--secondary);font-size:15px;line-height:1.65}
    .support-trust{margin-top:96px;padding:32px;border-radius:16px;display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:20px;color:#fff;background:var(--forest)}
    .support-trust>:global(svg){color:rgba(255,255,255,.76)}
    .support-trust h2{font-size:20px;font-weight:500}
    .support-trust p{margin-top:4px;color:rgba(255,255,255,.76);font-size:14px}
    .support-trust a{min-height:44px;padding:0 16px;border-radius:10px;display:flex;align-items:center;color:var(--ink);background:var(--paper);text-decoration:none;font-size:14px;font-weight:500;transition:background-color .15s var(--ease)}
    .support-trust a:hover{background:var(--raised)}
    @media(max-width:800px){.topic-grid{grid-template-columns:1fr 1fr}.quick-help{grid-template-columns:1fr;gap:32px}.support-trust{grid-template-columns:auto 1fr}.support-trust a{grid-column:2;justify-self:start}}
    @media(max-width:520px){.support-page{padding:112px 16px 64px!important}.topic-grid{grid-template-columns:1fr}.support-trust{padding:24px}}
</style>
