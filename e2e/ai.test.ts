import {
	accessRequest, account, aiSession, connection, event, expect, me, project, run, server, serverAI, session, task, taskList, test, usage
} from './backend';
import type { Task } from '../src/lib/api/client';

const reply = (data: unknown, status = 200) => ({ status, body: { message: 'ok', data } });
const failure = (status: number, error: string, message: string, data?: unknown) => ({ status, body: { message, error, data } });

test.describe('stop darurat', () => {
	const stopped = {
		stopped: true, by: { id: me.id, name: me.name }, at: new Date().toISOString(), note: '',
		sessions: [
			{ session: { id: aiSession().id, name: 'Backend booking' }, server: { id: server().id, name: 'dev-jkt-01' }, state: 'interrupted' as const },
			{ session: { id: 's2', name: 'Halaman jadwal' }, server: { id: 'x', name: 'dev-jkt-02' }, state: 'unreachable' as const }
		]
	};

	test('menghentikan dari halaman mana pun dan jujur soal yang belum terbukti berhenti', async ({ page, backend }) => {
		backend.sessions = [aiSession(), session({ id: 'manual' })];
		backend.on('POST /v1/emergency/stop', () => reply(stopped));
		await page.goto('/audit');
		await page.getByRole('button', { name: 'Hentikan semua AI' }).click();
		await expect(page.getByRole('dialog')).toContainText('1 sesi AI berhenti sekarang');
		expect(backend.calls).toHaveLength(0);
		await page.getByRole('button', { name: 'Hentikan semua', exact: true }).click();
		const dialog = page.getByRole('dialog', { name: 'AI dihentikan, tapi belum semuanya terbukti berhenti' });
		await expect(dialog).toContainText('Server terputus, belum terkirim');
		await expect(dialog.getByRole('button', { name: 'Akhiri' })).toHaveCount(1);
		await dialog.getByRole('button', { name: 'Tutup' }).click();
		await expect(page.getByRole('button', { name: 'AI dihentikan' })).toBeVisible();
	});

	test('hanya pengelola yang bisa mengizinkan AI lagi', async ({ page, backend }) => {
		backend.me = { ...me, permissions: ['server:read', 'session:read', 'session:control'] };
		await page.goto('/');
		await expect(page.getByRole('button', { name: 'Hentikan semua AI' })).toBeVisible();
		backend.push('emergency.updated', { ...stopped, sessions: [] });
		await page.getByRole('button', { name: 'AI dihentikan' }).click();
		await expect(page.getByRole('dialog', { name: 'Semua AI sudah berhenti' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Izinkan AI bekerja lagi' })).toHaveCount(0);
	});
});

test.describe('persetujuan koneksi MCP', () => {
	const path = '/v1/connection-requests/r1';
	const request = { id: 'r1', app: { name: 'ChatGPT', host: 'chatgpt.com' }, callback_host: 'chatgpt.com', callback_local: false, existing: [], expires_at: '2099-01-01T00:00:00Z' };

	test('tidak memberi akses apa pun sebelum server dipilih', async ({ page, backend }) => {
		backend.on(`GET ${path}`, () => reply(request));
		backend.on(`POST ${path}/approve`, () => reply({ redirect_url: '/masuk?kembali=ya' }));
		await page.goto('/koneksi/izinkan?request=r1');
		await expect(page.getByRole('heading', { name: 'ChatGPT mau mengakses Jentera' })).toBeVisible();
		await expect(page.getByRole('navigation')).toHaveCount(0);
		const allow = page.getByRole('button', { name: 'Izinkan', exact: true });
		await expect(allow).toBeDisabled();
		await page.getByRole('switch', { name: 'dev-jkt-01' }).check();
		// Only the project folder to begin with, and never all of them by accident.
		const project = page.getByRole('switch', { name: 'Folder project di setiap server' });
		await project.uncheck();
		await expect(allow).toBeDisabled();
		await project.check();
		await page.getByLabel('Folder lain').fill('/srv');
		await allow.click();
		await expect(page).toHaveURL(/kembali=ya/);
		expect(backend.calls[0].body).toEqual({
			connection_id: null, label: 'ChatGPT',
			access: { all_servers: false, server_ids: [server().id], folders: ['project_folder', '/srv'], capabilities: ['terminal', 'files', 'agent'], all_accounts: true, account_ids: [], all_mcps: false, mcp_ids: [], all_repos: false, repos: [] }
		});
	});

	test('memperingatkan aplikasi lokal dan menawarkan memperbarui yang lama', async ({ page, backend }) => {
		backend.on(`GET ${path}`, () => reply({ ...request, callback_host: 'localhost', callback_local: true, existing: [connection()] }));
		await page.goto('/koneksi/izinkan?request=r1');
		await expect(page.getByText('Pastikan kamu sendiri yang memulainya')).toBeVisible();
		await expect(page.getByRole('radio', { name: /Perbarui ChatGPT/ })).toBeChecked();
		await expect(page.getByRole('switch', { name: 'dev-jkt-01' })).toBeChecked();
		await page.getByRole('radio', { name: /Buat koneksi baru/ }).check();
		await expect(page.getByRole('switch', { name: 'dev-jkt-01' })).not.toBeChecked();
	});

	test('tidak membuka alamat kembali yang bisa menjalankan script', async ({ page, backend }) => {
		backend.on(`GET ${path}`, () => reply(request));
		backend.on(`POST ${path}/deny`, () => reply({ redirect_url: 'javascript:document.title="kena"' }));
		await page.goto('/koneksi/izinkan?request=r1');
		await page.getByRole('button', { name: 'Tolak' }).click();
		await expect(page.getByText('tidak aman, jadi tidak dibuka')).toBeVisible();
	});

	test('menjelaskan aplikasi yang tidak bisa dipercaya', async ({ page, backend }) => {
		backend.connections = [];
		await page.goto('/koneksi/izinkan?error=bad_redirect');
		await expect(page.getByText('bisa saja ada yang menyamar')).toBeVisible();
	});

	test('membawa user yang belum masuk kembali ke permintaannya', async ({ page, backend }) => {
		backend.me = null;
		await page.goto('/koneksi/izinkan?request=r1');
		await expect(page).toHaveURL('/masuk?return_to=%2Fkoneksi%2Fizinkan%3Frequest%3Dr1');
	});
});

test('koneksi MCP menampilkan akses, lalu bisa diubah dan diputus', async ({ page, backend }) => {
	backend.connections = [connection()];
	backend.on(`PATCH /v1/connections/${connection().id}`, (body) => reply(connection({ access: { ...connection().access, folders: (body.access as { folders: string[] }).folders } })));
	backend.on(`DELETE /v1/connections/${connection().id}`, () => reply({ active_sessions: 2 }));
	await page.goto('/koneksi');
	await expect(page.getByText('http://localhost:4173/mcp', { exact: true })).toBeVisible();
	const row = page.getByRole('article', { name: 'ChatGPT' });
	await expect(row).toContainText('chatgpt.com');
	await row.getByRole('button', { name: 'Ubah izin' }).click();
	await expect(page.getByLabel('Folder lain')).toHaveValue('/srv');
	await page.getByRole('switch', { name: 'Folder project di setiap server' }).check();
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(row).toContainText('Folder project, /srv');
	await row.getByRole('button', { name: 'Ubah izin' }).click();
	await page.getByRole('radio', { name: 'Semua folder' }).check();
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(row).toContainText('Semua folder');
	await row.getByRole('button', { name: 'Putuskan' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Putuskan' }).click();
	await expect(page.getByText('ChatGPT sudah diputus')).toBeVisible();
	await expect(page.getByText('2 sesi yang dibukanya masih berjalan')).toBeVisible();
});

test('permintaan akses dari AI bisa dijawab dan ikut dihitung', async ({ page, backend }) => {
	backend.accessRequests = [accessRequest()];
	backend.on(`POST /v1/access-requests/${accessRequest().id}/approve`, () => reply(accessRequest({ status: 'approved' })));
	await page.goto('/izin');
	await expect(page.getByRole('link', { name: '1 izin menunggu' })).toHaveText('1');
	const stop = page.getByRole('button', { name: 'Hentikan semua AI' });
	const place = await stop.boundingBox();
	const request = page.getByRole('article', { name: 'Minta membuka server dev-jkt-01' });
	await expect(request).toContainText('Memeriksa log deploy');
	await request.getByRole('button', { name: 'Izinkan' }).click();
	await expect(request).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Permintaan izin' })).toHaveText('');
	// A request that comes or goes must not move the button from under the pointer.
	expect(await stop.boundingBox()).toEqual(place);
});

test('permintaan memakai profil AI menyebut di mana dan untuk apa', async ({ page, backend }) => {
	const base = { kind: 'account' as const, folder: '/srv/app', account: { id: 'x', name: 'API kantor' } };
	backend.accessRequests = [accessRequest(base), accessRequest({ ...base, id: 'tugas', task: { id: 't', name: 'Test jadwal' } })];
	await page.goto('/izin');
	const asked = page.getByRole('article', { name: 'Minta memakai profil AI API kantor di dev-jkt-01' });
	await expect(asked).toHaveCount(2);
	await expect(asked.filter({ hasText: 'Hanya untuk satu sesi di /srv/app' })).toHaveCount(1);
	await expect(asked.filter({ hasText: 'Hanya untuk tugas Test jadwal' })).toHaveCount(1);
});

test.describe('akun AI', () => {
	const login = (change = {}) => ({
		id: 'l1', account: { id: account().id, name: 'Kantor' }, server: { id: server().id, name: 'dev-jkt-01' }, provider: 'claude',
		status: 'waiting_browser', url: 'https://claude.contoh.test/login', user_code: null, needs_code: true, error: null, expires_at: '2099-01-01T00:00:00Z', ...change
	});

	test('login Claude Code: link hanya diminta saat ditekan, lalu kode ditempel', async ({ page, backend }) => {
		backend.accounts = [account()];
		let state = login();
		backend.on(`POST /v1/ai/accounts/${account().id}/login`, () => reply(login()));
		backend.on('GET /v1/ai/logins/l1', () => reply(state));
		backend.on('POST /v1/ai/logins/l1/code', () => reply((state = login({ status: 'checking' }))));
		await page.goto(`/akun-ai/login?account=${account().id}&server=${server().id}`);
		await expect(page.getByRole('dialog', { name: 'Login Claude Code, Kantor' })).toBeVisible();
		expect(backend.calls).toHaveLength(0);
		await page.getByRole('button', { name: 'Lanjut' }).click();
		const link = page.getByRole('link', { name: 'Buka link login' });
		await expect(link).toHaveAttribute('href', 'https://claude.contoh.test/login');
		await expect(link).toHaveAttribute('rel', /noreferrer/);
		await page.getByLabel('Kode dari browser').fill('kode-123');
		await page.getByRole('button', { name: 'Kirim kode' }).click();
		await expect(page.getByText('Memeriksa hasil login')).toBeVisible();
		expect(backend.calls.at(-1)?.body).toEqual({ code: 'kode-123' });
		state = login({ status: 'succeeded' });
		await expect(page.getByRole('dialog', { name: 'Email tidak bisa dicek' })).toBeVisible();
		backend.push('ai_account.updated', account({ servers: [{ ...account().servers[0], status: 'logged_in', email: 'kantor@contoh.test' }] }));
		await expect(page.getByRole('dialog', { name: 'Claude Code, Kantor sudah login' })).toBeVisible();
	});

	test('login Codex menampilkan kode, dan link selain https tidak bisa dibuka', async ({ page, backend }) => {
		const codex = account({ provider: 'codex', servers: [{ ...account().servers[0], token_command: null }] });
		backend.accounts = [codex];
		backend.on(`POST /v1/ai/accounts/${codex.id}/login`, (body) =>
			reply(login({ provider: 'codex', needs_code: false, user_code: 'CNTH-12345', url: body.restart ? 'javascript:alert(1)' : 'https://auth.contoh.test/device' }))
		);
		backend.on('GET /v1/ai/logins/l1', () => failure(404, 'not_found', 'Tidak ada'));
		await page.goto('/akun-ai');
		await page.getByRole('button', { name: 'Lihat server Codex, Kantor' }).click();
		await page.getByRole('button', { name: 'Login Codex, Kantor di dev-jkt-01' }).click();
		await expect(page.getByRole('radio', { name: /token Claude/ })).toHaveCount(0);
		await page.getByRole('button', { name: 'Lanjut' }).click();
		await expect(page.getByText('CNTH-12345')).toBeVisible();
		await page.getByRole('button', { name: 'Minta link baru' }).click();
		await expect(page.getByRole('link', { name: 'Buka link login' })).toHaveCount(0);
	});

	test('API key dikirim ke server yang dipilih dan hilang dari halaman', async ({ page, backend }) => {
		backend.accounts = [account()];
		backend.on(`PUT /v1/ai/accounts/${account().id}/key`, () => reply([{ server: { id: server().id, name: 'dev-jkt-01' }, ok: false, error: 'Server terputus' }]));
		await page.goto('/akun-ai');
		await page.getByRole('button', { name: 'Tindakan untuk Claude Code, Kantor' }).click();
		await page.getByRole('button', { name: 'Pasang API key' }).click();
		await page.getByLabel('API key', { exact: true }).fill('contoh-key-yang-tidak-nyata');
		await page.getByRole('switch', { name: 'dev-jkt-01' }).check();
		await page.getByRole('button', { name: 'Kirim ke server' }).click();
		await expect(page.getByText('dev-jkt-01: Server terputus')).toBeVisible();
		await page.getByRole('button', { name: 'Coba lagi' }).click();
		await expect(page.getByLabel('API key', { exact: true })).toHaveValue('');
	});

	test('limit tiap akun terlihat, dan yang sudah lama dicek ulang saat halaman dibuka', async ({ page, backend }) => {
		const later = '2099-01-01T05:00:00Z';
		const limits = (used_percent: number, resets_at = later) => ({
			five_hour: { used_percent, resets_at }, seven_day: { used_percent: 12, resets_at: later }, measured_at: new Date().toISOString(),
			models: [{ name: 'Opus', five_hour: null, seven_day: { used_percent: 64, resets_at: later } }]
		});
		const [seen] = account().servers;
		const old = account({ id: 'a1', label: 'Lama', limits: limits(90, '2020-01-01T00:00:00Z'), servers: [{ ...seen, status: 'logged_in', checked_at: '2020-01-01T00:00:00Z' }] });
		backend.accounts = [old, account({ id: 'a2', label: 'Baru', limits: limits(100) }), account({ id: 'a3', label: 'Kunci', kind: 'api_key' })];
		backend.on('POST /v1/ai/accounts/a1/check', () => {
			backend.accounts[0] = { ...old, limits: limits(3) };
			backend.push('ai_account.updated', backend.accounts[0]); // a list that is loading may be older
			return reply(backend.accounts[0]);
		});
		await page.goto('/akun-ai');
		const row = (name: string) => page.getByRole('row', { name: new RegExp(`Claude Code, ${name}`) });
		await expect(row('Lama')).toContainText('3% terpakai');
		await expect(row('Baru').getByRole('progressbar', { name: 'Limit Opus, 7 hari' })).toHaveAttribute('value', '64');
		await expect(row('Baru')).toContainText('Direset 1 Jan 2099, 12.00');
		await expect(row('Kunci')).toContainText('Tidak ada limit langganan');
		expect(backend.calls).toHaveLength(1);

		await page.getByRole('link', { name: 'Lihat pemakaian' }).click();
		await expect(page.getByText('Claude Code, Baru sudah kena limit')).toBeVisible();
		await expect(page.getByText('Limit 5 jam 100% terpakai, direset 1 Jan 2099, 12.00')).toBeVisible();
	});

	test('pemakaian yang tidak diketahui tidak ditulis nol', async ({ page, backend }) => {
		backend.accounts = [
			account(),
			account({
				id: 'a2', provider: 'codex', active: [run()], today: usage(412_000),
				limits: { five_hour: { used_percent: 88, resets_at: null }, seven_day: null, measured_at: new Date().toISOString() }
			})
		];
		await page.goto('/akun-ai/pemakaian');
		await expect(page.getByText('Codex, Kantor hampir kena limit')).toBeVisible();
		await expect(page.getByRole('row', { name: /Claude Code, Kantor/ })).toContainText('Tidak diketahui');
		await expect(page.getByRole('row', { name: /Codex, Kantor/ })).toContainText('412 rb');
	});
});

test.describe('tugas', () => {
	const list = () => taskList([
		task(1, { title: 'Backend booking', status: 'running', session: { id: session().id, name: 'x' }, started_at: new Date().toISOString() }),
		task(2, { title: 'Test jadwal', depends_on: [task(1).id], waiting_for: 'tasks' }),
		task(3, { title: 'Code review', status: 'review', summary: 'Tidak ada masalah', links: ['https://contoh.test/pr/1', 'javascript:alert(1)'] })
	]);

	test('menampilkan alasan menunggu dan bisa mengubah urutan', async ({ page, backend }) => {
		backend.taskLists = [list()];
		backend.taskLists[0].tasks.push(task(4, { title: 'Dokumentasi' }));
		backend.on(`PATCH /v1/task-lists/${list().id}`, () => reply(list()));
		await page.goto('/tugas');
		await expect(page.getByText('Menunggu Backend booking selesai')).toBeVisible();
		await page.getByRole('button', { name: 'Dahulukan Dokumentasi' }).click();
		await expect(page.getByText('Dokumentasi')).toHaveCount(0);
		expect(backend.calls[0].body).toEqual({ order: [1, 2, 4, 3].map((n) => task(n).id) });
	});

	test('batal semua hanya terkirim setelah dikonfirmasi', async ({ page, backend }) => {
		backend.taskLists = [list()];
		backend.on(`POST /v1/task-lists/${list().id}/cancel`, () => reply({ ...list(), status: 'cancelled' }));
		await page.goto('/tugas');
		await page.getByRole('button', { name: 'Tindakan untuk Booking API' }).click();
		await page.getByRole('button', { name: 'Batalkan semua' }).click();
		await expect(page.getByRole('dialog')).toBeVisible();
		expect(backend.calls).toHaveLength(0);
		await page.getByRole('dialog').getByRole('button', { name: 'Batalkan semua' }).click();
		await expect(page.getByText('Tidak ada tugas yang berjalan')).toBeVisible();
	});

	test('link notifikasi membuka tugasnya, lalu hasilnya bisa dinyatakan', async ({ page, backend }) => {
		// Not in the newest lists, so it has to be fetched.
		backend.on(`GET /v1/tasks/${task(3).id}`, () => reply(list().tasks[2]));
		backend.on(`GET /v1/task-lists/${list().id}`, () => reply(list()));
		backend.on(`POST /v1/tasks/${task(3).id}/review`, () => reply({ ...list().tasks[2], status: 'done' }));
		await page.goto(`/tugas/${task(3).id}`);
		const dialog = page.getByRole('dialog', { name: 'Code review' });
		await expect(dialog).toContainText('Tidak ada masalah');
		await expect(dialog.getByRole('link')).toHaveCount(1);
		await dialog.getByRole('button', { name: 'Nyatakan hasil' }).click();
		await dialog.getByRole('button', { name: 'Sudah benar' }).click();
		await expect(dialog.getByRole('button', { name: 'Nyatakan hasil' })).toBeVisible();
		expect(backend.calls[0].body).toEqual({ passed: true });
		const done = list();
		done.tasks[2].status = 'done';
		backend.push('task_list.updated', done);
		await expect(dialog.getByRole('button', { name: 'Nyatakan hasil' })).toHaveCount(0);
		await dialog.getByRole('button', { name: 'Tutup' }).click();
		await expect(page).toHaveURL('/tugas');
	});

	test('hasil kerja agent tampil di tugas dan sesinya, dan hanya link web yang bisa dibuka', async ({ page, backend }) => {
		const results: Task['results'] = [
			{ kind: 'commit', text: '3f2c1ab Tambah form login' },
			{ kind: 'pr', text: 'https://contoh.test/pr/12' },
			{ kind: 'pr', text: 'javascript:alert(1)' },
			{ kind: 'file', text: '/srv/contoh/docs/login.md cara kerja login' },
			{ kind: 'test', text: 'npm test passed, 42 tes lolos' }
		];
		const summary = 'Form login selesai dan sudah dites.\n\nResults:\n- commit: 3f2c1ab Tambah form login\n- pr: https://contoh.test/pr/12';
		const done = task(1, { title: 'Form login', status: 'done', summary, links: ['https://contoh.test/pr/12'], results });
		backend.taskLists = [taskList([done, task(2, { title: 'Dokumentasi' })])];
		backend.sessions = [aiSession({ agent: run({ state: 'idle', results }) })];
		await page.goto(`/tugas/${done.id}`);
		const dialog = page.getByRole('dialog', { name: 'Form login' });
		await expect(dialog.getByText('Form login selesai dan sudah dites.')).toHaveText('Form login selesai dan sudah dites.');
		await expect(dialog.getByRole('listitem')).toHaveCount(5);
		await expect(dialog.getByRole('link')).toHaveText(['https://contoh.test/pr/12', '/srv/contoh/docs/login.md']);
		await expect(dialog.getByRole('link').last()).toHaveAttribute('href', `/file?server=${done.server.id}&path=%2Fsrv%2Fcontoh%2Fdocs&buka=%2Fsrv%2Fcontoh%2Fdocs%2Flogin.md`);
		await page.goto(`/sesi/${aiSession().id}`);
		await expect(page.getByRole('complementary', { name: 'Langkah AI' })).toContainText('3f2c1ab Tambah form login');
	});
});

test('sesi AI menampilkan langkahnya dan kendali bisa dikembalikan ke AI', async ({ page, backend }) => {
	backend.sessions = [aiSession()];
	backend.on('GET /v1/ai-actions', () => ({
		body: {
			message: 'ok', meta: { total_count: 1, total_page: 1, page: 1, count: 1 },
			data: [{ id: 'x', kind: 'command', content: 'go test ./...', purpose: '', status: 'running', exit_code: null, created_at: new Date().toISOString() }]
		}
	}));
	const mine = aiSession({ control: { holder: { id: me.id, name: me.name }, kind: 'user', since: null, local: false } });
	backend.on(`POST /v1/sessions/${aiSession().id}/control`, (body) => reply(body.action === 'take' ? mine : aiSession()));
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto(`/sesi/${aiSession().id}`);
	await expect(page.getByText('Dikendalikan AI')).toBeVisible();
	await expect(page.getByRole('complementary', { name: 'Langkah AI' })).toContainText('Tanpa deskripsi');
	const groups = page.getByRole('complementary', { name: 'Daftar sesi' });
	await expect(groups.getByRole('heading', { name: 'Grumin' })).toBeVisible();
	await expect(groups.getByRole('heading', { name: 'Booking API' })).toBeVisible();
	await page.getByRole('button', { name: 'Ambil alih' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Ambil alih' }).click();
	await page.getByRole('button', { name: 'Kembalikan ke AI' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Kembalikan' }).click();
	await expect(page.getByText('Dikendalikan AI')).toBeVisible();
});

test('memulai Codex atau Claude Code memakai profil yang siap di server itu', async ({ page, backend }) => {
	const ready = account({ id: 'siap', label: 'Pribadi', servers: [{ ...account().servers[0], status: 'logged_in' }] });
	backend.accounts = [account(), ready];
	backend.on('POST /v1/ai/runs', () => reply(session({ id: 'baru', name: 'Claude' }), 201));
	await page.goto('/sesi?baru');
	const dialog = page.getByRole('dialog', { name: 'Mulai sesi' });
	await dialog.getByRole('radio', { name: /Claude Code/ }).check();
	await expect(dialog.getByRole('radio', { name: /Pribadi/ })).toBeChecked();
	await expect(dialog.getByRole('radio', { name: /Kantor/ })).toHaveAccessibleName(/Belum login di server ini/);
	await dialog.getByLabel('Folder kerja').fill('/srv/app');
	await dialog.getByRole('button', { name: 'Mulai sesi' }).click();
	await expect(page).toHaveURL('/sesi/baru');
	expect(backend.calls[0].body).toMatchObject({ account_id: 'siap', model: 'sonnet', working_directory: '/srv/app' });
});

test('project menampilkan sesi, folder kerja, dan chat', async ({ page, backend }) => {
	backend.projects = [project()];
	backend.sessions = [aiSession()];
	backend.on(`PATCH /v1/projects/${project().id}`, () => reply(project({ name: 'Grumin Baru' })));
	await page.goto('/project');
	await expect(page.getByRole('heading', { name: 'Grumin', level: 1 })).toBeVisible();
	await expect(page.getByRole('link', { name: /Backend booking/ })).toBeVisible();
	await expect(page.getByRole('link', { name: '/srv/contoh/api' })).toHaveAttribute('href', /path=%2Fsrv%2Fcontoh%2Fapi/);
	await page.getByRole('button', { name: 'Ubah nama' }).click();
	await page.getByLabel('Nama', { exact: true }).fill('Grumin Baru');
	backend.projects = [project({ name: 'Grumin Baru' })];
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(page.getByRole('heading', { name: 'Grumin Baru', level: 1 })).toBeVisible();
});

test('referensi project bisa ditambah, diubah, dan dihapus', async ({ page, backend }) => {
	const repo = { name: 'Repo backend', url: 'https://github.com/contoh/api' };
	const spec = { name: 'Spesifikasi API', url: 'https://docs.contoh.id/api' };
	// The backend keeps what it was sent.
	backend.on(`PATCH /v1/projects/${project().id}`, (body) => {
		backend.projects = [project(body)];
		return reply(backend.projects[0]);
	});
	const sent = () => backend.calls.at(-1)?.body;
	backend.projects = [project({ references: [repo] })];
	await page.goto('/project');
	await expect(page.getByRole('link', { name: 'Repo backend' })).toHaveAttribute('href', repo.url);

	await page.getByRole('button', { name: 'Tambah referensi' }).click();
	const save = page.getByRole('button', { name: 'Simpan' });
	await page.getByLabel('Nama', { exact: true }).fill(spec.name);
	await expect(save).toBeDisabled();
	await page.getByLabel('Tautan', { exact: true }).fill(spec.url);
	await save.click();
	await expect(page.getByRole('link', { name: spec.name })).toBeVisible();
	expect(sent()).toEqual({ references: [repo, spec] });

	await page.getByRole('button', { name: 'Tindakan untuk referensi Repo backend' }).click();
	await page.getByRole('button', { name: 'Ubah', exact: true }).click();
	await page.getByLabel('Nama', { exact: true }).fill('Repo API');
	await save.click();
	await expect(page.getByRole('link', { name: 'Repo API' })).toBeVisible();
	expect(sent()).toEqual({ references: [{ ...repo, name: 'Repo API' }, spec] });

	await page.getByRole('button', { name: 'Tindakan untuk referensi Repo API' }).click();
	await page.getByRole('button', { name: 'Hapus', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Hapus' }).click();
	await expect(page.getByRole('link', { name: 'Repo API' })).toHaveCount(0);
	expect(sent()).toEqual({ references: [spec] });
});

test('referensi project hanya bisa dilihat tanpa session:control', async ({ page, backend }) => {
	backend.me = { ...me, permissions: ['session:read'] };
	backend.projects = [project({ references: [{ name: 'Repo backend', url: 'https://github.com/contoh/api' }] })];
	await page.goto('/project');
	await expect(page.getByRole('link', { name: 'Repo backend' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Tambah referensi' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: /Tindakan untuk referensi/ })).toHaveCount(0);
});

test('Komputer tampil dengan jenisnya dan aksesnya bisa dicabut', async ({ page, backend }) => {
	const pc = server({ name: 'PC Rumah', platform: 'linux', agent: true, host: 'PC-RUMAH', port: 0, username: '', sudo: 'off', latest_agent_version: null });
	backend.servers = [pc];
	backend.on(`DELETE /v1/servers/${pc.id}`, () => reply(undefined));
	await page.goto('/server');
	await expect(page.getByRole('row', { name: /PC Rumah/ })).toContainText('Komputer');
	await page.getByRole('link', { name: 'PC Rumah' }).click();
	await expect(page.getByRole('heading', { name: 'Keamanan file' })).toHaveCount(0);
	await expect(page.getByText('Cocokkan, lalu hubungkan')).toHaveCount(0);
	await expect(page.getByText('Izin sudo')).toHaveCount(0);
	await page.getByRole('button', { name: 'Cabut akses' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Cabut akses' }).click();
	await expect(page).toHaveURL('/server');
	await expect(page.getByRole('link', { name: 'PC Rumah' })).toHaveCount(0);
});

test('memasang CLI menampilkan command-nya dulu', async ({ page, backend }) => {
	backend.on(`POST /v1/servers/${server().id}/ai/install`, () => reply(session({ id: 'pasang' }), 201));
	await page.goto(`/server/${server().id}`);
	await page.getByRole('button', { name: 'Pasang', exact: true }).click();
	await expect(page.getByRole('dialog')).toContainText('curl -fsSL https://contoh.test/install.sh | sh');
	expect(backend.calls).toHaveLength(0);
	await page.getByRole('button', { name: 'Pasang Codex' }).click();
	await expect(page).toHaveURL('/sesi/pasang');
});

test('masa simpan rekaman yang lebih pendek dikonfirmasi karena langsung menghapus', async ({ page, backend }) => {
	backend.on('PATCH /v1/settings', (body) => reply({ sudo_confirmation: 'off', recording_days: body.recording_days }));
	await page.goto('/pengaturan');
	const panel = page.locator('section', { has: page.getByRole('heading', { name: 'Rekaman terminal' }) });
	await panel.getByLabel('Simpan selama').selectOption('custom');
	await panel.getByLabel('Jumlah hari').fill('3');
	await panel.getByRole('button', { name: 'Simpan' }).click();
	expect(backend.calls).toHaveLength(0);
	await page.getByRole('dialog').getByRole('button', { name: 'Simpan dan hapus' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	expect(backend.calls[0].body).toEqual({ recording_days: 3 });
});

test('di ponsel semua halaman tetap bisa dicapai', async ({ page, backend }) => {
	backend.audit = [event(1)];
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	await page.getByRole('button', { name: 'Lainnya' }).click();
	await page.getByRole('link', { name: 'Akun AI' }).click();
	await expect(page).toHaveURL('/akun-ai');
	await expect(page.getByRole('button', { name: 'Hentikan semua AI' })).toBeVisible();
	for (const path of ['/', '/tugas', '/project', '/file', '/koneksi', '/akun-ai', '/akun-ai/pemakaian', '/pengaturan']) {
		await page.goto(path);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
		expect(wide, path).toBeLessThanOrEqual(0);
	}
});

test('prioritas akun diatur per server, dan akun bawaan tidak bisa dilogout dari Jentera', async ({ page, backend }) => {
	const path = `/v1/servers/${server().id}/ai`;
	const builtin = account({ id: 'bawaan', label: 'Bawaan', kind: 'builtin', machine: { id: server().id, name: 'dev-jkt-01' }, plan: 'max' });
	backend.accounts = [account(), builtin];
	const state = serverAI();
	state.clis[1] = { ...state.clis[1], outdated: true, min_version: '2.5.0' };
	state.accounts.push({ id: 'bawaan', provider: 'claude', label: 'Bawaan', kind: 'builtin', note: '', ask_first: false, managed: false, enabled: true, can_manage: true, can_use: true, status: 'logged_in' });
	backend.on(`GET ${path}`, () => reply(state));
	backend.on(`PUT ${path}`, () => reply({ ...state, accounts: state.accounts.toReversed() }));
	await page.goto(`/server/${server().id}`);
	await expect(page.getByText('diuji mulai versi 2.5.0')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Perbarui', exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Login', exact: true })).toHaveCount(1);
	await expect(page.getByText('Siap, dipakai lebih dulu')).toHaveCount(1);
	await page.getByRole('button', { name: 'Naikkan Claude Code, Bawaan' }).click();
	await expect(page.getByRole('button', { name: 'Naikkan Claude Code, Bawaan' })).toBeDisabled();
	expect(backend.calls[0].body).toEqual({ account_ids: ['bawaan', account().id] });

	await page.goto('/akun-ai');
	await expect(page.getByText('Hanya di dev-jkt-01, paket max')).toBeVisible();
	await expect(page.getByRole('row', { name: /Bawaan/ })).toHaveCount(0);
	await page.getByRole('button', { name: 'Tindakan untuk Claude Code, Bawaan di dev-jkt-01' }).click();
	await expect(page.getByRole('button', { name: 'Pilih model' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Hapus' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Pasang API key' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	backend.calls.length = 0;
	await page.getByRole('switch', { name: 'Boleh dipakai AI' }).click();
	await expect.poll(() => backend.calls.map((c) => c.body)).toEqual([{ account_ids: [account().id] }]);
});

test('catatan dan aturan bertanya dikirim, lalu terlihat saat memilih profil', async ({ page, backend }) => {
	const rules = { note: 'Jangan sering dipakai', ask_first: true };
	backend.accounts = [account({ servers: [{ ...account().servers[0], status: 'logged_in' }] })];
	backend.on(`PATCH /v1/ai/accounts/${account().id}`, () => reply({ ...backend.accounts[0], ...rules }));
	await page.goto('/akun-ai');
	await page.getByRole('button', { name: 'Tindakan untuk Claude Code, Kantor' }).click();
	await page.getByRole('button', { name: 'Ubah profil' }).click();
	const dialog = page.getByRole('dialog', { name: 'Ubah Claude Code, Kantor' });
	await dialog.getByLabel('Catatan pemakaian').fill(` ${rules.note} `);
	await dialog.getByRole('switch', { name: 'Tanya dulu sebelum dipakai' }).check();
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	const text = 'AI tanya dulu sebelum memakainya. Jangan sering dipakai';
	await expect(page.getByRole('row', { name: /Kantor/ })).toContainText(text);
	expect(backend.calls[0].body).toMatchObject(rules);
	backend.accounts[0] = { ...backend.accounts[0], ...rules };
	await page.goto('/sesi?baru');
	await page.getByRole('radio', { name: /Claude Code/ }).check();
	await expect(page.getByRole('radio', { name: /Kantor/ })).toHaveAccessibleName(new RegExp(text));
});

test('profil dari komputer hanya diubah di komputernya', async ({ page, backend }) => {
	const pc = server({ agent: true, platform: 'windows' });
	const path = `/v1/servers/${pc.id}/ai`;
	const machine = { id: pc.id, name: pc.name };
	const at = { ...account().servers[0], status: 'logged_out' as const };
	backend.servers = [pc];
	backend.accounts = [
		account({ machine, managed: true, note: 'Punya kantor', servers: [at] }),
		account({ id: 'dicabut', label: 'Lama', machine, managed: true, servers: [] }),
		account({ id: 'bawaan', label: 'Bawaan', kind: 'builtin', machine, managed: true, servers: [at] })
	];
	const [one] = serverAI().accounts;
	const state = serverAI({
		accounts: [
			{ ...one, managed: true, note: 'Punya kantor' }, { ...one, id: 'bawaan', label: 'Bawaan', kind: 'builtin', managed: true },
			{ ...one, id: 'a', label: 'Satu' }, { ...one, id: 'b', label: 'Dua' }
		]
	});
	backend.on(`GET ${path}`, () => reply(state));
	backend.on(`PUT ${path}`, () => reply(state));
	await page.goto(`/server/${pc.id}`);
	await expect(page.getByText('Punya kantor')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Login', exact: true })).toHaveCount(2);
	await expect(page.getByRole('button', { name: /^Naikkan/ })).toHaveCount(2);
	await expect(page.getByRole('button', { name: 'Naikkan Claude Code, Satu' })).toBeDisabled();
	await page.getByRole('button', { name: 'Naikkan Claude Code, Dua' }).click();
	await expect.poll(() => backend.calls.map((c) => c.body)).toEqual([{ account_ids: [one.id, 'bawaan', 'b', 'a'] }]);
	await page.getByRole('button', { name: 'Atur profil' }).click();
	await expect(page.getByRole('switch', { name: 'Claude Code, Kantor' })).toBeDisabled();
	await expect(page.getByRole('switch', { name: 'Claude Code, Satu' })).toBeEnabled();

	await page.goto('/akun-ai');
	await expect(page.getByRole('switch')).toHaveCount(0);
	await page.getByRole('button', { name: /^Lihat server Claude Code, Kantor/ }).click();
	await expect(page.getByText(`Diatur di aplikasi Jentera di ${pc.name}`)).toHaveCount(2);
	await expect(page.getByRole('button', { name: /^Login/ })).toHaveCount(0);
	await page.getByRole('button', { name: /^Tindakan untuk Claude Code, Kantor/ }).click();
	await expect(page.getByRole('button', { name: 'Hapus' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Ubah profil' }).click();
	await expect(page.getByLabel('Catatan pemakaian')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: /^Tindakan untuk Claude Code, Lama/ }).click();
	await expect(page.getByRole('button', { name: 'Hapus' })).toBeVisible();
});

test('pencarian membuka server, sesi, dan project', async ({ page, backend }) => {
	backend.sessions = [aiSession()];
	await page.goto('/');
	const search = page.getByRole('searchbox', { name: 'Cari sesi, project, atau server' });
	await search.fill('grumin');
	await page.getByRole('list', { name: 'Hasil pencarian' }).getByRole('link').click();
	await expect(page).toHaveURL(new RegExp(`/project/${project().id}$`));
	await search.fill('backend');
	await search.press('Enter');
	await expect(page).toHaveURL(`/sesi/${aiSession().id}`);
	await search.fill('tidak-ada');
	await expect(page.getByText('Tidak ada yang cocok')).toBeVisible();
});

test('login dengan email lain harus dipilih dulu', async ({ page, backend }) => {
	const at = { ...account().servers[0], status: 'other_account' as const, email: 'pribadi@contoh.test' };
	backend.accounts = [account({ servers: [at] })];
	backend.on(`PATCH /v1/ai/accounts/${account().id}`, () => reply(account({ email: at.email, servers: [{ ...at, status: 'logged_in' }] })));
	await page.goto('/akun-ai');
	await expect(page.getByText('Akun tidak cocok')).toBeVisible();
	await page.getByRole('button', { name: 'Lihat server Claude Code, Kantor' }).click();
	await page.getByRole('button', { name: 'Periksa Claude Code, Kantor di dev-jkt-01' }).click();
	const dialog = page.getByRole('dialog', { name: 'Akun yang login tidak cocok' });
	await expect(dialog).toContainText('kantor@contoh.test');
	await dialog.getByRole('button', { name: 'Pakai akun ini' }).click();
	await expect(dialog).toHaveCount(0);
	await expect(page.getByText('Semua siap')).toBeVisible();
	expect(backend.calls[0].body).toEqual({ email: 'pribadi@contoh.test' });
});

test('kendali dari depan komputernya terlihat dan bisa diambil', async ({ page, backend }) => {
	backend.sessions = [session({ origin: 'pc', control: { holder: null, kind: null, since: null, local: true } })];
	await page.goto(`/sesi/${session().id}`);
	await expect(page.getByText('Dikendalikan dari komputernya')).toBeVisible();
	await page.getByRole('button', { name: 'Ambil alih' }).click();
	await expect(page.getByRole('dialog')).toContainText('orang di depan komputernya');
});

test('profil menunjukkan terpasang di server mana saja, yang bermasalah lebih dulu', async ({ page, backend }) => {
	backend.servers = [server(), server({ id: 'pc', name: 'laptop', platform: 'linux', agent: true, status: 'disconnected' })];
	const at = account().servers[0];
	const many = Array.from({ length: 7 }, (_, i) => ({ ...at, server: { id: `s${i}`, name: `srv-${i}` }, status: 'logged_in' as const }));
	backend.accounts = [account({ servers: [...many, { ...at, server: { id: 'pc', name: 'laptop' }, status: 'disconnected' }, { ...at, server: { id: 'z', name: 'zeta' }, status: 'expired' }] })];
	await page.goto('/akun-ai');
	const row = page.getByRole('row', { name: /Claude Code, Kantor/ });
	await expect(row).toContainText('9 server');
	await expect(row).toContainText('laptop, srv-0, dan 7 lainnya');
	await expect(row).toContainText('Login habis');
	await row.getByRole('button', { name: 'Lihat server Claude Code, Kantor' }).click();
	const places = page.getByRole('rowheader');
	await expect(places.nth(1)).toContainText('zeta');
	await expect(page.getByRole('row', { name: /laptop Komputer/ })).toContainText('Komputer offline');
	await page.getByRole('button', { name: 'Tampilkan 4 server lagi' }).click();
	await expect(places).toHaveCount(10);
});

test('workspace Lokal tidak punya login, dan memasang Agent dari komputer user', async ({ page, backend }) => {
	backend.me = { ...me, local: true };
	const pending = server({ status: 'pending', enrollment: null });
	backend.servers = [pending];
	backend.on(`POST /v1/servers/${pending.id}/enrollments`, () => reply({ command: 'contoh | ssh admin@server', run_on: 'computer', expires_at: '2099-01-01T00:00:00Z' }));
	await page.goto('/pengaturan');
	await expect(page.getByRole('heading', { name: 'Rekaman terminal' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Konfirmasi izin sudo' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Perangkat yang sedang masuk' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Notifikasi' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Akun', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Keluar' })).toHaveCount(0);
	await page.goto('/server/tambah');
	await expect(page.getByLabel('Host')).toBeVisible();
	await expect(page.getByRole('radio')).toHaveCount(0);
	await page.goto(`/server/${pending.id}`);
	await page.getByRole('button', { name: 'Buat perintah baru' }).click();
	await expect(page.getByText('Tempel di terminal komputermu sendiri')).toBeVisible();
});

test('pilihan tampilan mengikuti tab lain', async ({ page, backend, context }) => {
	backend.sessions = [];
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	const other = await context.newPage();
	await other.goto('/icon-192.png');
	await other.evaluate(() => localStorage.setItem('jentera:mode', 'dark'));
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await other.evaluate(() => localStorage.removeItem('jentera:mode'));
	await expect(page.locator('html')).not.toHaveAttribute('data-theme');
});

test('di workspace Lokal, aplikasi AI disambungkan lewat command', async ({ page, backend }) => {
	const mcp_command = '"C:\\Program Files\\Jentera\\Jentera.exe" mcp';
	backend.on('GET /v1/info', () => reply({ name: 'Lokal', api_version: '0.2.0', apps_url: '', mcp_command }));
	await page.goto('/koneksi');
	await expect(page.getByText(`claude mcp add jentera-lokal -- ${mcp_command}`)).toBeVisible();
	await expect(page.getByText(`codex mcp add jentera-lokal -- ${mcp_command}`)).toBeVisible();
	await expect(page.getByText('/mcp', { exact: false }).filter({ hasText: 'http' })).toHaveCount(0);
});

test('kalau login memakai email lain, akun itu bisa langsung dipakai', async ({ page, backend }) => {
	const at = account().servers[0];
	backend.accounts = [account({ email: 'kantor@contoh.test' })];
	const login = { id: 'l1', account_id: account().id, server_id: server().id, status: 'failed', url: null, user_code: null, needs_code: false, error: 'Kamu login sebagai lain@contoh.test', expires_at: '2099-01-01T00:00:00Z' };
	backend.on(`POST /v1/ai/accounts/${account().id}/login`, () => {
		backend.push('ai_account.updated', account({ email: 'kantor@contoh.test', servers: [{ ...at, status: 'other_account', email: 'lain@contoh.test' }] }));
		return reply(login);
	});
	await page.goto(`/akun-ai/login?account=${account().id}&server=${server().id}`);
	await page.getByRole('button', { name: 'Lanjut' }).click();
	await expect(page.getByRole('button', { name: 'Pakai akun ini' })).toBeVisible();
});

test('mulai sesi AI memilih model yang diizinkan', async ({ page, backend }) => {
	const at = account().servers[0];
	backend.accounts = [account({ models: [{ id: 'model-a', efforts: [] }], default_model: null, servers: [{ ...at, status: 'logged_in' }] })];
	backend.on('POST /v1/ai/runs', () => reply(session({ id: 'baru' }), 201));
	await page.goto('/sesi?baru');
	const dialog = page.getByRole('dialog');
	await dialog.getByText('Claude Code', { exact: true }).click();
	await dialog.getByLabel('Folder kerja').fill('/srv');
	await dialog.getByRole('button', { name: 'Mulai sesi' }).click();
	await expect(page).toHaveURL('/sesi/baru');
	expect(backend.calls[0].body).toMatchObject({ model: 'model-a' });
});
