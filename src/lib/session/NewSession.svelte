<script lang="ts">
	import { goto } from '$app/navigation';
	import { Action } from '#lib/action.svelte.ts';
	import { limitsOf, tightest } from '#lib/ai/limits.ts';
	import { api, call, serverNow } from '#lib/api/client.ts';
	import { accountRule, providers } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Select from '#lib/ui/Select.svelte';
	import { openTerminal } from './open';

	let { onclose }: { onclose: () => void } = $props();

	const options = $derived(
		[...live.servers.values()]
			.filter((s) => s.status === 'connected')
			.sort((a, b) => a.name.localeCompare(b.name))
			.map((s) => ({ value: s.id, label: s.name }))
	);
	let picked = $state('');
	const server_id = $derived(options.some((o) => o.value === picked) ? picked : (options[0]?.value ?? ''));
	let program = $state<'terminal' | 'codex' | 'claude'>('terminal');
	let name = $state('');
	let folder = $state('');
	let purpose = $state('');
	const action = new Action();
	const formId = $props.id();

	const accounts = $derived([...live.accounts.values()].filter((a) => a.can_use && a.servers.some((s) => s.server.id === server_id)));
	/** The accounts of a server in its own order of priority. */
	let priority = $state.raw<{ server: string; ids: string[] }>();
	$effect(() => {
		const id = server_id;
		if (program === 'terminal' || priority?.server === id) return;
		// Without an answer the accounts keep their own order, which is good enough to choose from.
		call(api.GET('/v1/servers/{id}/ai', { params: { path: { id } } })).then(
			({ data }) => { if (id === server_id) priority = { server: id, ids: data.accounts.filter((a) => a.enabled).map((a) => a.id) }; },
			() => {}
		);
	});
	const rank = (id: string) => {
		const found = priority?.server === server_id ? priority.ids.indexOf(id) : -1;
		return found < 0 ? Infinity : found;
	};
	const offered = $derived(
		accounts.filter((a) => a.provider === program).sort((a, b) => (rank(a.id) === rank(b.id) ? 0 : rank(a.id) - rank(b.id)))
	);
	let wanted = $state('');
	/** The first one that is signed in and free is chosen, so the usual case needs no choice. */
	const ready = (id: string) => {
		const account = live.accounts.get(id);
		return account?.servers.find((s) => s.server.id === server_id)?.status === 'logged_in' && account.active.length < account.max_sessions;
	};
	const account = $derived(offered.find((a) => a.id === wanted) ?? offered.find((a) => ready(a.id)) ?? offered[0]);
	// Without a choice the CLI picks a model by itself, which is refused when only some are allowed.
	let model = $derived(account?.default_model ?? account?.models[0]?.id ?? '');
	const effortsOf = $derived(account?.models.find((m) => m.id === model)?.efforts ?? []);
	let chosenEffort = $state('');
	// A choice for another model may not exist here.
	const effort = $derived(effortsOf.includes(chosenEffort) ? chosenEffort : '');

	function stateOf(id: string): string {
		const found = live.accounts.get(id);
		const at = found?.servers.find((s) => s.server.id === server_id);
		if (!found || !at) return '';
		if (at.status === 'logged_out') return 'Belum login di server ini';
		if (at.status === 'other_account') return 'Login dengan email lain di server ini';
		if (at.status === 'expired') return 'Login di server ini sudah habis';
		if (at.status === 'cli_missing') return `${providers[found.provider]} belum terpasang di server ini`;
		const limit = tightest(limitsOf(found, serverNow()));
		const used = limit ? `, limit ${limit.label} terpakai ${limit.used}%` : '';
		if (found.active.length >= found.max_sessions) return `Sedang dipakai ${found.active[0].session.name}${used}`;
		if (found.chat_connections.length) return `Sedang dipakai chat di ${found.chat_connections[0].name}${used}`;
		return `Sedang bebas${used}`;
	}
	const accountCount = (provider: 'codex' | 'claude') => accounts.filter((a) => a.provider === provider).length;

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const opened = await action.run(async () => {
			if (program === 'terminal') {
				return openTerminal({
					server_id,
					name: name.trim(),
					working_directory: folder.trim() || undefined,
					purpose: purpose.trim() || undefined
				});
			}
			if (!account) return;
			const body = {
				server_id,
				account_id: account.id,
				model: model || null,
				effort: effort || null,
				name: name.trim() || undefined,
				working_directory: folder.trim(),
				prompt: purpose.trim() || undefined
			};
			const { data } = await call(api.POST('/v1/ai/runs', { body }));
			live.put.session(data);
			await goto(`/sesi/${data.id}`);
		});
		if (opened) onclose();
	}
