<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, ApiError, call, type Session } from '#lib/api/client.ts';
	import { MediaQuery } from 'svelte/reactivity';
	import Results from '#lib/ai/Results.svelte';
	import Steps from '#lib/ai/Steps.svelte';
	import { endedReason, modelName, providers } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import { fileHref } from '#lib/files/path.ts';
	import { TerminalLink } from '#lib/terminal/link.ts';
	import Terminal from '#lib/terminal/Terminal.svelte';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Meta from '#lib/ui/Meta.svelte';
	import Status from '#lib/ui/Status.svelte';
	import ToolButton from '#lib/ui/ToolButton.svelte';
	import { toSignIn, user } from '#lib/user.svelte.ts';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { sessionLook } from './look';
	import { openTerminal } from './open';

	/** One session. The parent recreates this component when the id changes. */
	let { id }: { id: string } = $props();

	const session = $derived(live.sessions.get(id));
	const status = $derived(session && sessionLook(session));
	const mayControl = $derived(user.can('session:control'));
	const holder = $derived(session?.control.holder);
	/** Someone at the computer itself is typing, so there is no holder to name. */
	const local = $derived(!!session?.control.local);
	const byAI = $derived(!!holder && session?.control.kind === 'ai');
	const mine = $derived(!!holder && !byAI && holder.id === user.me?.id);
	/** Chats work in this session, so releasing it hands it back to them. */
	const forAI = $derived(session?.origin === 'ai');
	const agent = $derived(session?.agent);
	const wide = new MediaQuery('min-width: 1200px');
	let steps = $state(false);

	let screen = $state.raw<ReturnType<typeof Terminal>>();
	let link: TerminalLink | undefined;
	let connection = $state<'connecting' | 'open' | 'waiting'>('connecting');
	let missing = $state<string>();
	let notice = $state<string>();
	const canType = $derived(connection === 'open' && session?.status === 'running' && mine && mayControl);

	let dialog = $state<'take' | 'release' | 'terminate'>();
	let note = $state('');
	const quick = new Action();
	const params = $derived({ path: { id } });

	/** Asks over HTTP, because the browser does not say why a WebSocket was refused. */
	async function stillThere(): Promise<boolean> {
		try {
			live.put.session((await call(api.GET('/v1/sessions/{id}', { params }))).data);
			return true;
		} catch (error) {
			if (!(error instanceof ApiError)) throw error;
			if (error.status === 404) missing = 'Sesi ini sudah tidak ada.';
			else if (error.status === 403) missing = 'Akunmu tidak punya izin melihat sesi ini.';
			return ![401, 403, 404].includes(error.status);
		}
	}

	$effect(() => {
		const target = screen;
		if (!target) return;
		link = new TerminalLink(id, target, {
			onsession: live.put.session,
			onerror: (code, message) => {
				if (code !== 'not_running') notice = message;
			},
			onstate: (state) => (connection = state),
			onclosed: (reason) => {
				connection = 'waiting';
				if (reason === 'signed_out') toSignIn();
				else missing = reason === 'gone' ? 'Sesi ini sudah dihapus.' : 'Akunmu tidak punya izin melihat sesi ini.';
			},
			beforeRetry: stillThere
		});
		return () => link?.close();
	});

	$effect(() => {
		if (canType) screen?.focus();
	});

	async function control(action: 'take' | 'release') {
		const body = { action, note: note.trim() || undefined };
		live.put.session((await call(api.POST('/v1/sessions/{id}/control', { params, body }))).data);
		notice = undefined;
	}

	function ask(which: 'take' | 'release' | 'terminate') {
		note = '';
		dialog = which;
	}

	/** Nobody is interrupted when the terminal is free, so that needs no question. */
	function take() {
		if (holder || local) ask('take');
		else void quick.run(() => control('take'));
	}

	const interrupt = () =>
		quick.run(async () => live.put.session((await call(api.POST('/v1/sessions/{id}/interrupt', { params }))).data));

	async function terminate() {
		live.put.session((await call(api.POST('/v1/sessions/{id}/terminate', { params }))).data);
	}

	const again = (from: Session) =>
		quick.run(() => openTerminal({ server_id: from.server.id, name: from.name, working_directory: from.working_directory }));
</script>

