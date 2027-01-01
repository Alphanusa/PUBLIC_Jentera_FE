<script lang="ts">
	import type { AuditEvent } from '#lib/api/client.ts';
	import { auditActions, outcomes } from '#lib/labels.ts';
	import { revealHidden } from '#lib/text.ts';
	import Icon from '#lib/ui/Icon.svelte';
	import Status from '#lib/ui/Status.svelte';

	/** `compact` leaves out who did it and in which session, where all have the same. */
	let { events, compact = false }: { events: AuditEvent[]; compact?: boolean } = $props();

	const today = new Date().toDateString();
	function when(iso: string) {
		const date = new Date(iso);
		const time = date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
		if (date.toDateString() === today) return time;
		return `${date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} ${time}`;
	}

	/** The most useful part of the details: what was run, or why. */
	function detail(event: AuditEvent): string {
		const parts = ['command', 'tool', 'label', 'account', 'repo', 'reason', 'note', 'error'].map((key) => event.details[key]);
		if (event.details.arguments !== undefined) parts.splice(2, 0, JSON.stringify(event.details.arguments));
		if (Array.isArray(event.details.fields)) parts.push(`Diubah: ${event.details.fields.join(', ')}`);
		if (event.details.for_chat) parts.push('Untuk seluruh chat itu');
		return parts
			.filter((part) => typeof part === 'string' && part)
			.map((part) => revealHidden(part as string).map((s) => (s.hidden ? `[${s.text}]` : s.text)).join(''))
			.join(' · ');
	}
	const mcp = ({ details }: AuditEvent) => (details.mcp && typeof details.mcp === 'object' && 'name' in details.mcp ? ` di ${details.mcp.name}` : '');
</script>

<ul class={{ compact }}>
	{#each events as event (event.id)}
		{const outcome = $derived(outcomes[event.outcome])}
		<li>
			<time class="mono" datetime={event.created_at}>{when(event.created_at)}</time>
			{#if !compact}<span class="actor"><Icon name={event.actor ? 'person' : 'hub'} />{event.actor?.name ?? 'Jentera'}</span>{/if}
			<span class="what">
				{auditActions[event.action] ?? event.action}{mcp(event)}
				<span class="caption">{detail(event)}</span>
			</span>
			{#if !compact}<span class="muted session">{event.session?.name ?? ''}</span>{/if}
			<span class="mono server">{event.server?.name ?? ''}</span>
			<Status tone={outcome.tone} icon={outcome.icon}>{outcome.label}</Status>
		</li>
	{/each}
</ul>

<style>
	ul { padding: 0; list-style: none; }
	li { display: grid; grid-template-columns: 120px 160px minmax(0, 1fr) 160px 120px 80px; align-items: center; gap: var(--space-4); min-height: 64px; padding: var(--space-2) var(--space-4); }
	.compact li { grid-template-columns: 120px minmax(0, 1fr) 120px 80px; min-height: 48px; }
	time, .server { font-size: 12px; color: var(--text-secondary); }
	li > * { min-width: 0; overflow-wrap: anywhere; }
	.actor { display: flex; align-items: center; gap: var(--space-3); font-weight: 500; }
	.what .caption { display: block; max-height: 3em; overflow: hidden; }

	@media (max-width: 1100px) {
		li { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-3); padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--border); }
		.what { flex: 1 0 100%; order: -1; }
		.session:empty, .server:empty { display: none; }
	}
</style>
