<script lang="ts">
	import { page } from '$app/state';
	import { signIn } from '#lib/user.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Brand from '#lib/ui/Brand.svelte';
	import Button from '#lib/ui/Button.svelte';

	const errors: Record<string, [title: string, detail: string]> = {
		no_access: ['Akunmu belum diberi akses', 'Minta admin memberi permission Jentera di Logto, lalu masuk lagi.'],
		login_expired: ['Waktu login habis', 'Coba masuk lagi.'],
		login_cancelled: ['Login dibatalkan', 'Kamu bisa masuk lagi kapan saja.'],
		provider_unavailable: ['Logto tidak bisa dihubungi', 'Tunggu sebentar, lalu coba lagi.']
	};
	const code = $derived(page.url.searchParams.get('error'));
	const error = $derived(
		code ? (errors[code] ?? ['Login gagal', 'Coba lagi. Kalau tetap gagal, hubungi admin.']) : undefined
	);
	// Only a path inside this app; the backend checks this again.
	const back = $derived(page.url.searchParams.get('return_to') ?? '/');
	const returnTo = $derived(/^\/(?![/\\])/.test(back) ? back : '/');
	let leaving = $state(false);
</script>

<svelte:head><title>Masuk · Jentera</title></svelte:head>

<main class="aurora">
	<div class="panel">
		<h1><Brand /></h1>
		<p class="muted">Pantau dan kendalikan kerja AI di server kamu.</p>
		{#if error}<Alert tone="warning" title={error[0]}>{error[1]}</Alert>{/if}
		<div>
			<Button
				kind="primary"
				icon="login"
				busy={leaving}
				onclick={() => {
					leaving = true;
					signIn(returnTo);
				}}>Masuk dengan Logto</Button
			>
		</div>
	</div>
</main>

<style>
	main { display: grid; place-items: center; min-height: 100dvh; padding: var(--space-4); }
	.panel { width: min(400px, 100%); display: flex; flex-direction: column; gap: var(--space-5); padding: var(--space-8); }
</style>
