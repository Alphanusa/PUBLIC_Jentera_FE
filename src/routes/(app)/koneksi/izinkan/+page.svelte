<script lang="ts">
	import { page } from '$app/state';
	import { Action } from '#lib/action.svelte.ts';
	import { api, ApiError, call, type ConnectionRequest } from '#lib/api/client.ts';
	import { connection } from '#lib/connection.ts';
	import { live } from '#lib/live.svelte.ts';
	import AccessFields from '#lib/mcp/AccessFields.svelte';
	import { accessProblem, fromAccess, noAccess, toAccess } from '#lib/mcp/access.ts';
	import { when } from '#lib/text.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Brand from '#lib/ui/Brand.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Meta from '#lib/ui/Meta.svelte';
	import { user } from '#lib/user.svelte.ts';

	const problems: Record<string, string> = {
		unknown_app: 'Aplikasinya tidak dikenal.',
		bad_redirect: 'Alamat kembalinya tidak cocok dengan yang didaftarkan aplikasi itu, jadi bisa saja ada yang menyamar.',
		app_unreachable: 'Keterangan tentang aplikasi itu tidak bisa diambil dari alamatnya.',
		bad_request: 'Permintaannya tidak lengkap.'
	};

	const id = $derived(page.url.searchParams.get('request'));
	const error = $derived(page.url.searchParams.get('error'));
	const allowed = $derived(user.can('mcp:manage'));

	let request = $state.raw<ConnectionRequest>();
	let gone = $state(false);
	let leaving = $state(false);
	let form = $state(noAccess());
	let label = $state('');
	/** The connection to renew, or empty for a new one. */
	let target = $state('');
	const loading = new Action();
	const action = new Action();
	const problem = $derived(accessProblem(form));

	const load = () =>
		loading.run(async () => {
			if (!id) return;
			try {
				request = (await call(api.GET('/v1/connection-requests/{id}', { params: { path: { id } } }))).data;
				label = request.app.name;
				if (request.existing[0]) choose(request.existing[0].id);
			} catch (failure) {
				if (!(failure instanceof ApiError) || failure.status !== 404) throw failure;
				gone = true;
			}
		});
	if (user.can('mcp:manage')) void load();

	function choose(connectionId: string) {
		target = connectionId;
		const existing = request?.existing.find((c) => c.id === connectionId);
		form = existing ? fromAccess(existing.access) : noAccess();
		label = existing?.label ?? request?.app.name ?? '';
	}

	/** The address belongs to the app, but it must never run anything inside Jentera. */
	function leave(address: string) {
		if (/^\s*(javascript|data|blob|vbscript|file):/i.test(address)) {
			throw new ApiError(0, 'bad_redirect', 'Alamat kembali dari aplikasi ini tidak aman, jadi tidak dibuka.');
		}
		leaving = true;
		connection.leave(address);
	}

	const approve = () =>
		action.run(async () => {
			if (!id) return;
			const body = { connection_id: target || null, label: label.trim(), access: toAccess(form) };
			leave((await call(api.POST('/v1/connection-requests/{id}/approve', { params: { path: { id } }, body }))).data.redirect_url);
		});
	const deny = () =>
		action.run(async () => {
			if (id) leave((await call(api.POST('/v1/connection-requests/{id}/deny', { params: { path: { id } } }))).data.redirect_url);
		});
</script>

<svelte:head><title>Izinkan aplikasi AI · Jentera</title></svelte:head>

<div class="panel stack">
	<Brand />
	{#if error}
		<h1>Aplikasi ini tidak bisa disambungkan</h1>
		<Alert tone="danger" title={problems[error] ?? 'Permintaannya tidak bisa dibaca.'}>Tidak ada akses yang diberikan. Coba sambungkan lagi dari aplikasi AI-nya.</Alert>
		<div><Button icon="arrow_back" href="/koneksi">Ke Koneksi MCP</Button></div>
	{:else if !allowed}
		<h1>Aplikasi AI mau mengakses Jentera</h1>
		<Alert tone="warning" title="Akunmu tidak punya izin menyambungkan aplikasi AI">Izin yang dibutuhkan: mcp:manage.</Alert>
		{#if action.error}<Alert tone="danger" title={action.error} />{/if}
		{#if id}<div><Button icon="close" busy={action.busy || leaving} onclick={deny}>Tolak dan kembali</Button></div>{/if}
	{:else if gone || !id}
		<h1>Permintaan ini sudah tidak berlaku</h1>
		<p class="muted">Permintaan berlaku 15 menit dan hanya bisa dijawab sekali. Coba sambungkan lagi dari aplikasi AI-nya.</p>
		<div><Button icon="arrow_back" href="/koneksi">Ke Koneksi MCP</Button></div>
	{:else if loading.error}
		<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>
	{:else if request}
		<h1>{request.app.name} mau mengakses Jentera</h1>
		<dl>
			<Meta label="Alamat aplikasi" value={request.app.host || 'Tidak diketahui'} />
			<Meta label="Setelah ini kembali ke" value={request.callback_host} />
			<Meta label="Akun Jentera" value={user.me?.email || user.me?.name || ''} />
		</dl>
		{#if request.callback_local}
			<Alert tone="warning" title="Pastikan kamu sendiri yang memulainya">
				Aplikasi ini berjalan di komputermu, jadi namanya tidak bisa dipastikan. Lanjutkan hanya kalau kamu baru saja
				menyambungkan {request.app.name}.
			</Alert>
		{/if}
		{#if request.existing.length}
			<fieldset>
				<legend>Sudah pernah tersambung</legend>
				{#each request.existing as item (item.id)}
					<Choice name="koneksi" value={item.id} icon="refresh" label="Perbarui {item.label}" detail="Chat dan sesinya tetap. {item.last_used_at ? `Terakhir dipakai ${when(item.last_used_at)}` : 'Belum pernah dipakai'}" bind:group={target} onchange={() => choose(target)} />
				{/each}
				<Choice name="koneksi" value="" icon="add" label="Buat koneksi baru" detail="Yang lama tetap tersambung" bind:group={target} onchange={() => choose(target)} />
			</fieldset>
		{/if}
		{#if live.loaded}
			<AccessFields bind:form app={request.app.name} />
			<Field label="Nama di Jentera" hint="Supaya mudah dibedakan, misalnya kalau punya dua akun {request.app.name}" maxlength={100} bind:value={label} />
			{#if action.error}<Alert tone="danger" title={action.error} />{/if}
			<div class="row end">
				{#if problem}<span class="caption" role="status">{problem}</span>{/if}
				<Button icon="close" disabled={action.busy || leaving} onclick={deny}>Tolak</Button>
				<Button kind="primary" icon="check" disabled={!!problem} busy={action.busy || leaving} onclick={approve}>{leaving ? `Kembali ke ${request.app.name}` : 'Izinkan'}</Button>
			</div>
		{:else}
			<p class="muted" role="status">{live.failure ?? 'Memuat server'}</p>
		{/if}
	{:else}
		<p class="muted" role="status">Memuat permintaan</p>
	{/if}
</div>

<style>
	.panel { width: min(600px, 100%); border-color: var(--warning); }
	h1 { overflow-wrap: anywhere; }
	dl { display: flex; flex-wrap: wrap; gap: var(--space-3) var(--space-6); }
	fieldset { display: flex; flex-direction: column; gap: var(--space-2); padding: 0; border: 0; }
	legend { padding: 0 0 var(--space-2); font: 600 12px/1.4 var(--font-sans); }
</style>
