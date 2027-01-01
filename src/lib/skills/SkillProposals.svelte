<script lang="ts">
	import { live } from '#lib/live.svelte.ts';
	import Badge from '#lib/ui/Badge.svelte';
	import Button from '#lib/ui/Button.svelte';
	import { originOf } from './skill';
</script>

<!-- What an AI wrote is only answered on the page of the skill, where all of it can be read. -->
{#each live.proposals as skill (skill.id)}
	{const proposal = $derived(skill.proposal!)}
	<article class="panel" aria-label="Usulan skill {skill.name}">
		<div class="what">
			<h3>{proposal.agent ? 'Worker' : 'AI'} {skill.active ? `mau mengubah skill ${skill.name}` : `mengusulkan skill baru: ${skill.name}`}</h3>
			<p class="caption">{originOf(proposal)}</p>
			{#if proposal.reason}<p><span class="muted">Alasan menurut AI:</span> {proposal.reason}</p>{/if}
		</div>
		{#if proposal.scripts}<Badge tone="warning">Berisi script</Badge>{/if}
		<Button kind="primary" icon="visibility" href="/skill/{skill.id}">Periksa</Button>
	</article>
{/each}

<style>
	article { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3) var(--space-6); border-color: var(--warning); }
	.what { display: flex; flex: 1 1 360px; flex-direction: column; gap: var(--space-1); min-width: 0; overflow-wrap: anywhere; }
</style>
