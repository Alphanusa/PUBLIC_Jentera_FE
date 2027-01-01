<script lang="ts">
	type Props = { label: string; checked: boolean; disabled?: boolean };
	let { label, checked = $bindable(), disabled = false }: Props = $props();
</script>

<label>
	<input type="checkbox" role="switch" bind:checked {disabled} />
	{label}
</label>

<style>
	label { display: inline-flex; align-items: center; gap: var(--space-2); cursor: pointer; }
	input {
		appearance: none;
		flex: none;
		width: 36px;
		height: 20px;
		border: 1px solid var(--border);
		background: linear-gradient(var(--text-secondary) 0 0) 1px 50% / 16px 16px no-repeat var(--border);
		cursor: inherit;
	}
	input:checked {
		border-color: var(--brand);
		background: linear-gradient(var(--brand-on) 0 0) 17px 50% / 16px 16px no-repeat var(--brand);
	}
	label:has(:disabled) { opacity: 0.5; cursor: not-allowed; }
</style>
