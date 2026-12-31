<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type AIProvider, type Server, type ServerAI } from '#lib/api/client.ts';
	import { accountName, accountRule, loginStatus, managedHint, providers } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Badge from '#lib/ui/Badge.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Command from '#lib/ui/Command.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Status from '#lib/ui/Status.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';
	import ToolButton from '#lib/ui/ToolButton.svelte';
	import { user } from '#lib/user.svelte.ts';
	import LoginDialog from './LoginDialog.svelte';

	/** Codex, Claude Code, and the accounts that may be used on one server. */
	let { server }: { server: Server } = $props();

	let data = $state.raw<ServerAI>();
	const loading = new Action();
	const params = $derived({ path: { id: server.id } });
	const load = () => loading.run(async () => { data = (await call(api.GET('/v1/servers/{id}/ai', { params }))).data; });

	// Signing in, installing, and choosing accounts all show up as a change of one of these.
	const stamp = $derived(
		server.id + server.status + server.readiness?.checked_at + JSON.stringify([...live.accounts.values()].map((a) => a.servers.find((s) => s.server.id === server.id)?.status))
	);
	$effect(() => {
		void stamp;
		untrack(() => void load());
	});

	let installing = $state<AIProvider>();
	let choosing = $state(false);
	let login = $state<string>();
	const loginAccount = $derived(login ? live.accounts.get(login) : undefined);
	const loginTarget = $derived(loginAccount?.servers.find((s) => s.server.id === server.id));
	/** Highest priority first. */
	const enabled = $derived(data?.accounts.filter((a) => a.enabled) ?? []);
	const preferred = $derived(enabled.find((a) => a.status === 'logged_in'));
	const place = $derived(server.agent ? 'komputer ini' : 'server ini');
	const mayInstall = $derived(user.can('session:control') && user.can('server:write') && server.status === 'connected');
	const mayChoose = $derived(user.can('settings:manage') || !!data?.accounts.some((a) => a.can_manage));
	const cli = $derived(data?.clis.find((c) => c.provider === installing));
	const verb = $derived(cli?.installed ? 'Perbarui' : 'Pasang');

	let on = $state<Record<string, boolean>>({});
	function choose() {
		if (!data) return;
		on = Object.fromEntries(data.accounts.map((a) => [a.id, a.enabled]));
		choosing = true;
	}
	async function save(account_ids: string[]) {
		data = (await call(api.PUT('/v1/servers/{id}/ai', { params, body: { account_ids } }))).data;
	}
	const saveChoice = () => save(data!.accounts.filter((a) => on[a.id]).map((a) => a.id));
	/** The profiles of a computer keep the order they have there, before all others. */
	const fixed = $derived(enabled.filter((a) => a.managed).length);
	const moving = new Action();
	function move(from: number, by: 1 | -1) {
		const ids = enabled.map((a) => a.id);
		void moving.run(() => save(ids.with(from, ids[from + by]).with(from + by, ids[from])));
	}
	async function install() {
		if (!installing) return;
		const session = (await call(api.POST('/v1/servers/{id}/ai/install', { params, body: { provider: installing } }))).data;
		live.put.session(session);
		await goto(`/sesi/${session.id}`);
	}
</script>

