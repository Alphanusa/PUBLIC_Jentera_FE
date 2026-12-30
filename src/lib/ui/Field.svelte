<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = Omit<HTMLInputAttributes, 'value'> & {
		label: string;
		hint?: string;
		error?: string;
		value: string;
	};
	let { label, hint, error, value = $bindable(), ...rest }: Props = $props();
	const id = $props.id();
</script>

<div class="field">
	<label for={id}>{label}</label>
	<input {id} bind:value aria-invalid={!!error} aria-describedby="{id}-hint" {...rest} />
	<span id="{id}-hint" class={['caption', { error }]}>{error ?? hint ?? ''}</span>
</div>

<style>
	.field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
	label { font: 600 12px/1.4 var(--font-sans); }
	input {
		height: var(--control-md);
		width: 100%;
		padding: 0 11px;
		border: 1px solid var(--border);
		background: var(--surface);
		font: 400 14px/1.5 var(--font-mono);
	}
	input[aria-invalid='true'] { border-color: var(--danger); }
	.error { color: var(--danger); }
</style>
