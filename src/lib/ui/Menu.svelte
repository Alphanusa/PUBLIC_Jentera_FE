<script lang="ts">
	import Icon from './Icon.svelte';
	import type { IconName } from './icons';

	export type Item = { label: string; icon: IconName; danger?: boolean; onclick: () => void };
	/** `label` names what the menu acts on, for people who cannot see where the button is. */
	let { label, items }: { label: string; items: Item[] } = $props();
	const id = $props.id();
	let menu: HTMLElement;
	let button: HTMLButtonElement;

	// The popover sits in the top layer, so a scrolling table cannot cut it off.
	function place(event: ToggleEvent) {
		if (event.newState !== 'open') return;
		const { right, bottom, top } = button.getBoundingClientRect();
		const height = items.length * 40 + 2;
		menu.style.right = `${Math.max(8, innerWidth - right)}px`;
		menu.style.top = `${bottom + height > innerHeight ? Math.max(8, top - height) : bottom}px`;
	}
</script>

<button bind:this={button} class="open" type="button" popovertarget={id} aria-label="Tindakan untuk {label}" title="Tindakan">
	<Icon name="more_vert" size={20} />
</button>
<div {id} bind:this={menu} popover onbeforetoggle={place}>
	{#each items as item (item.label)}
		<button type="button" class={{ danger: item.danger }} onclick={() => { menu.hidePopover(); item.onclick(); }}>
			<Icon name={item.icon} />{item.label}
		</button>
	{/each}
</div>

<style>
	.open { display: inline-grid; place-items: center; width: var(--control-md); height: var(--control-md); border: 0; background: none; color: var(--text-secondary); cursor: pointer; }
	button:hover { background: var(--hover); }
	[popover] { inset: auto; margin: 0; padding: 0; border: 1px solid var(--border); background: var(--surface); color: var(--text); }
	[popover] button { display: flex; align-items: center; gap: var(--space-3); width: 100%; min-width: 180px; height: 40px; padding: 0 var(--space-4); border: 0; background: none; text-align: left; font-weight: 500; cursor: pointer; }
	[popover] button:hover { background: var(--hover); }
	[popover] .danger { color: var(--danger); }
</style>
