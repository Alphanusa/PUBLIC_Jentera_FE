<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, ApiError, call, type GitApp } from '#lib/api/client.ts';
	import { gitStatus } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Status from '#lib/ui/Status.svelte';
	import { user } from '#lib/user.svelte.ts';
	import ConnectGitHub from './ConnectGitHub.svelte';

	let apps = $state.raw<GitApp[]>();
	let connecting = $state(false);
	let outside = $state(false);
	let cutting = $state.raw<GitApp>();
	let left = $state.raw<GitApp>();
	/** A Jentera that is older than this app does not have this. */
	let missing = $state(false);
	const loading = new Action();
	const checking = new Action();
	const load = () =>
		loading.run(async () => {
			try {
				apps = (await call(api.GET('/v1/git/apps'))).data;
			} catch (error) {
				if (!(error instanceof ApiError) || error.status !== 404) throw error;
				missing = true;
			}
		});
	void load();
	$effect(() => live.watch('git', load));

	async function check(id: string) {
		const { data } = await call(api.POST('/v1/git/apps/{id}/check', { params: { path: { id } } }));
		if (data.status === 'ready') outside = false;
		apps = apps?.map((a) => (a.id === id ? data : a));
	}

	/** The Local workspace has no address that GitHub could send the user back to, so it asks while the user may be picking repos. */
	const waiting = $derived((apps ?? []).filter((a) => a.status === 'not_installed' && a.owner.id === user.me?.id).map((a) => a.id).join(' '));
	$effect(() => {
		if (!waiting) return;
		let times = 0;
		const timer = setInterval(() => {
			if (document.hidden) return;
			if (++times > 120) return clearInterval(timer);
			for (const id of waiting.split(' ')) void check(id).catch(() => {});
		}, 5000);
		return () => clearInterval(timer);
	});

	async function disconnect(app: GitApp) {
		await call(api.DELETE('/v1/git/apps/{id}', { params: { path: { id: app.id } } }));
		apps = apps?.filter((a) => a.id !== app.id);
		left = app;
	}
	const count = (app: GitApp) => `${app.repos.length} repo${app.all_repos ? ', semua' : ''}`;
</script>

{#if !missing}
	<section class="panel" aria-labelledby="github">
		<div class="head">
			<div>
				<h2 id="github">GitHub</h2>
				<p class="muted">Hubungkan sekali. Git di semua terminal dan agent lalu langsung login, di server mana pun, dan kuncinya tetap di Jentera.</p>
			</div>
			<Button kind={apps?.length ? 'secondary' : 'primary'} icon="link" onclick={() => (connecting = true)}>Hubungkan GitHub</Button>
		</div>
		{#if outside}
			<Alert tone="info" title="Lanjutkan di browser">Di sana tekan "Create GitHub App", lalu pilih repo dan tekan "Install". Setelah itu kembali ke sini.</Alert>
		{/if}
		{#if left}
			<Alert tone="info" title="GitHub {left.account} sudah diputus">
				App-nya masih terdaftar di GitHub tanpa akses apa pun. <a href={left.settings_url} target="_blank" rel="noopener noreferrer">Buka di GitHub</a> untuk menghapusnya.
			</Alert>
		{/if}
		{#if loading.error ?? checking.error}
			<Alert tone="danger" title={loading.error ?? checking.error ?? ''}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>
		{/if}
		{#each apps ?? [] as app (app.id)}
			{const look = $derived(gitStatus[app.status])}
			<article aria-label="GitHub {app.account}">
				<div class="what">
					<h3>{app.account}</h3>
					<p class="caption">{app.organization ? 'Organisasi' : 'Akun pribadi'}, lewat {app.name}{app.owner.id === user.me?.id ? '' : `, milik ${app.owner.name}`}</p>
					{#if app.problem}<p>{app.problem}</p>{/if}
					{#if app.repos.length}
						<details>
							<summary>{count(app)}</summary>
							<ul>{#each app.repos as repo (repo.name)}<li class="mono">{repo.name}</li>{/each}</ul>
						</details>
					{/if}
				</div>
				<Status tone={look.tone} icon={look.icon}>{look.label}</Status>
				<div class="row">
					{#if app.status !== 'failed'}<Button kind={app.status === 'ready' ? 'secondary' : 'primary'} icon="open_in_new" external href={app.install_url}>Pilih repo</Button>{/if}
					<Button kind="ghost" icon="refresh" disabled={checking.busy} onclick={() => void checking.run(() => check(app.id))}>Periksa</Button>
					<Button kind="ghost" icon="link_off" onclick={() => (cutting = app)}>Putuskan</Button>
				</div>
			</article>
		{:else}
			{#if apps}<p class="muted">Belum terhubung. Git memakai login yang ada di setiap server, kalau ada.</p>{/if}
		{/each}
		{#if apps?.some((a) => a.status === 'ready')}
			<p class="caption">Terminal yang sudah terbuka baru ikut login setelah dibuka ulang. Aplikasi AI hanya memakai repo yang kamu izinkan, dan menanyakan repo lain dulu ke kamu.</p>
		{/if}
	</section>
{/if}

{#if connecting}
	<ConnectGitHub onoutside={() => (outside = true)} onclose={() => (connecting = false)} />
{/if}
{#if cutting}
	{const app = $derived(cutting)}
	<ActionDialog title="Putuskan GitHub {app.account}?" label="Putuskan" icon="link_off" danger onconfirm={() => disconnect(app)} onclose={() => (cutting = undefined)}>
		<p class="muted">Git di semua terminal dan agent langsung tidak bisa membuka repo {app.account} lagi lewat Jentera. Yang sudah ada di server tidak dihapus.</p>
	</ActionDialog>
{/if}

<style>
	.head { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: var(--space-3); margin-bottom: var(--space-3); }
	.head > div { flex: 1 1 320px; }
	article { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3) var(--space-6); padding: var(--space-4) 0; border-top: 1px solid var(--border); }
	article:first-of-type { border: 0; }
	.what { flex: 1 1 240px; min-width: 0; overflow-wrap: anywhere; }
	.row { flex-wrap: wrap; }
	summary { color: var(--brand); font-weight: 500; cursor: pointer; }
	ul { max-height: 240px; margin-top: var(--space-2); padding-left: var(--space-4); overflow: auto; font-size: 12px; }
</style>
