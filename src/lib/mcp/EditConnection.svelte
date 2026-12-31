<script lang="ts">
	import { api, call, type Connection } from '#lib/api/client.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Field from '#lib/ui/Field.svelte';
	import AccessFields from './AccessFields.svelte';
	import { accessProblem, fromAccess, toAccess } from './access';

	type Props = { connection: Connection; onsaved: (connection: Connection) => void; onclose: () => void };
	let { connection, onsaved, onclose }: Props = $props();
	let form = $state((() => fromAccess(connection.access))());
	let label = $state((() => connection.label)());
	const problem = $derived(label.trim() ? accessProblem(form) : 'Nama wajib diisi');

	async function save() {
		const params = { path: { id: connection.id } };
		const body = { label: label.trim(), access: toAccess(form) };
		onsaved((await call(api.PATCH('/v1/connections/{id}', { params, body }))).data);
	}
</script>

<ActionDialog title="Izin {connection.label}" label="Simpan" icon="check" disabled={!!problem} onconfirm={save} {onclose}>
	<Field label="Nama" maxlength={100} bind:value={label} />
	<AccessFields bind:form app={connection.label} owner={connection.owner.id} />
	{#if problem}<p class="caption" role="status">{problem}</p>{/if}
	<p class="caption">Berlaku di permintaan AI berikutnya. Sesi yang sudah berjalan tidak dihentikan.</p>
</ActionDialog>