</script>

<Dialog title="Mulai sesi" {onclose}>
	{#if options.length === 0}
		<Alert tone="warning" title="Belum ada server yang terhubung">Hubungkan server dulu dari halaman Server.</Alert>
	{:else}
		<form class="stack" id={formId} onsubmit={submit}>
			<Select label="Server" hint="Pilihan profil mengikuti server ini" {options} bind:value={() => server_id, (value) => (picked = value)} />
			<div class="programs">
				<Choice name="program" value="terminal" icon="terminal" label="Terminal" detail="Shell biasa" bind:group={program} />
				{#each ['codex', 'claude'] as const as provider (provider)}
					<Choice name="program" value={provider} icon="smart_toy" label={providers[provider]} detail="{accountCount(provider)} profil" bind:group={program} />
				{/each}
			</div>
			{#if program !== 'terminal'}
				{#if account}
					<fieldset>
						<legend>Pakai profil</legend>
						{#each offered as item (item.id)}
							<Choice name="profil" value={item.id} icon={item.kind === 'subscription' ? 'person' : 'badge'} label={item.label} detail={[stateOf(item.id), accountRule(item)].filter(Boolean).join('. ')} group={account.id} onchange={() => (wanted = item.id)} />
						{/each}
					</fieldset>
					{#if account.models.length}
						<Select label="Model" options={account.models.map((m) => ({ value: m.id, label: m.id === account.default_model ? `${m.id}, default profil ini` : m.id }))} bind:value={model} />
					{/if}
					{#if effortsOf.length}
						<Select label="Effort" options={[{ value: '', label: 'Bawaan model' }, ...effortsOf.map((e) => ({ value: e, label: e }))]} bind:value={() => effort, (value) => (chosenEffort = value)} />
					{/if}
				{:else}
					<Alert tone="info" title="Belum ada profil {providers[program]} untuk server ini"><a href="/akun-ai">Tambahkan di Akun AI</a>.</Alert>
				{/if}
			{/if}
			<Field
				label="Folder kerja"
				hint={program === 'terminal' ? 'Opsional, path lengkap. Kosong berarti folder home.' : `Path lengkap, tempat AI mulai bekerja. Folder project di sini: ${live.servers.get(server_id)?.project_folder}`}
				required={program !== 'terminal'}
				maxlength={4096}
				autocapitalize="off"
				spellcheck="false"
				error={action.fields.working_directory}
				bind:value={folder}
			/>
			<Field label="Nama sesi" hint="Opsional" maxlength={100} error={action.fields.name} bind:value={name} />
			<Field
				label={program === 'terminal' ? 'Tujuan' : 'Perintah pertama'}
				hint="Opsional"
				maxlength={5000}
				error={action.fields.purpose ?? action.fields.prompt}
				bind:value={purpose}
			/>
		</form>
	{/if}
	{#if action.error}<Alert tone="danger" title={action.error} />{/if}
	{#if (action.code === 'account_logged_out' || action.code === 'other_account') && account?.can_manage}
		<a href="/akun-ai/login?account={account.id}&server={server_id}">Login {providers[account.provider]}, {account.label} dulu</a>
	{/if}
	{#snippet actions()}
		<Button kind="ghost" icon="close" onclick={onclose}>Batal</Button>
		<Button kind="primary" icon={program === 'terminal' ? 'terminal' : 'play_arrow'} type="submit" form={formId} disabled={!server_id || (program !== 'terminal' && !account)} busy={action.busy}>
			{program === 'terminal' ? 'Buka terminal' : 'Mulai sesi'}
		</Button>
	{/snippet}
</Dialog>

<style>
	.programs { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-3); }
	fieldset { display: flex; flex-direction: column; gap: var(--space-2); padding: 0; border: 0; }
	legend { padding: 0 0 var(--space-2); font: 600 12px/1.4 var(--font-sans); }
</style>