<section class="panel">
	<h2>AI di {place}</h2>
	{#if loading.error}<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>{/if}
	{#each data?.clis ?? [] as item (item.provider)}
		<div class="line">
			<span class={item.installed ? 'ok' : 'bad'}><Icon name={item.installed ? 'check_circle' : 'error'} size={20} /></span>
			<div>
				<h3>{providers[item.provider]}</h3>
				<p class="caption">{item.installed ? `Terpasang${item.version ? `, versi ${item.version}` : ''}` : item.installed === false ? 'Belum terpasang, boleh dilewati' : 'Belum diketahui, server belum pernah terhubung'}</p>
				{#if item.installed && item.outdated}<p class="caption">Masih bisa dipakai, tapi Jentera diuji mulai versi {item.min_version}</p>{/if}
			</div>
			{#if item.installed && item.outdated}
				{#if mayInstall}<Button icon="refresh" onclick={() => (installing = item.provider)}>Perbarui</Button>{/if}
			{:else if item.installed}<Badge tone="success">Siap</Badge>
			{:else if item.installed === false && mayInstall}<Button icon="download" onclick={() => (installing = item.provider)}>Pasang</Button>{/if}
		</div>
	{/each}
</section>
<section class="panel">
	<header>
		<h2>Urutan profil AI di {place}</h2>
		{#if mayChoose && data?.accounts.length}<Button icon="tune" onclick={choose}>Atur profil</Button>{/if}
	</header>
	{#if enabled.length > 1}<p class="caption">Yang teratas dan siap jadi pilihan awal. AI di chat tetap bisa memilih profil lain di daftar ini.</p>{/if}
	{#each enabled as account, i (account.id)}
		{const look = $derived(loginStatus[account.status])}
		<div class="line">
			<span class="mono muted">{i + 1}</span>
			<div>
				<h3>{accountName(account)}</h3>
				<Status tone={look.tone} icon={look.icon}>{account.status === 'cli_missing' ? `Bisa login setelah ${providers[account.provider]} terpasang` : account.id === preferred?.id ? 'Siap, dipakai lebih dulu' : look.label}</Status>
				{#if accountRule(account)}<p class="caption">{accountRule(account)}</p>{/if}
			</div>
			{#if account.can_manage && !account.managed && account.kind !== 'builtin' && (account.status === 'other_account' || account.status === 'logged_out' || account.status === 'expired' || account.status === 'unknown') && server.status === 'connected'}
				<Button icon="login" onclick={() => (login = account.id)}>{account.status === 'other_account' ? 'Pilih akun' : 'Login'}</Button>
			{/if}
			{#if mayChoose && !account.managed && enabled.length - fixed > 1}
				<span class="order">
					<ToolButton icon="arrow_upward" label="Naikkan {accountName(account)}" disabled={i === fixed || moving.busy} onclick={() => move(i, -1)} />
					<ToolButton icon="arrow_downward" label="Turunkan {accountName(account)}" disabled={i === enabled.length - 1 || moving.busy} onclick={() => move(i, 1)} />
				</span>
			{/if}
		</div>
	{:else}
		{#if data}
			<p class="muted">
				{#if server.agent}Belum ada profil yang boleh dipakai di sini. Izinkan di aplikasi Jentera di {server.name}, halaman Komputer ini.
				{:else}{data.accounts.length ? 'Belum ada profil yang menyala untuk server ini.' : 'Belum ada profil AI.'}{/if}
				<a href="/akun-ai">Buka Akun AI</a>
			</p>
		{/if}
	{/each}
	{#if fixed}<p class="caption">{managedHint(server.name)}</p>{/if}
	{#if moving.error}<Alert tone="danger" title={moving.error} />{/if}
</section>

{#if installing && cli}
	<ActionDialog title="{verb} {providers[installing]} di {server.name}?" label="{verb} {providers[installing]}" icon="download" onconfirm={install} onclose={() => (installing = undefined)}>
		<p class="muted">Dipasang di folder milik user {server.username || 'komputer itu'}, jadi tidak butuh sudo. Command yang dijalankan:</p>
		<Command value={cli.install_command} />
		<p class="caption">Kalau dilewati, terminal dan file tetap bisa dipakai. Prosesnya tampil di sesi terminal dan masuk audit.</p>
	</ActionDialog>
{:else if choosing && data}
	<ActionDialog title="Profil AI di {server.name}" label="Simpan" icon="check" onconfirm={saveChoice} onclose={() => (choosing = false)}>
		<p class="muted">Hanya profil yang menyala yang bisa dipakai di {place}.</p>
		{#each data.accounts as account (account.id)}
			<Toggle label={accountName(account)} disabled={account.managed || (!account.can_manage && !user.can('settings:manage'))} bind:checked={() => on[account.id], (value) => (on[account.id] = value)} />
		{/each}
		<p class="caption">Mematikan profil hanya mencegah sesi baru. Sesi yang berjalan tidak dihentikan.</p>
	</ActionDialog>
{/if}
{#if loginAccount && loginTarget}
	<LoginDialog account={loginAccount} target={loginTarget} onclose={() => { login = undefined; void load(); }} />
{/if}

<style>
	header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--space-2); }
	section > p { margin-top: var(--space-1); }
	.line { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-4); min-height: 64px; padding: var(--space-2) 0; }
	.line > div { flex: 1 1 160px; min-width: 0; overflow-wrap: anywhere; }
	.order { display: flex; }
	.ok { color: var(--success); }
	.bad { color: var(--warning); }
</style>
