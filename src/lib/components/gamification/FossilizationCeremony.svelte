<script lang="ts">
	import { onMount } from 'svelte';

	export let isVisible = false;
	export let celebrationLevel: 'standard' | 'bonus' | 'rare' = 'standard';
	export let stonesEarned: number = 0;
	export let streakCount: number = 0;
	export let message: string = '';

	const celebrationConfig = {
		standard: { duration: 2000, title: 'Session complete' },
		bonus: { duration: 3000, title: 'Session complete, bonus earned' },
		rare: { duration: 4000, title: 'Session complete, rare stone' }
	};

	const config = celebrationConfig[celebrationLevel];

	function playHaptic() {
		if ('vibrate' in navigator) {
			navigator.vibrate([50, 30, 50, 30, 100]);
		}
	}

	onMount(() => {
		if (isVisible) {
			playHaptic();

			// Auto-hide after duration
			setTimeout(() => {
				isVisible = false;
			}, config.duration);
		}
	});
</script>

{#if isVisible}
	<div id="fossilization-container" class="ceremony" style="--duration: {config.duration}ms">
		<div class="panel">
			<!-- The earned stone: polished amber with depth, a fossil set inside -->
			<div class="stone" class:stone-rare={celebrationLevel === 'rare'} aria-hidden="true">
				<svg class="inclusion" viewBox="0 0 40 40" fill="none">
					<path
						d="M20 20c0-1.7 1.3-3 3-3s3 1.3 3 3-1.6 4.5-5 4.5-6-2.7-6-6 3.1-7.5 8-7.5 9 3.8 9 9"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
					/>
				</svg>
			</div>

			<div class="title">{config.title}</div>
			<div class="stones">+{stonesEarned} stones</div>
			{#if streakCount > 1}
				<div class="streak">{streakCount}-day streak</div>
			{/if}
			{#if message}
				<div class="message">{message}</div>
			{/if}
		</div>
	</div>
{/if}

<style>
	.ceremony {
		position: fixed;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		pointer-events: none;
		z-index: var(--z-ceremony, 200);
		background: rgba(245, 240, 232, 0.6);
		animation: ceremony-fade var(--duration) cubic-bezier(0.22, 1, 0.36, 1) forwards;
	}

	@keyframes ceremony-fade {
		0% { opacity: 0; }
		12% { opacity: 1; }
		85% { opacity: 1; }
		100% { opacity: 0; }
	}

	.panel {
		display: flex;
		flex-direction: column;
		align-items: center;
		min-width: 280px;
		max-width: 360px;
		padding: 32px;
		border-radius: 20px;
		border: 1px solid rgba(37, 35, 31, 0.08);
		background: #fdfbf7;
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.06);
		text-align: center;
		animation: panel-rise 400ms cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	@keyframes panel-rise {
		from { transform: translateY(8px); }
		to { transform: translateY(0); }
	}

	.stone {
		position: relative;
		width: 88px;
		height: 78px;
		margin-bottom: 24px;
		display: grid;
		place-items: center;
		color: rgba(92, 52, 20, 0.55);
		border-radius: 46% 54% 48% 52% / 56% 50% 50% 44%;
		background:
			radial-gradient(ellipse 36% 26% at 34% 26%, rgba(255, 244, 222, 0.8), rgba(255, 244, 222, 0) 70%),
			radial-gradient(ellipse 70% 60% at 62% 72%, #8e5222, rgba(142, 82, 34, 0) 75%),
			radial-gradient(circle at 45% 45%, #e3a25e, #c98042 55%, #a0622c 100%);
		box-shadow:
			inset 0 -8px 12px rgba(90, 50, 18, 0.35),
			inset 0 2px 3px rgba(255, 240, 214, 0.5),
			0 10px 20px rgba(0, 0, 0, 0.12);
		animation: stone-settle 500ms cubic-bezier(0.22, 1, 0.36, 1) 80ms both;
	}

	.stone-rare {
		width: 104px;
		height: 92px;
	}

	.inclusion {
		width: 44%;
		height: 44%;
	}

	@keyframes stone-settle {
		from { opacity: 0; transform: translateY(8px) scale(0.96); }
		to { opacity: 1; transform: translateY(0) scale(1); }
	}

	.title {
		font-family: var(--font-serif);
		font-size: 24px;
		font-weight: 400;
		line-height: 1.2;
		color: #25231f;
	}

	.stones {
		margin-top: 8px;
		font-size: 16px;
		font-weight: 500;
		color: #9a5f2b;
		font-variant-numeric: tabular-nums;
	}

	.streak {
		margin-top: 4px;
		font-size: 14px;
		color: #5e554a;
		font-variant-numeric: tabular-nums;
	}

	.message {
		margin-top: 12px;
		font-size: 14px;
		line-height: 20px;
		color: #5e554a;
	}

	@media (prefers-reduced-motion: reduce) {
		.panel,
		.stone {
			animation: none;
		}
	}
</style>
