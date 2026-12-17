<script lang="ts">
	import { ChevronDown, Ban, RefreshCw, Activity, Lock, ShieldCheck, Smartphone, SlidersHorizontal, Target, ArrowRight } from 'lucide-svelte';

	const features = [
		{ icon: Ban, title: 'Blocks sites while you focus', copy: 'When you start a focus session, the sites you picked get blocked in Chrome.' },
		{ icon: RefreshCw, title: 'Syncs on its own', copy: 'Start a session in Resin and Chrome starts blocking automatically. You set it up once.' },
		{ icon: Activity, title: 'Shows if it is working', copy: 'See at a glance whether this browser is protected, needs setup, or is catching up.' }
	];

	const steps = [
		['Add it to Chrome', 'Get Resin Shield from the Chrome Web Store. Sign in with the same email as your Resin Pro account.'],
		['Pick what to block', 'Add the sites that distract you most — like social media, videos, or news.'],
		['Start focusing', 'Begin a session in Resin. The sites you picked get blocked right away.'],
		['Check it is on', 'The little popup shows if this browser is protected, needs setup, or is catching up.']
	];

	const why = [
		{ icon: Lock, title: 'Private by default', copy: 'Resin blocks your configured distractions during focus sessions. It never stores the pages you visit, forms, passwords, or history.' },
		{ icon: Activity, title: 'Always shows its status', copy: 'The popup tells you if blocking is on: Protected, Waiting, Needs setup, or Catching up.' },
		{ icon: ShieldCheck, title: 'Blocks inside Chrome', copy: 'Chrome itself blocks the sites during your session, so a bored click cannot pull you away.' },
		{ icon: Smartphone, title: 'Works with your phone', copy: 'Block sites on your laptop while you use Resin on your phone. One setup, both places.' },
		{ icon: SlidersHorizontal, title: 'Starts with a default list', copy: 'Comes with common distractions already picked. Change them anytime.' },
		{ icon: Target, title: 'Different rules when you need them', copy: 'Block more for deep work, less for light tasks.' }
	];

	const faqs = [
		['Can I turn it off during a session?', 'Yes. Chrome always lets you turn off extensions or take away site access. Resin just shows you when that happens — the popup says Needs setup or Catching up, and you can turn it back on anytime.'],
		['Does it work on any website?', 'Yes. You can block any site. It comes with common ones ready to go — YouTube, Reddit, Twitter, Facebook, TikTok, Instagram, and news. Add your own anytime.'],
		['What about apps, not websites?', 'This blocks websites. To block apps on your phone (like the YouTube app), use focus mode in the Resin iPhone app. They work together.'],
		['Can I block just one page on a site?', 'Not yet. Right now Resin blocks a whole site, which is simpler and easier to trust while you focus. If you need a site for work, take it off your block list before you start.'],
		['Does it cost anything?', 'The iPhone app is free. The web app and Chrome blocking come with Resin Pro, which you buy in the iPhone app.']
	];
</script>

<svelte:head>
	<title>Resin Web Shield - Chrome Extension | Resin</title>
</svelte:head>

