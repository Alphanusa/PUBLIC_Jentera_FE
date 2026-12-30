<script lang="ts" generics="T extends string">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Icon from './Icon.svelte';
	import type { IconName } from './icons';

	type Props = Omit<HTMLInputAttributes, 'value'> & {
		icon?: IconName;
		label: string;
		detail?: string;
		value: T;
		/** The picked value, shared by every choice with the same `name`. */
		group: T | undefined;
	};
	let { icon, label, detail, value, group = $bindable(), ...rest }: Props = $props();
</script>

<label>
	{#if icon}<Icon name={icon} />{/if}
	<span><strong>{label}</strong>{#if detail}<span class="caption">{detail}</span>{/if}</span>
	<input type="radio" {value} bind:group {...rest} />
</label>

<style>
	label {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 64px;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		cursor: pointer;
	}
	label:has(:checked) { border-color: var(--brand); background: var(--brand-subtle); }
	label:has(:checked) :global(svg) { fill: var(--brand); }
	label:has(:disabled) { opacity: 0.6; cursor: not-allowed; }
	label > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	strong, .caption { display: block; }
	strong { font-weight: 500; }
	input { flex: none; width: 16px; height: 16px; accent-color: var(--brand); }
</style>
