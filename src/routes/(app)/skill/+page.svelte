<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type Skill } from '#lib/api/client.ts';
	import { skillWorker } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import SkillProposals from '#lib/skills/SkillProposals.svelte';
	import Alert from '#lib/ui/Alert.svelte';
	import Badge from '#lib/ui/Badge.svelte';
	import Button from '#lib/ui/Button.svelte';
	import PageHead from '#lib/ui/PageHead.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';
	import { user } from '#lib/user.svelte.ts';

	const allowed = $derived(user.can('mcp:manage'));
	const skills = $derived([...live.skills.values()].filter((skill) => skill.active).sort((a, b) => a.name.localeCompare(b.name)));
	let roles = $state.raw<{ leader: string; worker: string }>();
	const loading = new Action();
	const load = () => loading.run(async () => { roles = (await call(api.GET('/v1/skills'))).data.roles; });
	if (user.can('mcp:manage')) void load();

	const switching = new Action();
	async function enable(skill: Skill, enabled: boolean) {
		const saved = await switching.run(async () => live.put.skill((await call(api.PUT('/v1/skills/{id}/enabled', { params: { path: { id: skill.id } }, body: { enabled } }))).data));
		// The switch must show what is in force, and only a new object puts it back.
		if (!saved) live.put.skill({ ...skill });
	}
</script>

<div class="page">
	<PageHead title="Skill" subtitle="Panduan untuk AI yang mengerjakan tugasmu. Setiap AI hanya mendapat skill yang dibutuhkannya">
		{#snippet actions()}
			{#if allowed}<Button kind="primary" icon="add" href="/skill/baru">Tambah skill</Button>{/if}
		{/snippet}
	</PageHead>
	{#if !allowed}
		<Alert tone="warning" title="Akunmu tidak punya izin mengatur skill">Izin yang dibutuhkan: mcp:manage.</Alert>
	{:else}
		<SkillProposals />
		{#if loading.error}
			<Alert tone="danger" title={loading.error}><Button kind="ghost" icon="refresh" onclick={load}>Coba lagi</Button></Alert>
		{/if}
		{#if switching.error}<Alert tone="danger" title={switching.error} />{/if}
		<section class="panel" aria-labelledby="skillmu">
			<h2 id="skillmu">Skill milikmu</h2>
			{#each skills as skill (skill.id)}
				<article aria-label={skill.name} class={{ off: !skill.enabled }}>
					<div class="what">
						<h3><a href="/skill/{skill.id}">{skill.name}</a></h3>
						<p class="caption about">{skill.about}</p>
					</div>
					<div class="row">
						{#if skill.scripts}<Badge tone="neutral">Berisi script</Badge>{/if}
						{#if skill.worker !== 'never'}<Badge tone={skill.worker === 'always' ? 'info' : 'neutral'}>{skillWorker[skill.worker].label}</Badge>{/if}
						{#if skill.leader}<Badge tone="neutral">Untuk leader</Badge>{/if}
					</div>
					<Toggle label={skill.enabled ? 'Aktif' : 'Nonaktif'} disabled={switching.busy} bind:checked={() => skill.enabled, (on) => void enable(skill, on)} />
				</article>
			{:else}
				{#if live.loaded}<p class="muted">Belum ada. Tambahkan dari folder skill yang sudah kamu punya, seperti ponytail atau caveman, atau tulis sendiri.</p>{/if}
			{/each}
			<p class="caption">Skill yang nonaktif tetap tersimpan, tetapi tidak terlihat oleh AI mana pun. Perubahan berlaku untuk agent yang dimulai setelahnya.</p>
		</section>
		{#if roles}
			<section class="panel stack" aria-labelledby="bawaan">
				<div>
					<h2 id="bawaan">Panduan bawaan Jentera</h2>
					<p class="muted">Selalu dipakai, dan tidak bisa diubah. Leader adalah AI yang chat denganmu. Worker adalah Codex atau Claude Code yang dimulainya.</p>
				</div>
				<details><summary>Panduan leader</summary><pre>{roles.leader}</pre></details>
				<details><summary>Panduan worker</summary><pre>{roles.worker}</pre></details>
			</section>
		{/if}
	{/if}
</div>

<style>
	article { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3) var(--space-6); padding: var(--space-4) 0; border-top: 1px solid var(--border); }
	article:first-of-type { border: 0; }
	.what { flex: 1 1 280px; min-width: 0; overflow-wrap: anywhere; }
	.off .what, .off .row { opacity: 0.6; }
	.about { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
	summary { color: var(--brand); font-weight: 500; cursor: pointer; }
	pre { margin: var(--space-3) 0 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 400 12px/1.6 var(--font-mono); font-variant-ligatures: none; }
</style>