<main class="ext-page">
	<div class="ext-inner">
		<header class="ext-hero animate-fade-in">
			<div class="ext-logo"><img src="/resinext-logo.png" alt="Resin Web Shield" width="48" height="48" /></div>
			<h1>Resin Shield</h1>
			<p>Turn your iPhone focus sessions into website blocking on your laptop. The sites that distract you get blocked in Chrome while you work.</p>
		</header>

		<div class="feature-grid">
			{#each features as f}
				{@const Icon = f.icon}
				<div class="feature">
					<Icon size={18} strokeWidth={1.5} />
					<h3>{f.title}</h3>
					<p>{f.copy}</p>
				</div>
			{/each}
		</div>

		<section class="ext-block">
			<h2>How it works</h2>
			<ol class="steps">
				{#each steps as step, i}
					<li>
						<span class="step-num">{i + 1}</span>
						<div>
							<h3>{step[0]}</h3>
							<p>{step[1]}</p>
						</div>
					</li>
				{/each}
			</ol>
		</section>

		<section class="ext-block">
			<h2>The details</h2>
			<div class="details-grid">
				{#each why as w}
					{@const Icon = w.icon}
					<div class="detail">
						<h3><Icon size={18} strokeWidth={1.5} />{w.title}</h3>
						<p>{w.copy}</p>
					</div>
				{/each}
			</div>
		</section>

		<section class="ext-block">
			<h2>Common questions</h2>
			<div class="faq-list">
				{#each faqs as faq}
					<details>
						<summary><span>{faq[0]}</span><ChevronDown size={18} strokeWidth={1.5} /></summary>
						<p>{faq[1]}</p>
					</details>
				{/each}
			</div>
		</section>

		<section class="ext-cta">
			<h2>Ready for Resin on your laptop?</h2>
			<p>Add Resin Shield to Chrome, then go Pro in the iPhone app to keep your plans and blocking in sync everywhere.</p>
			<p class="cta-status">Resin Shield is in review on the Chrome Web Store</p>
			<div class="cta-actions">
				<!-- TODO(launch): once the Chrome Web Store listing is approved, set the
				     real store URL (https://chromewebstore.google.com/detail/<EXTENSION_ID>)
				     and change the label to "Add to Chrome". -->
				<a class="cta-primary" href="mailto:support@noteresin.com?subject=Notify%20me%20when%20Resin%20Web%20Shield%20is%20live">
					Email me when it's live
					<ArrowRight size={18} strokeWidth={1.75} />
				</a>
				<a class="cta-link" href="/">Back to home</a>
			</div>
		</section>
	</div>
</main>

<style>
	.ext-page { --ink:#25231f; --secondary:#5e554a; --muted:#7b7266; --line:rgba(37,35,31,.08); --paper:#fdfbf7; --raised:#efe9df; --forest:#365744; --ease:cubic-bezier(0.22,1,0.36,1); padding:144px 24px 96px!important; color:var(--ink); }
	.ext-page h1,.ext-page h2,.ext-page h3,.ext-page p { margin:0; }
	.ext-page h1,.ext-page h2 { font-family:'DM Serif Display',ui-serif,serif!important; font-weight:400; letter-spacing:-.02em; line-height:1.06; }
	.ext-page h3 { font-weight:500; letter-spacing:0; }
	.ext-inner { max-width:1024px; margin:0 auto; }
	.ext-hero { text-align:center; }
	.ext-logo { width:80px; height:80px; margin:0 auto 24px; border-radius:16px; display:grid; place-items:center; background:var(--ink); }
	.ext-logo img { display:block; width:48px; height:48px; object-fit:contain; }
	.ext-hero h1 { font-size:clamp(44px,5.6vw,72px); }
	.ext-hero p { max-width:36rem; margin:20px auto 0; color:var(--secondary); font-size:18px; line-height:1.6; }
	.feature-grid { margin-top:64px; display:grid; grid-template-columns:repeat(3,1fr); gap:16px; }
	.feature { padding:24px; border:1px solid var(--line); border-radius:12px; background:var(--paper); }
	.feature :global(svg) { color:var(--secondary); }
	.feature h3 { margin-top:20px; font-size:17px; }
	.feature p { margin-top:8px; color:var(--secondary); font-size:14px; line-height:1.6; }
	.ext-block { margin-top:96px; }
	.ext-block h2 { font-size:clamp(32px,3.6vw,44px); text-align:center; }
	.steps { max-width:720px; margin:40px auto 0; padding:0; list-style:none; border-top:1px solid rgba(37,35,31,.14); }
	.steps li { padding:24px 0; border-bottom:1px solid rgba(37,35,31,.14); display:grid; grid-template-columns:40px 1fr; gap:16px; }
	.step-num { color:var(--muted); font-size:17px; font-variant-numeric:tabular-nums; line-height:1.4; }
	.steps h3 { font-size:17px; line-height:1.4; }
	.steps p { margin-top:4px; color:var(--secondary); font-size:15px; line-height:1.6; }
	.details-grid { margin-top:40px; padding:40px; border:1px solid var(--line); border-radius:16px; background:var(--paper); display:grid; grid-template-columns:1fr 1fr; gap:32px 40px; }
	.detail h3 { display:flex; align-items:center; gap:12px; font-size:17px; }
	.detail h3 :global(svg) { flex:none; color:var(--secondary); }
	.detail p { margin-top:8px; padding-left:30px; color:var(--secondary); font-size:15px; line-height:1.6; }
	.faq-list { max-width:720px; margin:40px auto 0; border-top:1px solid rgba(37,35,31,.14); }
	.faq-list details { border-bottom:1px solid rgba(37,35,31,.14); }
	.faq-list summary { min-height:64px; padding:20px 0; display:flex; align-items:center; justify-content:space-between; gap:20px; cursor:pointer; list-style:none; font-size:17px; font-weight:500; }
	.faq-list summary :global(svg) { flex:none; color:var(--muted); transition:transform .18s var(--ease); }
	.faq-list details[open] summary :global(svg) { transform:rotate(180deg); }
	.faq-list p { padding:0 40px 24px 0; color:var(--secondary); font-size:15px; line-height:1.65; }
	:global(.ext-page details summary::-webkit-details-marker) { display:none; }
	.ext-cta { margin-top:96px; padding:56px 40px; border:1px solid var(--line); border-radius:16px; background:var(--raised); text-align:center; }
	.ext-cta h2 { font-size:clamp(32px,3.6vw,44px); }
	.ext-cta > p { max-width:36rem; margin:16px auto 0; color:var(--secondary); font-size:17px; line-height:1.6; }
	.ext-cta > p.cta-status { margin-top:24px; color:var(--muted); font-size:14px; }
	.cta-actions { margin-top:16px; display:flex; flex-wrap:wrap; align-items:center; justify-content:center; gap:24px; }
	.cta-primary { min-height:48px; padding:0 20px; border-radius:10px; display:inline-flex; align-items:center; gap:8px; color:#fff; background:var(--ink); text-decoration:none; font-size:15px; font-weight:500; transition:background-color .15s var(--ease), transform .15s var(--ease); }
	.cta-primary:hover { background:var(--forest); }.cta-primary:active { transform:scale(.98); }
	.cta-link { color:var(--secondary); text-decoration:none; font-size:15px; font-weight:500; transition:color .15s var(--ease); }
	.cta-link:hover { color:var(--ink); text-decoration:underline; text-underline-offset:4px; }
	@media(max-width:760px) {
		.ext-page { padding:112px 16px 64px!important; }
		.feature-grid,.details-grid { grid-template-columns:1fr; }
		.details-grid { padding:24px; gap:24px; }
		.ext-block,.ext-cta { margin-top:64px; }
		.ext-cta { padding:40px 20px; }
		.cta-actions { flex-direction:column; gap:16px; }
	}
</style>
