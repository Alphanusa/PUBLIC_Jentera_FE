<script lang="ts">
	let { label, value }: { label: string; value: string } = $props();
</script>

<div>
	<dt class="caption">{label}</dt>
	<dd class="mono">{value}</dd>
</div>

<style>
	div { display: flex; flex-direction: column; gap: var(--space-1); min-width: 0; }
	dd { overflow-wrap: anywhere; }
</style>
