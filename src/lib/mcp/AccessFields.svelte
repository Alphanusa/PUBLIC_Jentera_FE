<script lang="ts">
	import { api, call, type GitApp, type MCP } from '#lib/api/client.ts';
	import { accountName } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import Choice from '#lib/ui/Choice.svelte';
	import TextArea from '#lib/ui/TextArea.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';
	import { user } from '#lib/user.svelte.ts';
	import type { AccessForm } from './access';

	/** `owner` is whose connection it is: only their MCP servers and repos can be used by it. */
	let { form = $bindable(), app, owner = user.me?.id }: { form: AccessForm; app: string; owner?: string } = $props();
	const id = $props.id();
	const servers = $derived([...live.servers.values()].sort((a, b) => a.name.localeCompare(b.name)));
	const accounts = $derived([...live.accounts.values()].filter((a) => a.can_use || form.accountIds[a.id]));
	let all = $state.raw<MCP[]>([]);
	let apps = $state.raw<GitApp[]>([]);
	const mcps = $derived(all.filter((m) => m.owner.id === owner));
	// Without the list, what was picked before stays as it is.
	void call(api.GET('/v1/mcps')).then(({ data }) => (all = data), () => {});
	void call(api.GET('/v1/git/apps')).then(({ data }) => (apps = data), () => {});
	/** Also what was picked before and GitHub does not show any more. */
	const repos = $derived([...new Set([...apps.filter((a) => a.owner.id === owner).flatMap((a) => a.repos.map((r) => r.name)), ...Object.keys(form.repoNames)])].sort());
</script>

<fieldset>
	<legend>Server yang boleh dibuka</legend>
	<Choice name="{id}-server" value="all" icon="dns" label="Semua server" detail="Termasuk server yang kamu tambahkan nanti" bind:group={form.servers} />
	<Choice name="{id}-server" value="some" icon="check" label="Server tertentu" detail={form.servers === 'some' ? undefined : 'Pilih satu per satu'} bind:group={form.servers} />
	{#if form.servers === 'some'}
		<div class="picks">
			{#each servers as server (server.id)}
				<Toggle label={server.name} bind:checked={() => !!form.serverIds[server.id], (on) => (form.serverIds[server.id] = on)} />
			{:else}
				<p class="muted">Belum ada server.</p>
			{/each}
		</div>
	{/if}
</fieldset>
<fieldset>
	<legend>Folder yang boleh dibuka</legend>
	<Choice name="{id}-folder" value="all" icon="folder_open" label="Semua folder" bind:group={form.folders} />
	<Choice name="{id}-folder" value="some" icon="check" label="Folder tertentu" detail="Command di terminal hanya dibatasi tempat mulainya" bind:group={form.folders} />
	{#if form.folders === 'some'}
		<div class="more">
			<Toggle label="Folder project di setiap server" bind:checked={form.projectFolder} />
			<TextArea label="Folder lain" hint="Opsional, satu folder per baris. Berlaku untuk semua chat di {app}." placeholder="/srv" rows={2} bind:value={form.folderPaths} />
		</div>
	{/if}
</fieldset>
<fieldset>
	<legend>Yang boleh dilakukan</legend>
	<Toggle label="Membuka terminal dan menjalankan command" bind:checked={form.capabilities.terminal} />
	<Toggle label="Membaca, menulis, dan menghapus file" bind:checked={form.capabilities.files} />
	<Toggle label="Membagi tugas ke Codex dan Claude Code" disabled={!form.capabilities.terminal} bind:checked={() => form.capabilities.terminal && form.capabilities.agent, (on) => (form.capabilities.agent = on)} />
</fieldset>
{#if form.capabilities.terminal && form.capabilities.agent && accounts.length}
	<fieldset>
		<legend>Profil AI yang boleh dipakai</legend>
		<Toggle label="Semua profilku" bind:checked={() => form.accounts === 'all', (on) => (form.accounts = on ? 'all' : 'some')} />
		{#if form.accounts === 'some'}
			<div class="picks">
				{#each accounts as account (account.id)}
					<Toggle label={accountName(account)} bind:checked={() => !!form.accountIds[account.id], (on) => (form.accountIds[account.id] = on)} />
				{/each}
			</div>
		{/if}
	</fieldset>
{/if}
{#if form.capabilities.terminal && (repos.length || form.repos === 'all')}
	<fieldset>
		<legend>Repo GitHub yang boleh dibuka git</legend>
		<Toggle label="Semua repo yang terhubung, termasuk yang ditambahkan nanti" bind:checked={() => form.repos === 'all', (on) => (form.repos = on ? 'all' : 'some')} />
		{#if form.repos === 'some'}
			<div class="picks">
				{#each repos as repo (repo)}
					<Toggle label={repo} bind:checked={() => !!form.repoNames[repo], (on) => (form.repoNames[repo] = on)} />
				{/each}
			</div>
			<p class="caption">Repo lain ditanyakan dulu ke kamu saat git di sana memakainya.</p>
		{/if}
	</fieldset>
{/if}
{#if mcps.length}
	<fieldset>
		<legend>MCP lain yang boleh dipakai</legend>
		<Toggle label="Semua MCP-ku, termasuk yang ditambahkan nanti" bind:checked={() => form.mcps === 'all', (on) => (form.mcps = on ? 'all' : 'some')} />
		{#if form.mcps === 'some'}
			<div class="picks">
				{#each mcps as mcp (mcp.id)}
					<Toggle label={mcp.name} bind:checked={() => !!form.mcpIds[mcp.id], (on) => (form.mcpIds[mcp.id] = on)} />
				{/each}
			</div>
		{/if}
	</fieldset>
{/if}

<style>
	fieldset { display: flex; flex-direction: column; gap: var(--space-2); padding: 0; border: 0; min-width: 0; }
	legend { padding: 0 0 var(--space-2); font: 600 12px/1.4 var(--font-sans); }
	.more { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-2) var(--space-3); }
	.picks { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: var(--space-2); max-height: 280px; padding: var(--space-2) var(--space-3); overflow: auto; overflow-wrap: anywhere; }
</style>
