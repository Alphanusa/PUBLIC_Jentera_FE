<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		title: string;
		tone?: 'neutral' | 'warning' | 'danger';
		onclose: () => void;
		children: Snippet;
		actions: Snippet;
	};
	let { title, tone = 'neutral', onclose, children, actions }: Props = $props();
	const id = $props.id();

	// showModal gives the focus trap, Escape, and the inert background for free.
	function modal(node: HTMLDialogElement) {
		node.showModal();
		return () => node.close();
	}
</script>

<dialog {@attach modal} class={tone} aria-labelledby={id} oncancel={(e) => { e.preventDefault(); onclose(); }}>
	<h2 {id}>{title}</h2>
	{@render children()}
	<div class="row end">{@render actions()}</div>
</dialog>

<style>
	dialog {
		width: min(600px, calc(100vw - 32px));
		max-height: calc(100dvh - 32px);
		overflow: auto;
		margin: auto;
		padding: var(--space-6);
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
	}
	dialog[open] {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}
	dialog::backdrop { background: #0a1418b8; }
	h2 { font-size: 24px; line-height: 1.3; letter-spacing: -0.25px; overflow-wrap: anywhere; }
	.warning { border-color: var(--warning); }
	.danger { border-color: var(--danger); }
</style>
