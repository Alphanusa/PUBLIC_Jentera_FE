<script lang="ts">
	import { Action } from '#lib/action.svelte.ts';
	import { api, call } from '#lib/api/client.ts';
	import { live } from '#lib/live.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Status from '#lib/ui/Status.svelte';
	import type { IconName } from '#lib/ui/icons.ts';
	import type { Tone } from '#lib/ui/tone.ts';
	import { user } from '#lib/user.svelte.ts';

	let { onclose }: { onclose: () => void } = $props();

	const emergency = $derived(live.emergency);
	const running = $derived([...live.sessions.values()].filter((s) => s.origin === 'ai' && s.status !== 'ended').length);
	const waiting = $derived(live.pending.length);
	const unproven = $derived(emergency?.sessions.filter((s) => s.state !== 'ended') ?? []);
	const action = new Action();
	let ending = $state<string>();

	const states: Record<NonNullable<typeof emergency>['sessions'][number]['state'], { label: string; tone: Tone; icon: IconName }> = {
		ended: { label: 'Berhenti', tone: 'success', icon: 'check_circle' },
		interrupted: { label: 'Ctrl+C terkirim, belum terbukti berhenti', tone: 'warning', icon: 'warning' },
		unreachable: { label: 'Server terputus, belum terkirim', tone: 'danger', icon: 'link_off' }
	};

	const stop = () => action.run(async () => live.put.emergency((await call(api.POST('/v1/emergency/stop', { body: {} }))).data));
	const resume = () =>
		action.run(async () => {
			live.put.emergency((await call(api.POST('/v1/emergency/resume', { body: {} }))).data);
			onclose();
		});
	function terminate(id: string) {
		ending = id;
		return action.run(async () =>
			live.put.session((await call(api.POST('/v1/sessions/{id}/terminate', { params: { path: { id } } }))).data)
		);
	}
</script>

{#if emergency?.stopped}
	<Dialog title={unproven.length ? 'AI dihentikan, tapi belum semuanya terbukti berhenti' : 'Semua AI sudah berhenti'} tone={unproven.length ? 'warning' : 'neutral'} {onclose}>
		<p class="muted">
			{emergency.by ? `Dihentikan ${emergency.by.name}. ` : ''}Perubahan file yang sudah dibuat tetap ada. Cek dulu sebelum
			mengizinkan AI bekerja lagi. Sampai saat itu, semua izin sudo juga ditahan.
		</p>
		{#if emergency.sessions.length}
			<ul>
				{#each emergency.sessions as item (item.session.id)}
					{const look = $derived(states[item.state])}
					<li>
						<div>
							<a href="/sesi/{item.session.id}" onclick={onclose}>{item.session.name}</a>
							<span class="caption">{item.server.name}</span>
							<Status tone={look.tone} icon={look.icon}>{look.label}</Status>
						</div>
						{#if item.state === 'interrupted' && user.can('session:control')}
							<Button icon="delete" busy={action.busy && ending === item.session.id} disabled={action.busy} onclick={() => terminate(item.session.id)}>Akhiri</Button>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
		{#if action.error}<Alert tone="danger" title={action.error} />{/if}
		{#if !user.can('settings:manage')}<p class="caption">Mengizinkan AI lagi butuh izin settings:manage.</p>{/if}
		{#snippet actions()}
			<Button kind="ghost" icon="close" onclick={onclose}>Tutup</Button>
			{#if unproven.length && user.can('session:control')}
				<Button icon="stop_circle" busy={action.busy} onclick={stop}>Kirim Ctrl+C lagi</Button>
			{/if}
			{#if user.can('settings:manage')}
				<Button icon="play_arrow" busy={action.busy} onclick={resume}>Izinkan AI bekerja lagi</Button>
			{/if}
		{/snippet}
	</Dialog>
{:else}
	<Dialog title="Hentikan semua AI?" tone="danger" {onclose}>
		<p class="muted">
			{running ? `${running} sesi AI` : 'Semua sesi AI'} berhenti sekarang{waiting ? ` dan ${waiting} permintaan izin dibatalkan` : ''}.
			AI tidak bisa mulai lagi sampai diizinkan. Sesi manual tetap jalan, tapi sudo-nya ikut ditahan.
		</p>
		{#if action.error}<Alert tone="danger" title={action.error} />{/if}
		{#snippet actions()}
			<Button kind="ghost" icon="close" onclick={onclose}>Batal</Button>
			<Button kind="danger" icon="stop_circle" busy={action.busy} onclick={stop}>Hentikan semua</Button>
		{/snippet}
	</Dialog>
{/if}

<style>
	ul { display: flex; flex-direction: column; padding: 0; list-style: none; }
	li { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); min-height: 64px; padding: var(--space-2) 0; border-top: 1px solid var(--border); }
	li > div { display: flex; flex: 1 1 240px; flex-wrap: wrap; align-items: center; gap: 2px var(--space-3); min-width: 0; }
	a { flex-basis: 100%; color: var(--text); font-weight: 500; overflow-wrap: anywhere; }
</style>
