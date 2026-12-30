<script lang="ts">
	import Icon from './Icon.svelte';
</script>

<span class="brand"><span class="mark"><Icon name="hub" size={22} /></span>Jentera</span>

<style>
	.brand { display: inline-flex; align-items: center; gap: var(--space-3); font: 600 20px/1.35 var(--font-sans); color: var(--text); }
	.mark { display: grid; place-items: center; width: 32px; height: 32px; color: var(--brand); border: 1px solid var(--brand); background: var(--brand-subtle); }
</style>
