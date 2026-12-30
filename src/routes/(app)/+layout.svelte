<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { messageOf } from '#lib/api/client.ts';
	import { live } from '#lib/live.svelte.ts';
	import { hasAnyAccess, type Permission } from '#lib/permissions.ts';
	import { theme, type Mode } from '#lib/theme.svelte.ts';
	import { refreshUser, signOut, toSignIn, user } from '#lib/user.svelte.ts';
	import { Action } from '#lib/action.svelte.ts';
	import Alert from '#lib/ui/Alert.svelte';
	import Badge from '#lib/ui/Badge.svelte';
	import Brand from '#lib/ui/Brand.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import Select from '#lib/ui/Select.svelte';
	import ToolButton from '#lib/ui/ToolButton.svelte';
	import type { IconName } from '#lib/ui/icons.ts';

	let { children } = $props();

	const nav: { href: string; label: string; icon: IconName; needs?: Permission }[] = [
		{ href: '/', label: 'Dashboard', icon: 'dashboard' },
		{ href: '/sesi', label: 'Sesi', icon: 'terminal', needs: 'session:read' },
		{ href: '/server', label: 'Server', icon: 'dns', needs: 'server:read' },
		{ href: '/audit', label: 'Audit', icon: 'history', needs: 'session:read' },
		{ href: '/pengaturan', label: 'Pengaturan', icon: 'settings' }
	];
	const modes = [
		{ value: 'system', label: 'Ikut perangkat' },
		{ value: 'light', label: 'Terang' },
		{ value: 'dark', label: 'Gelap' }
	];

	let failure = $state<string>();
	const leaving = new Action();

	async function load() {
		failure = undefined;
		try {
			if (!(await refreshUser())) toSignIn();
		} catch (error) {
			failure = messageOf(error);
		}
	}
	void load();

	const id = $derived(user.me?.id);
	const held = $derived(user.me?.permissions.join() ?? '');
	const access = $derived(!!user.me && hasAnyAccess(user.me.permissions));
	// Starts again when the permissions change, because they decide which data arrives.
	$effect(() => {
		if (id && held && access) return untrack(live.start);
	});

	const isActive = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);
	const initials = $derived(
		(user.me?.name || user.me?.email || '?').split(/[\s@.]+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
	);
	const pending = $derived(live.pending.length);
</script>

{#if failure}
	<main class="center aurora">
		<div class="panel stack">
			<h1><Brand /></h1>
			<Alert tone="danger" title={failure} />
			<div><Button icon="refresh" onclick={load}>Coba lagi</Button></div>
		</div>
	</main>
{:else if user.me && !access}
	<main class="center aurora">
		<div class="panel stack">
			<h1><Brand /></h1>
			<Alert tone="warning" title="Akunmu belum diberi akses">
				Minta admin memberi permission Jentera di Logto, lalu masuk lagi.
			</Alert>
			<div><Button icon="logout" onclick={() => leaving.run(signOut)}>Keluar</Button></div>
		</div>
	</main>
{:else if user.me}
	<div class="shell">
		<header>
			<a href="/" aria-label="Jentera, ke Dashboard"><Brand /></a>
			<span class="space"></span>
			{#if live.loaded && !live.connected}
				<span class="caption offline" role="status">Menyambung ulang</span>
			{/if}
			{#if user.can('session:read')}
				{#if pending > 0}
					<a class="waiting" href="/izin"><Badge tone="warning">{pending} izin menunggu</Badge></a>
				{/if}
				<ToolButton icon="notifications" label="Permintaan izin" href="/izin" />
			{/if}
			<button class="avatar" type="button" popovertarget="akun" aria-label="Akun">{initials}</button>
			<div id="akun" popover class="panel">
				<div>
					<strong>{user.me.name}</strong>
					<p class="caption">{user.me.email}</p>
				</div>
				<p class="caption">
					Izin: {user.can('mcp:manage') && user.can('settings:manage') && user.can('sudo:approve') && user.can('server:write')
						? 'semua'
						: user.me.permissions.join(', ')}
				</p>
				<Select label="Tampilan" options={modes} bind:value={() => theme.mode, (v) => (theme.mode = v as Mode)} />
				{#if leaving.error}<Alert tone="danger" title={leaving.error} />{/if}
				<div><Button kind="ghost" icon="logout" busy={leaving.busy} onclick={() => leaving.run(signOut)}>Keluar</Button></div>
			</div>
		</header>
		<nav aria-label="Menu utama">
			{#each nav.filter((item) => !item.needs || user.can(item.needs)) as item (item.href)}
				<a href={item.href} aria-current={isActive(item.href) ? 'page' : undefined}>
					<Icon name={item.icon} />{item.label}
				</a>
			{/each}
		</nav>
		<main class="aurora">
			{#if live.failure}
				<div class="failure">
					<Alert tone="danger" title={live.failure}>
						<Button kind="ghost" icon="refresh" onclick={live.reload}>Coba lagi</Button>
					</Alert>
				</div>
			{/if}
			{@render children()}
		</main>
	</div>
{:else}
	<p class="center muted" role="status">Memuat</p>
{/if}

<style>
	.center { display: grid; place-items: center; min-height: 100dvh; padding: var(--space-4); }
	.center .panel { width: min(400px, 100%); }
	.shell {
		display: grid;
		grid-template: 56px minmax(0, 1fr) / 240px minmax(0, 1fr);
		grid-template-areas: 'top top' 'nav main';
		height: 100dvh;
	}
	header {
		grid-area: top;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: 0 var(--space-4);
		border-bottom: 1px solid var(--border);
		background: var(--surface);
	}
	.space { flex: 1; }
	.offline { color: var(--warning); }
	.avatar {
		width: var(--control-sm);
		height: var(--control-sm);
		border: 0;
		background: var(--brand-subtle);
		color: var(--brand);
		font: 600 12px/1 var(--font-sans);
		cursor: pointer;
	}
	[popover] {
		inset: 56px var(--space-4) auto auto;
		width: 280px;
		padding: var(--space-4);
		color: var(--text);
	}
	[popover]:popover-open { display: flex; flex-direction: column; gap: var(--space-3); }
	nav {
		grid-area: nav;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		padding: var(--space-4) 0;
		border-right: 1px solid var(--border);
		background: var(--surface);
		overflow: auto;
	}
	nav a {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		height: var(--control-md);
		padding: 0 var(--space-3);
		border-left: 2px solid transparent;
		color: var(--text-secondary);
		font-weight: 500;
	}
	nav a:hover { background: var(--hover); }
	nav a[aria-current] { color: var(--text); border-color: var(--brand); background: var(--brand-subtle); }
	nav a[aria-current] :global(svg) { fill: var(--brand); }
	.shell > main { grid-area: main; overflow: auto; min-height: 0; }
	.failure { padding: var(--space-4) var(--space-6) 0; }

	@media (max-width: 800px) {
		.shell {
			grid-template: 56px minmax(0, 1fr) auto / minmax(0, 1fr);
			grid-template-areas: 'top' 'main' 'nav';
		}
		nav { flex-direction: row; padding: 0; border-right: 0; border-top: 1px solid var(--border); }
		nav a {
			flex: 1;
			flex-direction: column;
			justify-content: center;
			gap: 2px;
			height: 56px;
			padding: 0;
			border-left: 0;
			border-top: 2px solid transparent;
			font-size: 12px;
		}
		.offline { display: none; }
		/* The badge and the bell open the same page, and a phone only has room for one. */
		.waiting + :global(a) { display: none; }
	}
</style>
