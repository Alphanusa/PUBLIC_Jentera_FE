<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Field from '#lib/ui/Field.svelte';
	import type { IconName } from '#lib/ui/icons.ts';

	type Props = {
		title: string;
		field: string;
		hint?: string;
		label: string;
		icon: IconName;
		value: string;
		/** Why the text cannot be used, or undefined when it can. */
		check: (value: string) => string | undefined;
		/** Offers to replace what is in the way. Left out where that makes no sense. */
		canReplace?: boolean;
		onconfirm: (value: string, overwrite: boolean) => Promise<void>;
		onclose: () => void;
	};
	let { title, field, hint, label, icon, value: initial, check, canReplace = false, onconfirm, onclose }: Props = $props();

	const action = new Action();
	let value = $state((() => initial)());
	let problem = $state<string>();
	/** The exact text that was refused. Another one has to be tried without replacing first. */
	let taken = $state<string>();
	const id = $props.id();
	const replacing = $derived(canReplace && taken === value);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const wanted = value;
		problem = check(wanted);
		if (problem) return;
		const overwrite = replacing;
		if (await action.run(() => onconfirm(wanted, overwrite))) onclose();
		else taken = action.code === 'file_exists' ? wanted : undefined;
	}
</script>

<Dialog {title} tone={replacing ? 'warning' : 'neutral'} {onclose}>
	<form {id} onsubmit={submit} novalidate>
		<Field label={field} {hint} error={problem} autocapitalize="off" autocomplete="off" spellcheck="false" maxlength={4096} bind:value />
	</form>
	{#if replacing}
		<Alert tone="warning" title="Sudah ada yang memakai nama ini">Kalau dilanjutkan, yang lama diganti dan tidak bisa dikembalikan.</Alert>
	{:else if action.error}
		<Alert tone="danger" title={action.error} />
	{/if}
	{#snippet actions()}
		<Button kind="ghost" icon="close" onclick={onclose}>Batal</Button>
		<Button kind={replacing ? 'danger' : 'primary'} {icon} type="submit" form={id} busy={action.busy}>{replacing ? 'Timpa' : label}</Button>
	{/snippet}
</Dialog>
