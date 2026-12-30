<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type AIAccount, type AIProvider } from '#lib/api/client.ts';
	import { accountName, providers } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Select from '#lib/ui/Select.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';
	import { user } from '#lib/user.svelte.ts';

	/** Without `account` a new one is made. */
	type Props = { account?: AIAccount; onclose: () => void; oncreated?: (account: AIAccount) => void };
	let { account, onclose, oncreated }: Props = $props();

	const start = (() => account)();
	/** Everything else about a login that was already on the machine belongs to the CLI. */
	const builtin = start?.kind === 'builtin';
	let provider = $state<AIProvider>(start?.provider ?? 'codex');
	let label = $state(start?.label ?? '');
	let email = $state(start?.email ?? '');
	let kind = $state<AIAccount['kind']>(start?.kind ?? 'subscription');
	let sessions = $state(String(start?.max_sessions ?? 1));
	const servers = $derived([...live.servers.values()].sort((a, b) => a.name.localeCompare(b.name)));
	let chosen = $state<Record<string, boolean>>(Object.fromEntries((start?.servers ?? []).map((s) => [s.server.id, true])));
	const action = new Action();
	const id = $props.id();

	const kinds = $derived([
		{ value: 'subscription', label: 'Langganan pribadi' },
		{ value: 'team', label: 'Paket tim' },
		...(user.can('settings:manage') || kind === 'api_key' ? [{ value: 'api_key', label: 'API key perusahaan' }] : [])
	]);
	const count = $derived(/^\d{1,2}$/.test(sessions) && +sessions >= 1 && +sessions <= 20 ? +sessions : undefined);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!count) return;
		let made: AIAccount | undefined;
		const saved = await action.run(async () => {
			// Servers this user cannot see stay as they are.
			const hidden = (account?.servers ?? []).map((s) => s.server.id).filter((s) => !live.servers.has(s));
			const server_ids = [...hidden, ...servers.filter((s) => chosen[s.id]).map((s) => s.id)];
			const common = { label: label.trim(), email: email.trim(), max_sessions: count, server_ids };
			if (account) {
				const params = { path: { id: account.id } };
				live.put.account((await call(api.PATCH('/v1/ai/accounts/{id}', { params, body: builtin ? { max_sessions: count } : common }))).data);
			} else {
				made = (await call(api.POST('/v1/ai/accounts', { body: { ...common, provider, kind } }))).data;
				await live.reloadAccounts();
			}
		});
		if (!saved) return;
		onclose();
		if (made) oncreated?.(made);
	}
</script>

<Dialog title={account ? `Ubah ${accountName(account)}` : 'Tambah profil'} {onclose}>
	<form {id} class="stack" onsubmit={submit}>
		{#if !account}
			<div class="two">
				{#each ['codex', 'claude'] as const as value (value)}
					<Choice name="provider" {value} icon="terminal" label={providers[value]} bind:group={provider} />
				{/each}
			</div>
		{/if}
		<div class="two">
			{#if !builtin}
			<Field label="Nama profil" hint="Misalnya Kantor atau Pribadi" required maxlength={50} error={action.fields.label} bind:value={label} />
			<Field label="Email akun" hint="Opsional, hanya penanda" type="email" maxlength={254} error={action.fields.email} bind:value={email} />
			<Select label="Jenis" hint={kind === 'api_key' ? 'Bisa dipakai semua anggota' : 'Hanya kamu yang bisa memakainya'} options={kinds} disabled={!!account} bind:value={kind} />
			{/if}
			<Field label="Sesi bersamaan" hint="Bawaannya 1, supaya limit tidak cepat habis" inputmode="numeric" error={count ? action.fields.max_sessions : 'Isi 1 sampai 20'} bind:value={sessions} />
		</div>
		{#if builtin}
			<p class="caption">Login ini sudah ada di {start?.machine?.name ?? 'mesinnya'}. Menyalakan dan mematikannya ada di halaman server itu.</p>
		{:else}
		<h3>Boleh dipakai di</h3>
		{#each servers as server (server.id)}
			<Toggle label={server.name} bind:checked={() => !!chosen[server.id], (on) => (chosen[server.id] = on)} />
		{:else}
			<p class="muted">Belum ada server.</p>
		{/each}
		{#if account}<p class="caption">Mematikan server hanya mencegah sesi baru. Sesi yang berjalan tidak dihentikan.</p>{/if}
		{/if}
	</form>
	{#if action.error}<Alert tone="danger" title={action.error} />{/if}
	{#snippet actions()}
		<Button kind="ghost" icon="close" onclick={onclose}>Batal</Button>
		<Button kind="primary" icon="check" type="submit" form={id} disabled={!label.trim()} busy={action.busy}>{account ? 'Simpan' : 'Tambah'}</Button>
	{/snippet}
</Dialog>

<style>
	.two { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--space-3) var(--space-4); }
</style>
