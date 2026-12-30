<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { live } from '#lib/live.svelte.ts';
	import SessionView from '#lib/session/SessionView.svelte';
	import { tabs } from '#lib/session/tabs.svelte.ts';

	const id = $derived(page.params.id!);
	// Untracked, or closing this tab would open it again before the page changes.
	$effect(() => {
		const opened = id;
		untrack(() => tabs.open(opened));
	});
</script>

<svelte:head><title>{live.sessions.get(id)?.name ?? 'Sesi'} · Jentera</title></svelte:head>

{#key id}
	<SessionView {id} />
{/key}
