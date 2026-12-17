<script lang="ts">
    import { Check, Lock, ShieldCheck } from 'lucide-svelte';

    // A still frame of a live focus session, built from the same example plan the page
    // describes below (read the notes, write the intro, check it over: 52 minutes).
    const total = 52 * 60;
    const left = 32 * 60 + 14;
    const progress = (total - left) / total;

    const size = 224;
    const r = 96;
    const c = size / 2;
    const circumference = 2 * Math.PI * r;
    const angle = -Math.PI / 2 + progress * 2 * Math.PI;
    const tipX = c + r * Math.cos(angle);
    const tipY = c + r * Math.sin(angle);

    const steps = [
        { title: 'Read the notes', time: '12 min', state: 'done' },
        { title: 'Write the intro', time: '25 min', state: 'now' },
        { title: 'Check it over', time: '15 min', state: 'next' }
    ];
</script>

<div class="window" aria-label="Resin during a focus session" role="img">
    <div class="window-bar">
        <span class="bar-brand"><img src="/logo.png" alt="" width="20" height="20" />Focus</span>
        <span class="bar-meta">Ends at 3:30 pm</span>
    </div>

    <div class="window-body">
        <div class="ring-col">
            <svg class="session-ring" viewBox="0 0 {size} {size}" width={size} height={size} aria-hidden="true">
                <circle cx={c} cy={c} r={r} class="track" />
                <circle cx={c} cy={c} r={r - 16} class="inner" />
                <circle
                    cx={c}
                    cy={c}
                    r={r}
                    class="arc"
                    stroke-dasharray="{circumference * progress} {circumference}"
                    transform="rotate(-90 {c} {c})"
                />
                <!-- The signature: a solid amber drop at the tip of a live session -->
                <path
                    class="drop"
                    transform="translate({tipX - 9} {tipY - 14}) scale(1.3)"
                    d="M7 0C7 0 0 8.2 0 13a7 7 0 0 0 14 0C14 8.2 7 0 7 0Z"
                />
            </svg>
            <div class="ring-label">
                <strong>32:14</strong>
                <span>left</span>
            </div>
        </div>

        <div class="plan-col">
            <p class="plan-title">Start the essay</p>
            <p class="plan-meta">3 steps · 52 min</p>
            <ol class="plan-steps">
                {#each steps as step}
                    <li class={step.state}>
                        <span class="mark">
                            {#if step.state === 'done'}<Check size={14} strokeWidth={2} />{/if}
                        </span>
                        <span class="step-title">{step.title}</span>
                        <span class="step-time">{step.state === 'now' ? 'Now' : step.time}</span>
                    </li>
                {/each}
            </ol>
            <p class="plan-status"><ShieldCheck size={16} strokeWidth={1.5} /> Blocking on iPhone and in Chrome</p>
        </div>

        <div class="block-col">
            <div class="blocked">
                <div class="address"><Lock size={12} strokeWidth={1.75} /> youtube.com</div>
                <div class="blocked-body">
                    <p class="blocked-title">youtube.com is blocked until 3:30 pm</p>
                    <p class="blocked-copy">You are on Write the intro. It comes back when the session ends.</p>
                </div>
            </div>
            <ul class="also">
                <li><span>instagram.com</span><span>Blocked</span></li>
                <li><span>reddit.com</span><span>Blocked</span></li>
            </ul>
        </div>
    </div>
</div>

<style>
    .window { --ink:#25231f; --secondary:#5e554a; --muted:#7b7266; --line:rgba(37,35,31,.08); --paper:#fdfbf7; --raised:#efe9df; --amber:#c98042; --amber-ink:#9a5f2b; --forest:#365744; width:100%; border:1px solid rgba(37,35,31,.1); border-radius:16px; overflow:hidden; color:var(--ink); background:var(--paper); box-shadow:0 1px 2px rgba(0,0,0,.05), 0 24px 64px rgba(20,18,14,.18); font-family:'DM Sans',system-ui,sans-serif; }
    .window p, .window ol, .window ul { margin:0; padding:0; list-style:none; }
    .window-bar { height:48px; padding:0 20px; border-bottom:1px solid var(--line); display:flex; align-items:center; justify-content:space-between; }
    .bar-brand { display:flex; align-items:center; gap:8px; font-size:14px; font-weight:500; }
    .bar-brand img { display:block; border-radius:6px; }
    .bar-meta { color:var(--muted); font-size:13px; font-variant-numeric:tabular-nums; }

    .window-body { padding:32px; display:grid; grid-template-columns:auto minmax(0,1fr) minmax(0,300px); gap:40px; align-items:center; }

    .ring-col { position:relative; width:224px; height:224px; }
    .session-ring { display:block; }
    .track { fill:none; stroke:var(--raised); stroke-width:12; }
    .inner { fill:none; stroke:var(--line); stroke-width:1; }
    .arc { fill:none; stroke:var(--amber); stroke-width:12; stroke-linecap:round; }
    .drop { fill:var(--amber); stroke:var(--paper); stroke-width:1.5; }
    .ring-label { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; }
    .ring-label strong { font-size:44px; line-height:1; font-weight:500; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
    .ring-label span { color:var(--muted); font-size:13px; }

    .plan-title { font-size:20px; font-weight:500; line-height:1.3; }
    .plan-meta { margin-top:4px; color:var(--muted); font-size:13px; font-variant-numeric:tabular-nums; }
    .plan-steps { margin-top:16px; display:grid; gap:4px; }
    .plan-steps li { min-height:40px; padding:0 12px; border-radius:8px; display:grid; grid-template-columns:20px 1fr auto; align-items:center; gap:12px; font-size:14px; }
    .plan-steps .mark { width:20px; height:20px; border-radius:50%; display:grid; place-items:center; border:1px solid var(--line); }
    .plan-steps .done .mark { border-color:transparent; color:#fff; background:var(--forest); }
    .plan-steps .done .step-title { color:var(--muted); }
    .plan-steps .now { background:var(--raised); }
    .plan-steps .now .mark { border:2px solid var(--ink); }
    .plan-steps .step-time { color:var(--muted); font-size:13px; font-variant-numeric:tabular-nums; }
    .plan-steps .now .step-time { color:var(--amber-ink); font-weight:500; }
    .plan-status { margin-top:16px; padding-left:12px; display:flex; align-items:center; gap:8px; color:var(--secondary); font-size:13px; }
    .plan-status :global(svg) { color:var(--forest); flex:none; }

    .blocked { border:1px solid var(--line); border-radius:12px; overflow:hidden; background:var(--paper); }
    .address { height:36px; padding:0 12px; display:flex; align-items:center; gap:8px; color:var(--muted); background:var(--raised); font-size:12px; }
    .blocked-body { padding:20px 16px; }
    .blocked-title { font-size:15px; font-weight:500; line-height:1.35; }
    .blocked-copy { margin-top:8px; color:var(--secondary); font-size:13px; line-height:1.5; }
    .also { margin-top:12px !important; display:grid; gap:0; }
    .also li { min-height:32px; padding:0 4px; border-top:1px solid var(--line); display:flex; align-items:center; justify-content:space-between; color:var(--secondary); font-size:13px; }
    .also li span:last-child { color:var(--muted); font-size:12px; }

    @media (max-width: 1020px) {
        .window-body { grid-template-columns:auto minmax(0,1fr); }
        .block-col { grid-column:1 / -1; }
        .also { display:none; }
    }
    @media (max-width: 640px) {
        .window-bar { padding:0 16px; }
        .window-body { padding:20px 16px 16px; grid-template-columns:1fr; gap:20px; justify-items:center; }
        .ring-col { width:176px; height:176px; }
        .session-ring { width:176px; height:176px; }
        .ring-label strong { font-size:36px; }
        .plan-col, .block-col { width:100%; }
        .plan-col { text-align:left; }
        .plan-steps li:last-child { display:none; }
        .plan-status { display:none; }
    }
</style>
