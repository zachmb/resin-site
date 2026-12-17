<script lang="ts">
    import { Apple, Check, Chrome, Globe2 } from 'lucide-svelte';
    const freeFeatures = ['Notes, calendar, and maps on iPhone','Make as many plans as you want','Block apps with Screen Time','Streaks and rewards'];
    const proFeatures = ['Everything in Free','Your plans on every device','Web app and Chrome, in sync','Block websites while you focus','See your full focus history'];
    const comparison = [
        ['Notes and plans','iPhone','Every device'],['Block apps','iPhone','iPhone'],['Block websites','—','Chrome'],['AI plans','As many as you want','Every device'],['Focus history','7 days','All of it']
    ];
</script>

<svelte:head><title>Pricing | Resin</title><meta name="description" content="Resin is free on iPhone. Go Pro for $2.50/month to use it on your laptop and Chrome too, all in sync." /></svelte:head>

<main class="pricing-page">
    <header class="pricing-hero animate-fade-in">
        <h1>Start free and add the rest when you want</h1>
        <p>Everything you need to start is free on your iPhone. Pro adds your laptop and Chrome, all kept in sync.</p>
        <div class="platforms"><span><Apple size={16} strokeWidth={1.5}/> iPhone</span><span><Globe2 size={16} strokeWidth={1.5}/> Web</span><span><Chrome size={16} strokeWidth={1.5}/> Chrome</span></div>
    </header>

    <section class="plans">
        <article>
            <div class="plan-heading"><h2>Free</h2><div class="price"><strong>$0</strong><small>forever</small></div></div>
            <p class="plan-copy">Turn what's on your mind into a plan, then focus, right on your iPhone.</p>
            <ul>{#each freeFeatures as feature}<li><Check size={16} strokeWidth={1.75}/>{feature}</li>{/each}</ul>
            <a class="plan-button secondary" href="https://testflight.apple.com/join/yV53qa1z" target="_blank" rel="noopener noreferrer"><Apple size={16} strokeWidth={1.75}/> Get Resin for iPhone</a>
        </article>
        <article class="pro-plan">
            <div class="plan-heading"><div><h2>Pro</h2><p class="best-fit">Best for phone and laptop</p></div><div class="price"><strong>$2.50</strong><small>a month, billed yearly</small></div></div>
            <p class="annual">$29.99 a year · 7-day free trial</p>
            <p class="plan-copy">Use Resin on your phone, laptop, and Chrome, all in sync.</p>
            <ul>{#each proFeatures as feature}<li><Check size={16} strokeWidth={1.75}/>{feature}</li>{/each}</ul>
            <a class="plan-button primary" href="https://testflight.apple.com/join/yV53qa1z" target="_blank" rel="noopener noreferrer">Start 7-day free trial</a>
            <small class="purchase-note">Apple handles billing. Cancel anytime in iPhone Settings.</small>
        </article>
    </section>

    <section class="comparison">
        <div><h2>One price for all your devices</h2></div>
        <div class="comparison-table" role="table" aria-label="Plan comparison">
            <div class="comparison-row comparison-head" role="row"><span role="columnheader">Feature</span><span role="columnheader">Free</span><span role="columnheader">Pro</span></div>
            {#each comparison as row}<div class="comparison-row" role="row"><span role="cell">{row[0]}</span><span role="cell">{row[1]}</span><span role="cell" class="strong-cell">{row[2]}</span></div>{/each}
        </div>
    </section>

    <section class="pricing-note"><div><h2>Not ready for Pro? Start free</h2><p>Use Resin free on iPhone. No credit card. Add the web and Chrome whenever you want.</p></div><a href="/login?mode=start&next=/">Try it on the web</a></section>
</main>

<style>
    .pricing-page{--ink:#25231f;--secondary:#5e554a;--muted:#7b7266;--line:rgba(37,35,31,.08);--paper:#fdfbf7;--raised:#efe9df;--forest:#365744;--ease:cubic-bezier(0.22,1,0.36,1);padding:160px max(24px,calc((100vw - 1080px)/2)) 96px!important;color:var(--ink)}
    .pricing-page h1,.pricing-page h2{font-family:'DM Serif Display',ui-serif,serif!important;font-weight:400!important;letter-spacing:-.02em;margin:0}
    .pricing-page p{margin:0}
    .pricing-hero{text-align:center}
    .pricing-hero h1{max-width:18ch;margin:0 auto;font-size:clamp(44px,5.6vw,72px);line-height:1.04}
    .pricing-hero>p{max-width:36rem;margin:24px auto 0;color:var(--secondary);font-size:17px;line-height:1.6}
    .platforms{display:flex;justify-content:center;gap:24px;margin-top:24px}
    .platforms span{display:flex;align-items:center;gap:8px;color:var(--secondary);font-size:14px}
    .plans{margin-top:64px;display:grid;grid-template-columns:1fr 1fr;gap:16px}
    .plans article{padding:40px;border:1px solid var(--line);border-radius:16px;background:var(--paper);display:flex;flex-direction:column}
    .plans article.pro-plan{border-color:rgba(37,35,31,.16);box-shadow:0 8px 24px rgba(0,0,0,.06)}
    .best-fit{margin-top:4px!important;color:var(--muted);font-size:13px}
    .plan-heading{display:flex;justify-content:space-between;gap:20px;align-items:flex-start}
    .plan-heading h2{font-size:40px;line-height:1}
    .price{text-align:right}
    .price strong,.price small{display:block}
    .price strong{font-size:32px;font-weight:500;line-height:1;font-variant-numeric:tabular-nums}
    .price small{margin-top:8px;color:var(--muted);font-size:13px}
    .annual{margin-top:12px!important;color:var(--secondary);font-size:13px;font-variant-numeric:tabular-nums}
    .plan-copy{max-width:400px;margin-top:20px!important;color:var(--secondary);font-size:15px;line-height:1.6}
    .plans ul{display:grid;gap:12px;margin:28px 0 32px;list-style:none;padding:0}
    .plans li{display:flex;align-items:center;gap:12px;color:var(--ink);font-size:15px}
    .plans li :global(svg){color:var(--forest);flex-shrink:0}
    .plan-button{margin-top:auto;min-height:48px;border-radius:10px;display:flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;font-size:15px;font-weight:500;transition:background-color .15s var(--ease),transform .15s var(--ease)}
    .plan-button:active{transform:scale(.98)}
    .plan-button.primary{color:#fff;background:var(--ink)}.plan-button.primary:hover{background:var(--forest)}
    .plan-button.secondary{color:var(--ink);border:1px solid rgba(37,35,31,.14);background:var(--paper)}.plan-button.secondary:hover{background:var(--raised)}
    .purchase-note{display:block;margin-top:12px;color:var(--muted);text-align:center;font-size:13px}
    .comparison{margin-top:112px;display:grid;grid-template-columns:.7fr 1.3fr;gap:64px;align-items:start}
    .comparison h2{font-size:clamp(36px,4vw,48px);line-height:1.06}
    .comparison-table{border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--paper)}
    .comparison-row{min-height:56px;padding:0 20px;border-top:1px solid var(--line);display:grid;grid-template-columns:1.5fr .75fr .75fr;gap:12px;align-items:center;color:var(--secondary);font-size:15px}
    .comparison-row:first-child{border:0}
    .comparison-row .strong-cell{color:var(--ink);font-weight:500}
    .comparison-head{min-height:44px;color:var(--secondary);background:var(--raised);font-size:13px;font-weight:500}
    .pricing-note{margin-top:112px;padding:48px;border-radius:16px;display:flex;align-items:center;justify-content:space-between;gap:40px;color:#fff;background:var(--forest)}
    .pricing-note h2{font-size:clamp(28px,3.2vw,40px);line-height:1.08;color:#fff}
    .pricing-note p{max-width:560px;margin-top:12px!important;color:rgba(255,255,255,.76);font-size:15px;line-height:1.6}
    .pricing-note a{flex:none;min-height:44px;padding:0 20px;border-radius:10px;display:flex;align-items:center;color:var(--ink);background:var(--paper);text-decoration:none;font-size:15px;font-weight:500;transition:background-color .15s var(--ease)}
    .pricing-note a:hover{background:var(--raised)}
    @media(max-width:760px){.pricing-page{padding:112px 16px 64px!important}.plans,.comparison{grid-template-columns:1fr}.comparison{gap:32px;margin-top:80px}.pricing-note{align-items:flex-start;flex-direction:column;padding:32px;margin-top:80px}.platforms{flex-wrap:wrap}.plans article{padding:28px}.comparison-row{padding:0 16px;font-size:14px}}
</style>
