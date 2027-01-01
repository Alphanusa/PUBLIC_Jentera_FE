<script lang="ts">
	import { live } from '#lib/live.svelte.ts';
	import { when } from '#lib/text.ts';
	import Badge from '#lib/ui/Badge.svelte';
	import Button from '#lib/ui/Button.svelte';
</script>

<!-- What an AI wrote is only answered on the page of the skill, where all of it can be read. -->
{#each live.proposals as skill (skill.id)}
	{const proposal = $derived(skill.proposal!)}
	<article class="panel" aria-label="Usulan skill {skill.name}">
		<div class="what">
			<h3>{skill.active ? `AI mau mengubah skill ${skill.name}` : `AI mengusulkan skill baru: ${skill.name}`}</h3>
			<p class="caption">{[proposal.app.name, proposal.chat.name && `chat ${proposal.chat.name}`, when(proposal.created_at)].filter(Boolean).join(', ')}</p>
			<p><span class="muted">Alasan menurut AI:</span> {proposal.reason}</p>
		</div>
		{#if proposal.scripts}<Badge tone="warning">Berisi script</Badge>{/if}
		<Button kind="primary" icon="visibility" href="/skill/{skill.id}">Periksa</Button>
	</article>
{/each}

<style>
	article { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3) var(--space-6); border-color: var(--warning); }
	.what { display: flex; flex: 1 1 360px; flex-direction: column; gap: var(--space-1); min-width: 0; overflow-wrap: anywhere; }
</style>
