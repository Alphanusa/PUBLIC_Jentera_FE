<script lang="ts">
	import { api, call, type AIAccount } from '#lib/api/client.ts';
	import { accountName } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Menu, { type Item } from '#lib/ui/Menu.svelte';
	import { user } from '#lib/user.svelte.ts';
	import AccountDialog from './AccountDialog.svelte';
	import KeyForm from './KeyForm.svelte';
	import LogoutDialog from './LogoutDialog.svelte';
	import ModelsDialog from './ModelsDialog.svelte';

	let { account }: { account: AIAccount } = $props();
	let dialog = $state<'edit' | 'models' | 'key' | 'logout' | 'delete'>();
	const onclose = () => (dialog = undefined);
	const params = $derived({ path: { id: account.id } });

	/** The CLI's own login on that machine: Jentera uses it, but never changes it. */
	const builtin = $derived(account.kind === 'builtin');
	/** Its login is only changed there, and it can go once that computer took it back. */
	const elsewhere = $derived(builtin || account.managed);
	const removable = $derived(account.managed ? !account.servers.length : !builtin);
	const items = $derived<Item[]>([
		{ label: 'Pilih model', icon: 'tune', onclick: () => (dialog = 'models') },
		{ label: 'Ubah profil', icon: 'edit', onclick: () => (dialog = 'edit') },
		...(user.can('settings:manage') && !elsewhere ? [{ label: 'Pasang API key', icon: 'key', onclick: () => (dialog = 'key') } as const] : []),
		...(!elsewhere && account.servers.some((s) => s.status === 'logged_in')
			? [{ label: 'Keluarkan dari server', icon: 'logout', onclick: () => (dialog = 'logout') } as const]
			: []),
		...(removable ? [{ label: 'Hapus', icon: 'delete', danger: true, onclick: () => (dialog = 'delete') } as const] : [])
	]);

	async function remove() {
		const { id } = account;
		await call(api.DELETE('/v1/ai/accounts/{id}', { params }));
		dialog = undefined;
		live.put.removedAccount(id);
	}
</script>

<Menu label={accountName(account)} {items} />
{#if dialog === 'edit'}<AccountDialog {account} {onclose} />
{:else if dialog === 'models'}<ModelsDialog {account} {onclose} />
{:else if dialog === 'key'}<KeyForm {account} {onclose} />
{:else if dialog === 'logout'}<LogoutDialog {account} {onclose} />
{:else if dialog === 'delete'}
	<ActionDialog title="Hapus {accountName(account)}?" label="Hapus profil" icon="delete" danger onconfirm={remove} {onclose}>
		<p class="muted">Profil ini hilang dari Jentera. {account.managed ? 'Login di komputernya tidak berubah.' : 'Login di server tidak ikut terhapus, jadi keluarkan dulu dari server kalau tidak dipakai lagi.'}</p>
	</ActionDialog>
{/if}
