<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call, type AIAccount, type AIModel } from '#lib/api/client.ts';
	import { accountName } from '#lib/labels.ts';
	import { live } from '#lib/live.svelte.ts';
	import { when } from '#lib/text.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Field from '#lib/ui/Field.svelte';
	import Select from '#lib/ui/Select.svelte';
	import Toggle from '#lib/ui/Toggle.svelte';

	let { account, onclose }: { account: AIAccount; onclose: () => void } = $props();

	const start = (() => account)();
	let models = $state.raw<AIModel[]>([]);
	let fetchedAt = $state<string | null>();
	/** What is allowed: the model, and the efforts to allow. An empty list allows every effort. */
	let allowed = $state<Record<string, string[]>>(Object.fromEntries(start.models.map((m) => [m.id, m.efforts])));
	let first = $state(start.default_model ?? '');
	let extra = $state('');
	const loading = new Action();
	const saving = new Action();
	const params = $derived({ path: { id: account.id } });

	const load = (refresh = false) =>
		loading.run(async () => {
			const { data } = await call(api.GET('/v1/ai/accounts/{id}/models', { params: { ...params, query: refresh ? { refresh } : {} } }));
			models = data.models;
			fetchedAt = data.fetched_at;
		});
	void load();

	const plain = (id: string): AIModel => ({ id, name: id, description: '', efforts: [] });
	const shown = $derived([...models, ...Object.keys(allowed).filter((id) => !models.some((m) => m.id === id)).map(plain)]);
	const options = $derived([{ value: '', label: 'Belum dipilih' }, ...shown.filter((m) => allowed[m.id]).map((m) => ({ value: m.id, label: m.name }))]);

	function toggle(id: string, on: boolean) {
		if (on) allowed[id] = [];
		else {
			delete allowed[id];
			if (first === id) first = '';
		}
	}
	function toggleEffort(model: AIModel, effort: string, on: boolean) {
		const now = allowed[model.id].length ? allowed[model.id] : model.efforts;
		const next = on ? [...now, effort] : now.filter((e) => e !== effort);
		// At least one has to stay, because an empty list means all of them.
		if (next.length) allowed[model.id] = next.length === model.efforts.length ? [] : next;
	}
	function add(event: SubmitEvent) {
		event.preventDefault();
		const id = extra.trim();
		if (id && !allowed[id]) allowed[id] = [];
		extra = '';
	}

	async function save() {
		const saved = await saving.run(async () => {
			const body = {
				models: shown.filter((m) => allowed[m.id]).map((m) => ({ id: m.id, efforts: allowed[m.id] })),
				default_model: first || null
			};
			live.put.account((await call(api.PATCH('/v1/ai/accounts/{id}', { params, body }))).data);
		});
		if (saved) onclose();
	}
</script>

<Dialog title="Model di {accountName(account)}" {onclose}>
	<p class="muted" role="status">
		{Object.keys(allowed).length ? 'AI di chat hanya bisa memakai model yang menyala buat tugas.' : 'Tidak ada yang dipilih, jadi AI di chat boleh memakai semua model.'}
	</p>
	{#if loading.error}<Alert tone="danger" title={loading.error} />{/if}
	{#each shown as model (model.id)}
		<div class="model">
			<Toggle label={model.description ? `${model.name}, ${model.description}` : model.name} bind:checked={() => !!allowed[model.id], (on) => toggle(model.id, on)} />
			{#if allowed[model.id] && model.efforts.length > 1}
				<fieldset>
					<legend class="caption">Effort</legend>
					{#each model.efforts as effort (effort)}
						<label>
							<input
								type="checkbox"
								bind:checked={() => !allowed[model.id].length || allowed[model.id].includes(effort), (on) => toggleEffort(model, effort, on)}
							/>{effort}
						</label>
					{/each}
				</fieldset>
			{/if}
		</div>
	{:else}
		<p class="muted" role="status">{loading.busy ? 'Mengambil daftar model' : 'Belum ada model. Login dulu di salah satu server, lalu ambil ulang.'}</p>
	{/each}
	<form onsubmit={add}>
		<Field label="Model lain" hint="ID persis seperti di CLI, kalau belum ada di daftar" maxlength={100} spellcheck="false" autocapitalize="off" pattern="[A-Za-z0-9][A-Za-z0-9._:\/\[\]\-]*" bind:value={extra} />
		<Button type="submit" icon="add" disabled={!extra.trim()}>Tambah</Button>
	</form>
	<Select label="Model default" hint="Dipakai saat kamu mulai sesi sendiri tanpa mengganti model" {options} bind:value={first} />
	<p class="caption row">
		{fetchedAt ? `Daftar diambil ${when(fetchedAt)}.` : 'Daftar dari CLI belum pernah berhasil diambil.'}
		<Button kind="ghost" icon="refresh" busy={loading.busy} onclick={() => load(true)}>Ambil ulang</Button>
	</p>
	{#if saving.error}<Alert tone="danger" title={saving.error} />{/if}
	{#snippet actions()}
		<Button kind="ghost" icon="close" onclick={onclose}>Batal</Button>
		<Button kind="primary" icon="check" busy={saving.busy} onclick={save}>Simpan</Button>
	{/snippet}
</Dialog>

<style>
	fieldset { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-4); margin: var(--space-1) 0 0 44px; padding: 0; border: 0; }
	legend { float: left; margin-right: var(--space-3); }
	label { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; }
	input { accent-color: var(--brand); }
	form { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); }
	form > :global(.field) { flex: 1 1 240px; }
</style>
