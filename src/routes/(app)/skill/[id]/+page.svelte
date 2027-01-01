<script lang="ts">
	import { page } from '$app/state';
	import SkillEditor from '#lib/skills/SkillEditor.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import { user } from '#lib/user.svelte.ts';

	const id = $derived(page.params.id ?? '');
</script>

<div class="page">
	{#if !user.can('mcp:manage')}
		<Alert tone="warning" title="Akunmu tidak punya izin mengatur skill">Izin yang dibutuhkan: mcp:manage.</Alert>
	{:else}
		{#key id}<SkillEditor id={id === 'baru' ? undefined : id} />{/key}
	{/if}
</div>
