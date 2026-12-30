<script lang="ts" module>
	import type { IconName } from './icons';
	export type Found = { href: string; label: string; detail: string; icon: IconName };
</script>

<script lang="ts">
	import Icon from './Icon.svelte';

	/** Finds one of `items` by its label or detail, and opens it. */
	let { label, items }: { label: string; items: Found[] } = $props();

	let query = $state('');
	let root = $state<HTMLElement>();
	const found = $derived.by(() => {
		const words = query.toLowerCase().split(/\s+/).filter(Boolean);
		if (!words.length) return [];
		return items.filter((item) => words.every((word) => `${item.label} ${item.detail}`.toLowerCase().includes(word))).slice(0, 8);
	});

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') return void (query = '');
		const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
		if (!step || !root) return;
		event.preventDefault();
		const stops = [...root.querySelectorAll<HTMLElement>('input, a')];
		stops[Math.min(stops.length - 1, Math.max(0, stops.indexOf(document.activeElement as HTMLElement) + step))]?.focus();
	}
	function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		root?.querySelector('a')?.click();
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form
	role="search"
	bind:this={root}
	{onkeydown}
	{onsubmit}
	onfocusout={(event) => { if (!root?.contains(event.relatedTarget as Node | null)) query = ''; }}
>
	<Icon name="search" />
	<input type="search" aria-label={label} placeholder={label} autocomplete="off" spellcheck="false" bind:value={query} />
	{#if query.trim()}
		<ul aria-label="Hasil pencarian">
			{#each found as item (item.href)}
				<li><a href={item.href} onclick={() => (query = '')}><Icon name={item.icon} /><span>{item.label}<small>{item.detail}</small></span></a></li>
			{:else}
				<li class="none" role="status">Tidak ada yang cocok</li>
			{/each}
		</ul>
	{/if}
</form>

<style>
	form { position: relative; display: flex; align-items: center; flex: 0 1 420px; min-width: 0; height: var(--control-md); padding-left: var(--space-3); border: 1px solid var(--border); background: var(--surface); color: var(--text-secondary); }
	form:focus-within { border-color: var(--brand); }
	input { flex: 1; min-width: 0; height: 100%; padding: 0 var(--space-3); border: 0; outline: 0; background: none; color: var(--text); font: inherit; }
	ul { position: absolute; z-index: 2; inset: calc(100% + 4px) 0 auto; margin: 0; padding: var(--space-1) 0; border: 1px solid var(--border); background: var(--surface); list-style: none; }
	a, .none { display: flex; align-items: center; gap: var(--space-3); min-height: 44px; padding: var(--space-1) var(--space-3); color: var(--text); }
	a:hover, a:focus { background: var(--hover); }
	span { min-width: 0; overflow-wrap: anywhere; }
	small { display: block; color: var(--text-secondary); }
	.none { color: var(--text-secondary); }
</style>
