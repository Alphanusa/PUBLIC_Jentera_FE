<script lang="ts">
	import { untrack } from 'svelte';
	import Terminal from '#lib/terminal/Terminal.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Select from '#lib/ui/Select.svelte';
	import { clock, type Cast } from './cast';

	let { cast, label }: { cast: Cast; label: string } = $props();

	let screen = $state.raw<ReturnType<typeof Terminal>>();
	let playing = $state(true);
	let position = $state(0);
	let speed = $state('1');
	/** The first event that is not on the screen yet. */
	let next = 0;
	const speeds = ['0.5', '1', '2', '4', '8'].map((value) => ({ value, label: `${value.replace('.', ',')}x` }));

	/** Shows everything up to `to`. Nothing typed by the replay can leave: this screen has no server. */
	function show(to: number) {
		let output = '';
		const flush = () => {
			if (output) screen?.write(output, true);
			output = '';
		};
		for (; next < cast.events.length && cast.events[next].at <= to; next++) {
			const event = cast.events[next];
			if ('output' in event) output += event.output;
			else {
				flush();
				screen?.resize(event.size);
			}
		}
		flush();
		position = to;
	}

	function seek(to: number) {
		if (to < position) {
			screen?.reset();
			screen?.resize(cast.size);
			next = 0;
		}
		show(to);
	}

	$effect(() => {
		if (screen) untrack(() => { screen?.resize(cast.size); show(0); });
	});

	$effect(() => {
		if (!playing || !screen) return;
		let last = performance.now();
		let frame = requestAnimationFrame(function step(time) {
			const to = Math.min(cast.duration, position + (Math.max(0, time - last) / 1000) * Number(speed));
			last = time;
			show(to);
			if (to >= cast.duration) playing = false;
			else frame = requestAnimationFrame(step);
		});
		return () => cancelAnimationFrame(frame);
	});

	function toggle() {
		if (!playing && position >= cast.duration) seek(0);
		playing = !playing;
	}
</script>

<Terminal bind:this={screen} canType={false} {label} oninput={() => {}} onresize={() => {}} />
<div class="controls">
	<Button kind="primary" icon={playing ? 'pause' : 'play_arrow'} onclick={toggle}>{playing ? 'Jeda' : 'Putar'}</Button>
	<input
		type="range"
		min="0"
		max={cast.duration}
		step="0.1"
		aria-label="Posisi rekaman"
		aria-valuetext="{clock(position)} dari {clock(cast.duration)}"
		bind:value={() => position, (to) => seek(to)}
	/>
	<span class="mono">{clock(position)} / {clock(cast.duration)}</span>
	<div class="speed"><Select bare label="Kecepatan" options={speeds} bind:value={speed} /></div>
</div>

<style>
	.controls { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); padding: var(--space-3) var(--space-4); border-top: 1px solid var(--border); background: var(--surface); }
	input { flex: 1 1 160px; accent-color: var(--brand); }
	.speed { width: 80px; }
</style>
