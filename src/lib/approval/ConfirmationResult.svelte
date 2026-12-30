<script lang="ts">
	import { page } from '$app/state';
	import Alert from '#lib/ui/Alert.svelte';
	import { confirmationResults } from './approve';

	/** Shows the result of a confirmation in Logto, which arrives in the address. */
	let { success }: { success: string } = $props();
	const result = $derived(page.url.searchParams.get('confirmation'));
</script>

{#if result === 'ok'}
	<Alert tone="info" title={success} />
{:else if result}
	<Alert tone="danger" title={confirmationResults[result] ?? 'Verifikasi gagal. Coba lagi.'} />
{/if}