{#snippet results()}
	{#if agent?.results?.length}
		<div class="results"><h2>Hasil kerja</h2><p class="caption">Menurut laporan AI</p><Results results={agent.results} server={agent.server.id} /></div>
	{/if}
{/snippet}
<div class="split">
<section class="view" aria-label={session?.name ?? 'Sesi'}>
	<header>
		<div class="title">
			<span class="back"><ToolButton icon="arrow_back" label="Ke daftar sesi" href="/sesi" /></span>
			<h1>{session?.name ?? 'Sesi'}</h1>
			{#if status}<Status tone={status.tone} icon={status.icon}>{status.label}</Status>{/if}
			<span class="space"></span>
			{#if session && session.status !== 'ended' && (holder || local)}
				<span class={['holder', { mine }]}>
					<Icon name={byAI ? 'smart_toy' : 'person'} size={16} />{mine ? 'Dikendalikan kamu' : byAI ? 'Dikendalikan AI' : holder ? `Dikendalikan ${holder.name}` : 'Dikendalikan dari komputernya'}
				</span>
			{/if}
			{#if forAI && !wide.current}
				<ToolButton icon="history" label="Langkah AI" onclick={() => (steps = true)} />
			{/if}
			{#if session?.recording}
				<ToolButton icon="smart_display" label="Lihat rekaman" href="/sesi/{id}/rekaman" />
			{/if}
			{#if mayControl && session && live.servers.get(session.server.id)?.status === 'connected'}
				<ToolButton icon="folder_open" label="Buka folder sesi" href={fileHref(session.server.id, session.working_directory)} />
			{/if}
			{#if mayControl && session?.status === 'running'}
				<ToolButton icon="delete" label="Akhiri terminal" onclick={() => ask('terminate')} />
			{/if}
		</div>
		{#if session}
			{#if session.purpose}<p class="purpose"><span class="caption">Tujuan sesi</span><br />{session.purpose}</p>{/if}
			<dl>
				<Meta label="Server" value={session.server.name} />
				<Meta label="Folder" value={session.working_directory || '~'} />
				{#if agent}
					<Meta label="AI dan profil" value="{providers[agent.provider]}, {agent.account.name}" />
					<Meta label="Model" value={modelName(agent)} />
				{/if}
				{#if session.chat}<Meta label="Chat" value={session.chat.name} />{/if}
				{#if session.origin !== 'ai'}
					<Meta label="Dibuka oleh" value={session.origin === 'pc' ? 'User di komputer itu' : session.created_by.name} />
				{/if}
			</dl>
		{/if}
	</header>

	{#if missing}
		<div class="page"><Alert tone="danger" title={missing} /></div>
	{:else}
		<Terminal
			bind:this={screen}
			{canType}
			remote={session && { cols: session.cols, rows: session.rows }}
			label="Terminal {session?.name ?? ''}"
			oninput={(data) => {
				if (!link?.input(data)) notice = 'Ketikan tadi tidak terkirim karena koneksi putus.';
			}}
			onresize={({ cols, rows }) => link?.resize(cols, rows)}
		/>
		{#if notice}
			<div class="notice" role="status"><Icon name="warning" />{notice}<ToolButton icon="close" label="Tutup pesan" onclick={() => (notice = undefined)} /></div>
		{/if}
		{#if quick.error}<Alert tone="danger" title={quick.error} />{/if}
		{#if agent?.state === 'logged_out' && session?.status === 'running'}
			<div class="notice" role="status">
				<Icon name="logout" />{providers[agent.provider]}, {agent.account.name} sudah logout.
				{#if live.accounts.get(agent.account.id)?.can_manage}<a href="/akun-ai/login?account={agent.account.id}&server={agent.server.id}">Login lagi</a>{/if}
			</div>
		{/if}
		{#if session}
			<footer>
				<div class="state" role="status">
					{#if session.status === 'ended'}
						<h3>Terminal sudah berakhir</h3>
						<p class="caption">{session.ended_reason ? endedReason[session.ended_reason] : ''}</p>
					{:else if connection !== 'open'}
						<h3>{connection === 'connecting' ? 'Menyambung' : 'Koneksi ke Jentera putus'}</h3>
						<p class="caption">Terminal di server tidak ikut berhenti. Layar terakhir masih bisa kamu baca.</p>
					{:else if session.status === 'disconnected'}
						<h3>Koneksi ke {session.server.name} putus</h3>
						<p class="caption">
							{session.persistent
								? 'Terminal memakai tmux, jadi mungkin masih hidup. Jentera mencoba menyambung lagi.'
								: 'Server ini tidak punya tmux, jadi terminalnya mungkin ikut berhenti.'}
						</p>
					{:else if !mayControl}
						<h3>Kamu hanya bisa melihat</h3>
						<p class="caption">Akunmu tidak punya izin mengendalikan sesi</p>
					{:else if mine}
						<h3>Kamu memegang kendali</h3>
						<p class="caption">Menutup tab tidak menghentikan terminal</p>
					{:else}
						<h3>Kamu sedang mengamati</h3>
						<p class="caption">Ketikan kamu belum masuk ke terminal</p>
					{/if}
				</div>
				{#if connection === 'waiting' && session.status !== 'ended'}
					<Button icon="refresh" onclick={() => link?.retryNow()}>Sambungkan sekarang</Button>
				{:else if session.status === 'ended' && mayControl && live.servers.get(session.server.id)?.status === 'connected'}
					<Button icon="terminal" busy={quick.busy} onclick={() => again(session)}>Buka lagi di folder ini</Button>
				{:else if session.status === 'running' && mayControl}
					<Button icon="stop_circle" busy={quick.busy} onclick={interrupt}>Interrupt</Button>
					{#if mine}
						<Button icon={forAI ? 'smart_toy' : 'lock_open'} onclick={() => ask('release')}>{forAI ? 'Kembalikan ke AI' : 'Lepaskan'}</Button>
					{:else}
						<Button kind="primary" icon="front_hand" busy={quick.busy} onclick={take}>Ambil alih</Button>
					{/if}
				{/if}
			</footer>
		{/if}
	{/if}
</section>
{#if session && forAI && wide.current}
	<aside aria-label="Langkah AI">
		{@render results()}
		<h2>Langkah AI</h2>
		<p class="caption">Command dan file, beserta alasannya menurut AI</p>
		<Steps query={{ session_id: id }} stamp={session.last_activity_at} />
	</aside>
{/if}
</div>

{#if session && steps && !wide.current}
	<Dialog title="Langkah AI" onclose={() => (steps = false)}>
		{@render results()}
		<Steps query={{ session_id: id }} stamp={session.last_activity_at} />
		{#snippet actions()}<Button icon="close" onclick={() => (steps = false)}>Tutup</Button>{/snippet}
	</Dialog>
{/if}
{#if session && dialog === 'take'}
	<ActionDialog
		title="Ambil alih {session.name}?"
		label="Ambil alih"
		icon="front_hand"
		onconfirm={() => control('take')}
		onclose={() => (dialog = undefined)}
	>
		<p class="muted">
			Ketikan dari {byAI ? 'AI' : (holder?.name ?? (local ? 'orang di depan komputernya' : 'pemegang sebelumnya'))} berhenti masuk ke terminal ini, dan kamu yang mengetik. Command
			yang sedang berjalan tetap berjalan.
		</p>
		<Field label="Alasan" hint="Opsional. Masuk audit." maxlength={500} bind:value={note} />
	</ActionDialog>
{:else if session && dialog === 'release'}
	<ActionDialog
		title={forAI ? 'Kembalikan ke AI?' : 'Lepaskan kendali?'}
		label={forAI ? 'Kembalikan' : 'Lepaskan'}
		icon={forAI ? 'smart_toy' : 'lock_open'}
		onconfirm={() => control('release')}
		onclose={() => (dialog = undefined)}
	>
		<p class="muted">{forAI ? 'AI di chat bisa mengetik lagi di terminal ini, dan ketikan kamu berhenti masuk.' : 'Terminal tetap berjalan, dan orang lain bisa mengambil alih.'}</p>
		<Field label="Catatan" hint="Opsional. Masuk audit." maxlength={500} bind:value={note} />
	</ActionDialog>
{:else if session && dialog === 'terminate'}
	<ActionDialog
		title="Akhiri {session.name}?"
		label="Akhiri terminal"
		icon="delete"
		danger
		onconfirm={terminate}
		onclose={() => (dialog = undefined)}
	>
		<p class="muted">Terminal dan proses yang berjalan di dalamnya dihentikan, termasuk Codex atau Claude Code. Ini tidak bisa dibatalkan.</p>
	</ActionDialog>
{/if}

<style>
	.split { display: flex; flex: 1; min-width: 0; min-height: 0; }
	aside { flex: 0 0 288px; overflow: auto; padding: var(--space-4); border-left: 1px solid var(--border); background: var(--glass-2); }
	.results { margin-bottom: var(--space-4); }
	.view { display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; }
	header { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-4); border-bottom: 1px solid var(--border); background: var(--surface); }
	.title { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); min-height: var(--control-md); }
	h1 { font-size: 20px; overflow-wrap: anywhere; }
	.space { flex: 1; }
	.back { display: none; }
	.purpose { font-weight: 500; max-height: 90px; overflow: auto; white-space: pre-line; overflow-wrap: anywhere; }
	dl { display: flex; flex-wrap: wrap; gap: var(--space-3) var(--space-6); }
	.holder { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border: 1px solid var(--brand); background: var(--brand-subtle); color: var(--brand); font: 600 12px/1.4 var(--font-sans); }
	.holder.mine { border-color: var(--inverse); background: var(--inverse); color: var(--text-inverse); }
	.notice { display: flex; align-items: center; gap: var(--space-2); padding-left: var(--space-4); color: var(--warning); background: var(--surface); }
	footer { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); padding: var(--space-3) var(--space-4); border-top: 1px solid var(--border); background: var(--surface); }
	.state { flex: 1 1 200px; }

	@media (max-width: 800px) {
		.back { display: inline; }
		header { padding: var(--space-2) var(--space-3); }
		dl, .purpose { display: none; }
		.state { flex-basis: 100%; }
	}
</style>
