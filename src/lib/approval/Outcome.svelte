<script lang="ts">
	import type { Approval } from '#lib/api/client.ts';
	import Status from '#lib/ui/Status.svelte';

	let { approval }: { approval: Approval } = $props();
	const by = $derived(approval.decided_by ? ` oleh ${approval.decided_by.name}` : '');
</script>

{#if approval.status === 'approved'}
	<Status tone="success" icon="check">{approval.rule_id ? 'Diizinkan oleh izin permanen' : `Diizinkan${by}`}</Status>
{:else if approval.status === 'denied'}
	<Status tone="danger" icon="close">Ditolak{by}</Status>
{:else if approval.status === 'cancelled'}
	<Status tone="neutral" icon="close">Dibatalkan oleh peminta</Status>
{:else}
	<Status tone="neutral" icon="schedule">Kedaluwarsa, tidak dijalankan</Status>
{/if}
