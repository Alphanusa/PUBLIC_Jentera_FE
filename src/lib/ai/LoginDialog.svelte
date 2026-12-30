<script lang="ts">
	import { untrack } from 'svelte';
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type AIAccount, type AIAccountServer, type AILogin } from '#lib/api/client.ts';
	import { accountName, providers } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import CopyCommand from '#lib/ui/CopyCommand.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Meta from '#lib/ui/Meta.svelte';
	import Status from '#lib/ui/Status.svelte';
	import { user } from '#lib/user.svelte.ts';
	import KeyForm from './KeyForm.svelte';

	type Props = { account: AIAccount; target: AIAccountServer; onclose: () => void };
	let { account, target, onclose }: Props = $props();

	const name = $derived(accountName(account));
	const provider = $derived(account.provider);
	const server = $derived(target.server);
	const mayKey = $derived(user.can('settings:manage'));
	let step = $state<'choose' | 'browser' | 'token' | 'key'>('choose');
	let picked = $state<'browser' | 'token' | 'key'>((() => (account.kind === 'api_key' && mayKey ? 'key' : 'browser'))());
	let login = $state.raw<AILogin>();
	let code = $state('');
	const action = new Action();
	const sending = new Action();
	const checking = new Action();

	const ended = $derived(!!login && ['failed', 'expired', 'cancelled'].includes(login.status));
	const done = $derived(step === 'token' ? target.status === 'logged_in' : login?.status === 'succeeded');
	// The address comes from a program on the server, so only a web page may be opened.
	const link = $derived(login?.url && /^https:\/\//.test(login.url) ? login.url : undefined);

	const start = (restart = false) =>
		action.run(async () => {
			code = '';
			const params = { path: { id: account.id } };
			const body = { server_id: server.id, restart };
			login = (await call(api.POST('/v1/ai/accounts/{id}/login', { params, body }))).data;
		});

	/** The program on the server is signed in with another email than this account has. */
	const mismatch = $derived(target.status === 'other_account' && (step === 'choose' || done || ended));
	const again = () => {
		step = 'browser';
		login = undefined;
		void start(true);
	};
	const adopting = new Action();
	async function adopt() {
		const email = target.email;
		if (!email) return;
		const params = { path: { id: account.id } };
		if (await adopting.run(async () => live.put.account((await call(api.PATCH('/v1/ai/accounts/{id}', { params, body: { email } }))).data))) onclose();
	}

	function next() {
		step = picked;
		if (picked === 'browser') void start();
	}

	// The backend sends no event for a login, because its link is only for this user.
	const id = $derived(login && !ended && login.status !== 'succeeded' ? login.id : undefined);
	$effect(() => {
		if (!id) return;
		const params = { path: { id } };
		let stopped = false;
		let timer = setTimeout(ask, 2000);
		async function ask() {
			try {
				const { data } = await call(api.GET('/v1/ai/logins/{id}', { params }));
				if (stopped) return;
				login = data;
				untrack(() => (action.error = undefined));
			} catch (error) {
				if (stopped) return;
				action.error = error instanceof Error ? error.message : undefined;
			}
			timer = setTimeout(ask, 2000);
		}
		return () => {
			stopped = true;
			clearTimeout(timer);
		};
	});

	async function sendCode(event: SubmitEvent) {
		event.preventDefault();
		const wanted = login;
		if (!wanted || !code.trim()) return;
		await sending.run(async () => {
			const params = { path: { id: wanted.id } };
			login = (await call(api.POST('/v1/ai/logins/{id}/code', { params, body: { code: code.trim() } }))).data;
			code = '';
		});
	}

	const check = () =>
		checking.run(async () =>
			live.put.account((await call(api.POST('/v1/ai/accounts/{id}/check', { params: { path: { id: account.id } } }))).data)
		);
</script>

{#if mismatch}
	<Dialog title="Akun yang login tidak cocok" {onclose}>
		<p class="muted">Profil {name} di {server.name} login dengan akun lain. AI belum bisa memakai profil ini di sana sampai kamu memilih.</p>
		<dl class="stack">
			<Meta label="Email di profil" value={account.email || 'Belum diisi'} />
			<Meta label="Email yang login" value={target.email ?? 'Tidak diketahui'} />
		</dl>
		{#if target.email}<p class="caption">Pakai akun ini mengganti email profil jadi {target.email}.</p>{/if}
		{#if adopting.error}<Alert tone="danger" title={adopting.error} />{/if}
		{#snippet actions()}
			{#if target.email}<Button icon="check" busy={adopting.busy} onclick={adopt}>Pakai akun ini</Button>{/if}
			<Button kind="primary" icon="login" onclick={again}>Login ulang</Button>
		{/snippet}
	</Dialog>
{:else if done && account.email && !target.email}
	<Dialog title="Email tidak bisa dicek" {onclose}>
		<p class="muted">Profil {name} sudah login di {server.name}, tetapi login ini tidak menunjukkan email. Pastikan sendiri akunnya benar.</p>
		<dl class="stack">
			<Meta label="Email di profil" value={account.email} />
			<Meta label="Email yang login" value="Tidak diketahui" />
		</dl>
		{#snippet actions()}
			<Button icon="login" onclick={again}>Login ulang</Button>
			<Button kind="primary" icon="check" onclick={onclose}>Akunnya benar</Button>
		{/snippet}
	</Dialog>
{:else if done}
	<Dialog title="{name} sudah login" {onclose}>
		<Status tone="success" icon="check_circle">Siap dipakai di {server.name}</Status>
		<p class="muted">Tugas yang tadi menunggu login lanjut sendiri.</p>
		{#snippet actions()}<Button kind="primary" icon="check" onclick={onclose}>Selesai</Button>{/snippet}
	</Dialog>
{:else if step === 'choose'}
	<Dialog title="Login {name}" {onclose}>
		<p class="muted">Login ini berlaku untuk {server.name}. Hasilnya disimpan {providers[provider]} di server itu, bukan di Jentera.</p>
		<Choice name="cara" value="browser" icon="open_in_browser" label="Lewat browser" detail="Buka link, lalu masuk ke akunmu" bind:group={picked} />
		{#if target.token_command}
			<Choice name="cara" value="token" icon="key" label="Pakai token Claude" detail="Berlaku 1 tahun, dipasang lewat SSH kamu sendiri" bind:group={picked} />
		{/if}
		{#if mayKey}
			<Choice name="cara" value="key" icon="key" label="Pakai API key" detail="Ditagih sesuai pemakaian, bisa untuk beberapa server" bind:group={picked} />
		{/if}
		{#snippet actions()}
			<Button kind="ghost" icon="close" onclick={onclose}>Batal</Button>
			<Button kind="primary" icon="arrow_forward" onclick={next}>Lanjut</Button>
		{/snippet}
	</Dialog>
{:else if step === 'key'}
	<KeyForm {account} server={server.id} onback={() => (step = 'choose')} {onclose} />
{:else if step === 'token' && target.token_command}
	<Dialog title="Pasang token Claude" {onclose}>
		<p class="muted">Buka SSH ke {server.name} dari komputermu, jalankan perintah ini, lalu tempel token di sana.</p>
		<CopyCommand value={target.token_command} />
		<Status tone="neutral" icon="lock">Token tidak lewat Jentera</Status>
		<p class="caption">Belum punya token? Jalankan <code>claude setup-token</code> di komputermu.</p>
		{#if checking.error}<Alert tone="danger" title={checking.error} />
		{:else if target.checked_at && !checking.busy}<p class="caption" role="status">Di {server.name} akun ini belum login.</p>{/if}
		{#snippet actions()}
			<Button kind="ghost" icon="arrow_back" onclick={() => (step = 'choose')}>Kembali</Button>
			<Button kind="primary" icon="check" busy={checking.busy} onclick={check}>Cek status</Button>
		{/snippet}
	</Dialog>
{:else}
	<Dialog title="Login {name}" {onclose}>
		{#if ended}
			<Alert tone="warning" title={login?.error || 'Login belum berhasil.'}>Minta link baru, lalu coba lagi.</Alert>
		{:else if login?.status === 'checking'}
			<Status tone="info" icon="hourglass_top">Memeriksa hasil login di {server.name}</Status>
		{:else if login && link}
			<p class="muted">
				{provider === 'codex'
					? `Buka link ini, masuk ke akun ChatGPT kamu, lalu ketik kodenya. Link dan kode dikeluarkan Codex di ${server.name}.`
					: `Buka link ini dan masuk ke akun Claude kamu. Browser lalu menampilkan kode, tempelkan di bawah. Link dikeluarkan Claude Code di ${server.name}.`}
			</p>
			<CopyCommand value={link} label="Salin link" />
			{#if login.user_code}<CopyCommand large value={login.user_code} label="Salin kode" />{/if}
			{#if login.needs_code}
				<form onsubmit={sendCode}>
					<Field label="Kode dari browser" hint="Diteruskan ke Claude Code di server, tidak disimpan Jentera" autocomplete="off" spellcheck="false" maxlength={2000} bind:value={code} />
					<Button type="submit" icon="send" disabled={!code.trim()} busy={sending.busy}>Kirim kode</Button>
				</form>
				{#if sending.error}<Alert tone="danger" title={sending.error} />{/if}
			{/if}
			<Status tone="warning" icon="hourglass_top">Menunggu kamu login di browser</Status>
			{#if provider === 'codex'}
				<p class="caption">Kode ditolak? Aktifkan login lewat device code di pengaturan keamanan ChatGPT, lalu minta link baru.</p>
			{/if}
		{:else if !action.error}
			<p class="muted" role="status">Meminta link login dari {providers[provider]} di {server.name}</p>
		{/if}
		{#if action.error}<Alert tone="danger" title={action.error} />{/if}
		{#snippet actions()}
			<Button kind="ghost" icon="refresh" busy={action.busy} onclick={() => start(!!login)}>{login ? 'Minta link baru' : 'Coba lagi'}</Button>
			{#if link && !ended}
				<Button kind="primary" icon="open_in_new" href={link} external>Buka link login</Button>
			{/if}
		{/snippet}
	</Dialog>
{/if}

<style>
	form { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); }
	form > :global(.field) { flex: 1 1 240px; }
	code { font-family: var(--font-mono); }
</style>
