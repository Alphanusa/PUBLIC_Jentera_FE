<script lang="ts">
	import type { HTMLSelectAttributes } from 'svelte/elements';

	type Props = Omit<HTMLSelectAttributes, 'value'> & {
		label: string;
		hint?: string;
		/** Keep the label for screen readers only, as in the audit filters. */
		bare?: boolean;
		value: string;
		options: { value: string; label: string }[];
	};
	let { label, hint, bare = false, value = $bindable(), options, ...rest }: Props = $props();
	const id = $props.id();
</script>

<div class="field">
	{#if !bare}<label for={id}>{label}</label>{/if}
	<select {id} bind:value aria-label={bare ? label : undefined} {...rest}>
		{#each options as option (option.value)}
			<option value={option.value}>{option.label}</option>
		{/each}
	</select>
	{#if hint}<span class="caption">{hint}</span>{/if}
</div>

<style>
	.field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
	label { font: 600 12px/1.4 var(--font-sans); }
	select {
		height: var(--control-md);
		width: 100%;
		padding: 0 11px;
		border: 1px solid var(--border);
		background: var(--surface);
	}
</style>
