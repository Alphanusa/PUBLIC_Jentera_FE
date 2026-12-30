<script lang="ts">
	import type { RemoteFile } from '#lib/api/client.ts';
	import ActionDialog from '#lib/ui/ActionDialog.svelte';
	import { modeText } from './path';

	type Props = { file: RemoteFile; onconfirm: (mode: string) => Promise<void>; onclose: () => void };
	let { file, onconfirm, onclose }: Props = $props();

	const who = ['Pemilik', 'Grup', 'Orang lain'];
	const what = [[4, 'Baca'], [2, 'Tulis'], [1, 'Jalankan']] as const;
	let digits = $state((() => [...file.mode.slice(-3)].map(Number))());
	const mode = $derived(`0${digits.join('')}`);
</script>

<ActionDialog title="Izin {file.name}" label="Simpan" icon="check" onconfirm={() => onconfirm(mode)} {onclose}>
	<table>
		<thead><tr><th></th>{#each what as [, label] (label)}<th scope="col">{label}</th>{/each}</tr></thead>
		<tbody>
			{#each who as name, i (name)}
				<tr>
					<th scope="row">{name}</th>
					{#each what as [bit, label] (bit)}
						<td>
							<input type="checkbox" aria-label="{name}: {label}" checked={!!(digits[i] & bit)} onchange={() => (digits[i] ^= bit)} />
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
	<p class="mono">{mode} {modeText(mode)}</p>
	{#if digits[2] & 2}<p class="warning">Semua user di server ini bisa mengubah {file.type === 'directory' ? 'isi folder' : 'file'} ini.</p>{/if}
</ActionDialog>

<style>
	th { padding: var(--space-2) var(--space-4) var(--space-2) 0; text-align: left; font-weight: 500; }
	td { padding: var(--space-2) var(--space-4) var(--space-2) 0; }
	input { width: 18px; height: 18px; accent-color: var(--brand); }
	.warning { color: var(--warning); }
</style>
