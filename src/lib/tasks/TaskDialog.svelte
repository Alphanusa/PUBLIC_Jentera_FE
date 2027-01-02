<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import Results from '#lib/ai/Results.svelte';
	import { api, call, type Task } from '#lib/api/client.ts';
	import { now } from '#lib/clock.svelte.ts';
	import { modelName, providers, taskStatus, waitingFor } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import { tokens, when } from '#lib/text.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Meta from '#lib/ui/Meta.svelte';
	import Status from '#lib/ui/Status.svelte';
	import TextArea from '#lib/ui/TextArea.svelte';
	import { user } from '#lib/user.svelte.ts';
	import RetryDialog from './RetryDialog.svelte';
	import { cancellable, duration, report, retryable, reviewable } from './tasks';

	let { task, onclose }: { task: Task; onclose: () => void } = $props();

	const look = $derived(taskStatus[task.status]);
	const mayControl = $derived(user.can('session:control'));
	const spent = $derived(task.started_at ? (task.ended_at ? Date.parse(task.ended_at) : now()) - Date.parse(task.started_at) : undefined);
	const params = $derived({ path: { id: task.id } });
	let step = $state<'view' | 'review' | 'cancel' | 'retry'>('view');
	let note = $state('');
	const action = new Action();
	// A link comes from an AI, so only web pages are opened, and always in a separate tab.
	const links = $derived(task.links.filter((link) => /^https?:\/\//.test(link) && !task.results?.some((r) => r.text === link)));

	async function review(passed: boolean) {
		const saved = await action.run(async () => {
			await call(api.POST('/v1/tasks/{id}/review', { params, body: { passed, note: note.trim() || undefined } }));
		});
		if (saved) step = 'view';
	}
	async function cancel() {
		if (await action.run(async () => void (await call(api.POST('/v1/tasks/{id}/cancel', { params }))))) step = 'view';
	}
	const account = $derived(live.accounts.get(task.account.id));
</script>

{#if step === 'retry'}
	<RetryDialog {task} onclose={() => (step = 'view')} />
{:else}
	<Dialog title={task.title} tone={step === 'cancel' ? 'danger' : 'neutral'} {onclose}>
		<Status tone={look.tone} icon={look.icon}>{look.label}</Status>
		{#if task.waiting_for}<p>{waitingFor[task.waiting_for]}</p>{/if}
		{#if task.error}<Alert tone={task.status === 'waiting_input' ? 'warning' : 'danger'} title={task.error} />{/if}
		<dl>
			<Meta label="Server" value={task.server.name} />
			<Meta label="Folder" value={task.working_directory} />
			{#if task.mcps?.length}<Meta label="MCP" value={task.mcps.map((m) => m.name).join(', ')} />{/if}
			{#if task.skills?.length}<Meta label="Skill" value={task.skills.join(', ')} />{/if}
			{#if task.branch}<Meta label="Branch" value={task.branch} />{/if}
			{#if task.started_at}<Meta label="Mulai" value={when(task.started_at)} />{/if}
			{#if spent !== undefined}<Meta label="Lama" value={duration(spent)} />{/if}
			<Meta label="Token" value={task.started_at ? tokens(task.usage?.total_tokens) : 'Belum ada'} />
			{#if task.attempt > 1}<Meta label="Percobaan" value={String(task.attempt)} />{/if}
		</dl>
		{#if report(task)}<div><h3 class="caption">Laporan</h3><p class="text">{report(task)}</p></div>{/if}
		{#if task.results?.length}<div><h3 class="caption">Hasil kerja menurut AI</h3><Results results={task.results} server={task.server.id} /></div>{/if}
		{#each links as link (link)}<a class="link" href={link} target="_blank" rel="noopener noreferrer">{link}</a>{/each}
		{#if task.instructions || task.instructions_file}
			<details>
				<summary>Instruksi untuk AI</summary>
				<p class="text">{task.instructions || `Ada di file ${task.instructions_file}`}</p>
			</details>
		{/if}
		{#if task.criteria}<div><h3 class="caption">Dianggap selesai kalau</h3><p class="text">{task.criteria}</p></div>{/if}
		{#if task.check_command}
			<div>
				<h3 class="caption">Command pemeriksaan</h3>
				<p class="mono text">{task.check_command}</p>
				{#if task.check}
					<Status tone={task.check.exit_code === 0 ? 'success' : task.check.exit_code === null ? 'neutral' : 'danger'} icon={task.check.exit_code === 0 ? 'check' : task.check.exit_code === null ? 'help' : 'close'}>
						{task.check.exit_code === null ? 'Hasilnya tidak pasti' : `Keluar dengan kode ${task.check.exit_code}`}, {when(task.check.at)}
					</Status>
					{#if task.check.output}<pre>{task.check.output}</pre>{/if}
				{/if}
			</div>
		{/if}
		<div>
			<h3 class="caption">Profil</h3>
			<p>{providers[task.provider]}, {task.account.name}</p>
			{#if task.account_reason}<p class="caption">{task.account_reason}</p>{/if}
			{#if task.backup_account && task.status === 'queued'}<p class="caption">Kalau penuh, memakai {task.backup_account.name}.</p>{/if}
		</div>
		<div>
			<h3 class="caption">Model</h3>
			<p>{modelName(task)}{task.effort ? `, effort ${task.effort}` : ''}</p>
			{#if task.model && task.model_used && task.model_used !== task.model}<p class="caption">Yang diminta {task.model}</p>{/if}
			{#if task.model_reason}<p class="caption">{task.model_reason}</p>{/if}
		</div>
		{#if step === 'review'}
			<TextArea label="Catatan" hint="Opsional. AI di chat ikut membacanya." maxlength={5000} bind:value={note} />
		{:else if step === 'cancel'}
			<p>Batalkan tugas ini? Agent yang sedang berjalan diakhiri. Perubahan file yang sudah dibuat tidak dibatalkan, dan tugas yang menunggunya tetap menunggu.</p>
		{/if}
		{#if action.error}<Alert tone="danger" title={action.error} />{/if}
		{#snippet actions()}
			{#if step === 'review'}
				<Button kind="ghost" icon="arrow_back" onclick={() => (step = 'view')}>Kembali</Button>
				<Button icon="close" busy={action.busy} onclick={() => review(false)}>Belum benar</Button>
				<Button kind="primary" icon="check" busy={action.busy} onclick={() => review(true)}>Sudah benar</Button>
			{:else if step === 'cancel'}
				<Button kind="ghost" icon="arrow_back" onclick={() => (step = 'view')}>Kembali</Button>
				<Button kind="danger" icon="close" busy={action.busy} onclick={cancel}>Batalkan tugas</Button>
			{:else}
				<Button kind="ghost" icon="close" onclick={onclose}>Tutup</Button>
				{#if mayControl}
					{#if cancellable(task)}<Button icon="stop_circle" onclick={() => (step = 'cancel')}>Batalkan</Button>{/if}
					{#if retryable(task)}<Button icon="refresh" onclick={() => (step = 'retry')}>Ulangi</Button>{/if}
					{#if reviewable(task)}<Button icon="visibility" onclick={() => (step = 'review')}>Nyatakan hasil</Button>{/if}
				{/if}
				{#if task.status === 'waiting_login' && account?.can_manage}
					<Button kind="primary" icon="login" href="/akun-ai/login?account={task.account.id}&server={task.server.id}">Login</Button>
				{:else if task.session}
					<Button kind="primary" icon="terminal" href="/sesi/{task.session.id}">{task.status === 'waiting_input' ? 'Jawab di terminal' : 'Buka terminal'}</Button>
				{/if}
			{/if}
		{/snippet}
	</Dialog>
{/if}

<style>
	dl { display: flex; flex-wrap: wrap; gap: var(--space-3) var(--space-6); }
	.text { white-space: pre-line; overflow-wrap: anywhere; }
	.link { overflow-wrap: anywhere; }
	summary { color: var(--brand); cursor: pointer; }
	pre { max-height: 220px; overflow: auto; margin-top: var(--space-2); padding: var(--space-3); background: var(--bg); font: 400 12px/1.6 var(--font-mono); white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
