<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Action } from '#lib/action.svelte.ts';
	import Alert from './Alert.svelte';
	import Button from './Button.svelte';
	import Dialog from './Dialog.svelte';
	import type { IconName } from './icons';

	type Props = {
		title: string;
		label: string;
		icon: IconName;
		danger?: boolean;
		disabled?: boolean;
		/** The dialog closes when this succeeds and shows the error when it does not. */
		onconfirm: () => Promise<void>;
		onclose: () => void;
		children: Snippet;
	};
	let { title, label, icon, danger = false, disabled = false, onconfirm, onclose, children }: Props = $props();
	const action = new Action();

	async function confirm() {
		if (await action.run(onconfirm)) onclose();
	}
</script>

<Dialog {title} tone={danger ? 'danger' : 'neutral'} {onclose}>
	{@render children()}
	{#if action.error}<Alert tone="danger" title={action.error} />{/if}
	{#snippet actions()}
		<Button kind="ghost" icon="close" onclick={onclose}>Batal</Button>
		<Button kind={danger ? 'danger' : 'primary'} {icon} {disabled} busy={action.busy} onclick={confirm}>{label}</Button>
	{/snippet}
</Dialog>
