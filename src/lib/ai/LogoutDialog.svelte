<script lang="ts">
	import { api, call, type AIAccount } from '#lib/api/client.ts';
	import { accountName } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Select from '#lib/ui/Select.svelte';

	let { account, onclose }: { account: AIAccount; onclose: () => void } = $props();
	const options = $derived(
		account.servers.filter((s) => s.status === 'logged_in').map((s) => ({ value: s.server.id, label: s.server.name }))
	);
	let server = $state((() => options[0]?.value ?? '')());

	async function logout() {
		const params = { path: { id: account.id } };
		live.put.account((await call(api.POST('/v1/ai/accounts/{id}/logout', { params, body: { server_id: server } }))).data);
	}
</script>

<ActionDialog title="Keluarkan {accountName(account)}?" label="Keluarkan" icon="logout" danger onconfirm={logout} {onclose}>
	<Select label="Dari server" {options} bind:value={server} />
	<p class="muted">Login, token, dan API key akun ini di server itu dihapus. Akunnya di penyedia tidak berubah.</p>
</ActionDialog>
