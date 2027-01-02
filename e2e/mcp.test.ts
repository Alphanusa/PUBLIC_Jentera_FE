import type { ChatNotice } from '../src/lib/api/client';
import { accessRequest, activity, connection, event, expect, mcp, me, test } from './backend';

const reply = (data: unknown, status = 200) => ({ status, body: { message: 'ok', data } });
const one = `/v1/mcps/${mcp().id}`;

test('menambah MCP lalu login lewat browser', async ({ page, backend }) => {
	const waiting = mcp({ status: 'login_needed', auth: 'oauth', key_in_url: false, problem: 'MCP ini meminta login', tools: [], restore_points: null });
	backend.on('POST /v1/mcps', () => reply(waiting, 201));
	backend.on(`GET ${one}`, () => reply(waiting));
	backend.on(`POST ${one}/login`, () => reply({ url: '/koneksi/mcp/masuk?state=s1&code=c1' }));
	await page.goto('/koneksi');
	await expect(page.getByText('Belum ada. AI baru bisa memakai MCP')).toBeVisible();
	await page.getByRole('button', { name: 'Tambah MCP' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('Nama').fill('Penpot');
	await dialog.getByLabel('Alamat MCP').fill('https://penpot.contoh.test/mcp');
	await dialog.getByRole('button', { name: 'Tambah' }).click();
	await expect(page).toHaveURL(`/koneksi/mcp/${mcp().id}`);
	expect(backend.calls[0].body).toEqual({ name: 'Penpot', url: 'https://penpot.contoh.test/mcp', note: '' });

	// Only a web page may be opened, because the address comes from that server.
	await page.getByRole('button', { name: 'Login', exact: true }).click();
	await expect(page.getByText('tidak aman, jadi tidak dibuka')).toBeVisible();
	backend.on(`POST ${one}/login`, () => reply({ url: 'http://localhost:4173/koneksi/mcp/masuk?state=s1&code=c1' }));
	backend.on(`GET ${one}`, () => reply(mcp()));
	backend.on('POST /v1/mcps/login', () => reply(mcp()));
	await page.getByRole('button', { name: 'Login', exact: true }).click();
	await expect(page).toHaveURL(`/koneksi/mcp/${mcp().id}`);
	await expect(page.getByText('Siap dipakai')).toBeVisible();
	expect(backend.calls.at(-1)).toEqual({ route: 'POST /v1/mcps/login', body: { state: 's1', code: 'c1', iss: '' } });
});

test('aturan tool bisa diubah, dan yang gagal disimpan kembali seperti semula', async ({ page, backend }) => {
	let now = mcp();
	backend.on(`GET ${one}`, () => reply(now));
	backend.on(`PATCH ${one}`, (body) => {
		const rules = body.rules as Record<string, 'allow'> | undefined;
		if (!rules) return { status: 400, body: { message: 'Tidak bisa disimpan', error: 'validation_error' } };
		now = mcp({ tools: now.tools.map((t) => (rules[t.name] ? { ...t, rule: rules[t.name]!, chosen: true } : t)) });
		return reply(now);
	});
	await page.goto(`/koneksi/mcp/${mcp().id}`);
	const tool = page.getByRole('article', { name: 'execute_code' });
	await expect(tool).toContainText('Bisa menghapus');
	const rule = tool.getByLabel('Aturan execute_code');
	await expect(rule.locator('option:checked')).toHaveText('Bawaan: Tanya dulu');
	await rule.selectOption('allow');
	await expect.poll(() => backend.calls.at(-1)?.body).toEqual({ rules: { execute_code: 'allow' } });
	await expect(rule).toHaveValue('allow');

	const common = page.getByLabel('Tool yang mengubah sesuatu');
	await common.selectOption('off');
	await expect(page.getByText('Tidak bisa disimpan')).toBeVisible();
	await expect(common).toHaveValue('ask');
	const point = page.getByRole('switch', { name: 'Simpan titik balik' });
	await point.click();
	await expect(point).toBeChecked();
	await page.getByLabel('Jeda setelah sekian panggilan').fill('0');
	await expect(page.getByRole('button', { name: 'Simpan batas' })).toBeDisabled();
});

test('MCP milik orang lain hanya bisa dilihat dan dihapus', async ({ page, backend }) => {
	backend.on(`GET ${one}`, () => reply(mcp({ owner: { id: 'lain', name: 'Raka Contoh' } })));
	backend.on(`DELETE ${one}`, () => reply(null));
	await page.goto(`/koneksi/mcp/${mcp().id}`);
	await expect(page.getByText('MCP ini milik Raka Contoh')).toBeVisible();
	await expect(page.getByLabel('Aturan execute_code')).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Ubah' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Hapus' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Hapus' }).click();
	await expect(page).toHaveURL('/koneksi');
});

test('koneksi hanya ditawari MCP milik pemiliknya', async ({ page, backend }) => {
	backend.connections = [connection()];
	backend.mcps = [mcp(), mcp({ id: 'm2', name: 'Punya Raka', owner: { id: 'lain', name: 'Raka Contoh' } })];
	backend.on(`PATCH /v1/connections/${connection().id}`, () => reply(connection({ access: { ...connection().access, mcps: [{ id: mcp().id, name: 'Penpot' }] } })));
	await page.goto('/koneksi');
	const row = page.getByRole('article', { name: 'ChatGPT' });
	await row.getByRole('button', { name: 'Ubah izin' }).click();
	await expect(page.getByRole('switch', { name: 'Punya Raka' })).toHaveCount(0);
	await page.getByRole('switch', { name: 'Penpot' }).check();
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(row).toContainText('Penpot');
	expect(backend.calls[0].body.access).toMatchObject({ all_mcps: false, mcp_ids: [mcp().id] });
});

test('izin satu panggilan menampilkan isi lengkapnya, dan bisa berlaku untuk seluruh chat', async ({ page, backend }) => {
	const asked = {
		kind: 'mcp_call' as const, server: null, mcp: { id: mcp().id, name: 'Penpot' }, tool: 'execute_code', purpose: 'Desain halaman login', step: 'Bikin navbar', reason: '',
		session: { id: 's9', name: 'Navbar' }
	};
	backend.accessRequests = [
		accessRequest({ ...asked, arguments: JSON.stringify({ code: 'const a = 1;\npenpot.hapus\u202E(a);', n: 2 }) }),
		accessRequest({ ...asked, id: 'jeda', kind: 'mcp_pause', tool: null, reason: 'Panggilan yang sama diulang 12 kali' })
	];
	backend.on(`POST /v1/access-requests/${accessRequest().id}/approve`, () => reply(accessRequest({ status: 'approved' })));
	backend.on('POST /v1/access-requests/jeda/deny', () => reply(accessRequest({ status: 'denied' })));
	await page.goto('/izin');
	const call = page.getByRole('article', { name: 'Mau memakai execute_code di Penpot' });
	await expect(call).toContainText('Desain halaman login, langkah Bikin navbar');
	await expect(call).toContainText('agent Navbar');
	// Code keeps its lines, and nothing in it can hide.
	expect(await call.locator('code').first().innerText()).toBe('const a = 1;\npenpot.hapusU+202E(a);');
	await call.getByRole('button', { name: 'Izinkan selama chat ini' }).click();
	await expect(call).toHaveCount(0);
	expect(backend.calls[0].body).toEqual({ for_chat: true });

	const pause = page.getByRole('article', { name: 'Agent Navbar dijeda di Penpot' });
	await expect(pause).toContainText('Panggilan yang sama diulang 12 kali');
	await expect(pause.getByRole('button', { name: 'Lanjutkan' })).toBeVisible();
	await pause.getByRole('button', { name: 'Hentikan' }).click();
	await expect(pause).toHaveCount(0);
});

test('audit dibuka menurut tujuan, langkah, lalu catatannya', async ({ page, backend }) => {
	const penpot = { id: mcp().id, name: 'Penpot' };
	const calls = (total: number) => ({ action: 'mcp.call' as const, server: null, mcp: penpot, total, failed: 0 });
	const leader = activity(1, { total: 1, summary: [{ action: 'agent.start', server: { id: 's', name: 'dev-jkt-01' }, mcp: null, total: 1, failed: 0 }] });
	const agent = activity(2, {
		purpose: 'Bikin navbar dan footer', parent: { id: leader.id, name: leader.purpose }, total: 143, failed: 1, notable: 1, summary: [calls(143)],
		agent: { provider: 'codex', session: { id: 's9', name: 'Navbar' }, task: null }
	});
	const steps = [
		{ id: 'l1', name: 'Bikin navbar', started_at: leader.started_at, total: 142, failed: 1, notable: 1, summary: [calls(142)] },
		{ id: null, name: '', started_at: null, total: 1, failed: 0, notable: 0, summary: [calls(1)] }
	];
	backend.activities = [leader, agent];
	backend.on(`GET /v1/activities/${leader.id}`, () => reply({ ...leader, steps: [] }));
	backend.on(`GET /v1/activities/${agent.id}`, () => reply({ ...agent, steps }));
	const asked: string[] = [];
	backend.on('GET /v1/audit', (_, url) => {
		asked.push(url.search);
		const data = [event(1, { action: 'mcp.call', session: null, server: null, details: { mcp: penpot, tool: 'create_shape', arguments: { name: 'navbar' } } })];
		return { body: { message: 'ok', data, meta: { total_count: 1, total_page: 1, page: 1, count: 1 } } };
	});
	await page.goto('/audit');
	await expect(page.getByText('Bikin navbar dan footer')).toHaveCount(0);
	await page.getByText('Desain halaman login').click();
	await expect(page.getByText('Penpot 143 panggilan, 1 gagal')).toBeVisible();
	await page.getByText('Bikin navbar dan footer').click();
	expect(asked).toHaveLength(0);
	await page.getByText('Bikin navbar', { exact: true }).click();
	const row = page.getByRole('listitem').filter({ hasText: 'create_shape' });
	await expect(row).toContainText('Memakai tool MCP di Penpot');
	expect(asked[0]).toContain('step_id=l1');
	await page.getByText('Di luar langkah').click();
	await expect.poll(() => asked[1]).toContain('no_step=true');

	await page.getByRole('link', { name: 'Semua catatan' }).click();
	await expect(page.getByLabel('Tindakan')).toBeVisible();
	backend.me = { ...me, permissions: ['mcp:manage'] };
	await page.reload();
	await expect(page.getByText('Akunmu tidak punya izin melihat audit')).toBeVisible();
});

test('riwayat kabar memperlihatkan apa yang sampai ke chat', async ({ page, backend }) => {
	const at = '2027-01-01T03:00:00Z';
	const notice = (id: string, change: Partial<ChatNotice>): ChatNotice => ({
		id, chat: { id: 'c1', name: 'Booking API' }, about: 'agent', object_id: 's1', title: 'Perbaiki booking', status: 'idle', state: 'taken', created_at: at, taken_at: at, history: [], ...change
	});
	backend.connections = [connection()];
	const pages = [
		[notice('n3', { history: [{ event: 'moved', detail: 'Chat lama', created_at: at }, { event: 'taken', detail: '', created_at: at }] })],
		[notice('n2', { about: 'task', title: 'Tes login', status: 'review', state: 'waiting', taken_at: null, history: [{ event: 'failed', detail: 'http_5xx', created_at: at }] })]
	];
	backend.on(`GET /v1/connections/${connection().id}/notices`, () => {
		const data = pages.shift()!;
		return { status: 200, body: { message: 'ok', data, meta: { total_count: 2, total_page: 2, page: 1, count: 1 } } };
	});
	await page.goto('/koneksi');
	await page.getByRole('article', { name: 'ChatGPT' }).getByRole('button', { name: 'Riwayat kabar' }).click();
	const dialog = page.getByRole('dialog');
	const first = dialog.getByRole('article', { name: 'Perbaiki booking' });
	await expect(first).toContainText('Sampai ke chat');
	await expect(first).toContainText('Agent selesai bekerja, untuk chat Booking API');
	await expect(first).toContainText('Dipindah dari chat Chat lama');
	await dialog.getByRole('button', { name: 'Muat yang lebih lama' }).click();
	const second = dialog.getByRole('article', { name: 'Tes login' });
	await expect(second).toContainText('Belum diambil chat');
	await expect(second).toContainText('Gagal dikirim: aplikasi chat sedang bermasalah');
	await expect(dialog.getByRole('button', { name: 'Muat yang lebih lama' })).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Tutup' }).click();
	await expect(dialog).toHaveCount(0);
});
