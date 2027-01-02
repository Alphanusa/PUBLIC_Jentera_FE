import { accessRequest, approval, everything, expect, me, other, server, session, test } from './backend';

const reply = (data: unknown, status = 200) => ({ status, body: { message: 'ok', data } });
const failure = (status: number, error: string, message: string, data?: unknown) => ({ status, body: { message, error, data } });

test.describe('masuk', () => {
	test('membawa user kembali ke halaman yang diminta', async ({ page, backend }) => {
		backend.me = null;
		await page.goto('/audit');
		await expect(page).toHaveURL('/masuk?return_to=%2Faudit');
		const login = page.waitForRequest(/\/v1\/auth\/login/);
		await page.getByRole('button', { name: 'Masuk dengan Logto' }).click();
		expect(new URL((await login).url()).searchParams.get('return_to')).toBe('/audit');
	});

	test('tidak meneruskan alamat di luar Jentera', async ({ page, backend }) => {
		backend.me = null;
		for (const address of ['//jahat.test', '/\\jahat.test', 'https://jahat.test']) {
			await page.goto(`/masuk?return_to=${encodeURIComponent(address)}`);
			const login = page.waitForRequest(/\/v1\/auth\/login/);
			await page.getByRole('button', { name: 'Masuk dengan Logto' }).click();
			expect(new URL((await login).url()).searchParams.get('return_to')).toBe('/');
		}
	});

	test('menjelaskan akun yang belum diberi akses', async ({ page, backend }) => {
		backend.me = null;
		await page.goto('/masuk?error=no_access');
		await expect(page.getByText('Akunmu belum diberi akses')).toBeVisible();
	});

	test('sesi yang berakhir di tengah jalan kembali ke halaman masuk', async ({ page, backend }) => {
		await page.goto('/server');
		await expect(page.getByRole('link', { name: 'dev-jkt-01' })).toBeVisible();
		backend.me = null;
		await backend.events!.close({ code: 4401 });
		await expect(page).toHaveURL(/\/masuk/);
	});
});

test('pelihat tidak melihat tombol yang mengubah sesuatu', async ({ page, backend }) => {
	backend.me = { ...me, permissions: ['server:read', 'session:read'] };
	backend.approvals = [approval()];
	await page.goto('/server');
	await expect(page.getByRole('link', { name: 'dev-jkt-01' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Tambah server' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: /Buka terminal/ })).toHaveCount(0);

	await page.goto(`/sesi/${session().id}`);
	await expect(page.getByText('Kamu hanya bisa melihat')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Interrupt' })).toHaveCount(0);

	await page.goto('/izin');
	await page.getByRole('button', { name: 'Lihat' }).click();
	await expect(page.getByRole('dialog').getByText('systemctl reload caddy')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Izinkan sekali' })).toHaveCount(0);
});

test('wizard mendaftarkan server lalu menghubungkannya setelah fingerprint dicocokkan', async ({ page, backend }) => {
	backend.servers = [];
	const added = server({ status: 'pending', readiness: null, agent_version: null, enrollment: null });
	const expires_at = new Date(Date.now() + 15 * 60_000).toISOString();
	backend.on('POST /v1/servers', () =>
		reply({ server: added, enrollment: { command: 'curl -fsSL https://jentera.contoh.test/s/abc | sudo bash', expires_at } }, 201)
	);
	backend.on(`POST /v1/servers/${added.id}/host-key/scan`, () =>
		reply({ algorithm: 'ssh-ed25519', fingerprint: 'SHA256:abcdef', trusted: false })
	);
	backend.on(`POST /v1/servers/${added.id}/connect`, () => reply(server()));

	await page.goto('/server/tambah');
	await page.getByRole('button', { name: 'Lanjut', exact: true }).click();
	await expect(page.getByText('Wajib diisi')).toHaveCount(2);
	expect(backend.calls).toEqual([]);

	await page.getByLabel('Host').fill('192.0.2.11');
	await page.getByLabel('Nama server').fill('dev-jkt-01');
	await page.getByLabel('Deskripsi').fill('Server staging untuk API booking');
	await page.getByRole('button', { name: 'Lanjut', exact: true }).click();
	await expect(page.getByText('| sudo bash')).toBeVisible();
	expect(backend.calls[0]).toMatchObject({ route: 'POST /v1/servers', body: { description: 'Server staging untuk API booking' } });
	await expect(page.getByText(/berlaku 1[45] menit/)).toBeVisible();

	backend.push('server.updated', { ...added, enrollment: { expires_at, used_at: new Date().toISOString() } });
	await expect(page.getByText('Script sudah diunduh')).toBeVisible();

	await page.getByRole('button', { name: 'Ambil fingerprint' }).click();
	await expect(page.getByText('SHA256:abcdef')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Hubungkan' })).toBeDisabled();
	await page.getByLabel('Sudah kucocokkan').check();
	await page.getByRole('button', { name: 'Hubungkan' }).click();
	await expect(page).toHaveURL(`/server/${added.id}`);
	expect(backend.calls.at(-1)).toEqual({ route: `POST /v1/servers/${added.id}/connect`, body: { fingerprint: 'SHA256:abcdef' } });
});

test('deskripsi server bisa diubah dan tampil di detail', async ({ page, backend }) => {
	const { id } = server();
	backend.on(`PATCH /v1/servers/${id}`, (body) => reply(server(body)));
	await page.goto(`/server/${id}`);
	await expect(page.getByText('Belum diisi.')).toBeVisible();
	await page.getByRole('button', { name: 'Ubah' }).click();
	await page.getByLabel('Deskripsi').fill('Database produksi.\nJangan restart siang hari.');
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(page.getByText('Jangan restart siang hari.')).toBeVisible();
	await page.getByRole('link', { name: 'Server', exact: true }).click();
	await expect(page.getByRole('row', { name: /dev-jkt-01/ })).toContainText('Database produksi.');
	expect(backend.calls).toHaveLength(1);
	expect(backend.calls[0].body.description).toBe('Database produksi.\nJangan restart siang hari.');
});

test('folder project diganti di server, tapi tidak untuk komputer', async ({ page, backend }) => {
	const { id } = server();
	backend.on(`PATCH /v1/servers/${id}`, (body) => reply(server(body)));
	await page.goto(`/server/${id}`);
	await expect(page.getByText('/home/jentera/projects', { exact: true })).toBeVisible();
	const edit = page.getByRole('button', { name: 'Ubah' });
	const save = page.getByRole('button', { name: 'Simpan' });
	await edit.click();
	await page.getByLabel('Folder project').fill('kerja');
	await save.click();
	await expect(page.getByText('Path lengkap, diawali / atau ~/')).toBeVisible();
	await page.getByLabel('Folder project').fill('/srv/kerja');
	await save.click();
	await expect(page.getByText('/srv/kerja', { exact: true })).toBeVisible();
	await edit.click();
	await save.click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	expect(backend.calls.map((call) => call.body.project_folder)).toEqual(['/srv/kerja', undefined]);

	backend.servers = [server({ agent: true, platform: 'windows', project_folder: '/D:/Kerja' })];
	await page.goto(`/server/${id}`);
	await expect(page.getByText('/D:/Kerja', { exact: true })).toBeVisible();
	await expect(page.getByText('dipilih di aplikasi Jentera di komputer itu')).toBeVisible();
	await edit.click();
	await expect(page.getByLabel('Folder project')).toHaveCount(0);
});

test('batas pekerjaan berat diatur di server, tapi tidak untuk Windows', async ({ page, backend }) => {
	const { id } = server();
	backend.on(`PATCH /v1/servers/${id}`, (body) => reply(server(body)));
	await page.goto(`/server/${id}`);
	const panel = page.locator('section', { hasText: 'Pekerjaan berat' });
	await expect(panel).toContainText('Tanpa batas');
	const edit = page.getByRole('button', { name: 'Ubah' });
	const save = page.getByRole('button', { name: 'Simpan' });
	const limit = page.getByLabel('Batas pekerjaan berat');
	await edit.click();
	await limit.fill('21');
	await save.click();
	await expect(page.getByText('Isi 1 sampai 20, atau kosongkan')).toBeVisible();
	await limit.fill('2');
	await save.click();
	await expect(panel).toContainText('Paling banyak 2 bersamaan');
	await edit.click();
	await expect(limit).toHaveValue('2');
	await limit.fill('');
	await save.click();
	await expect(panel).toContainText('Tanpa batas');
	expect(backend.calls.map((call) => call.body.heavy_limit)).toEqual([2, 0]);

	backend.servers = [server({ agent: true, platform: 'windows' })];
	await page.goto(`/server/${id}`);
	await expect(page.getByRole('heading', { name: 'Folder project' })).toBeVisible();
	await expect(panel).toHaveCount(0);
	await edit.click();
	await expect(page.getByLabel('Nama server')).toBeVisible();
	await expect(limit).toHaveCount(0);
});

test('kunci pemeriksa izin tampil dengan namanya, path-nya cukup sekali', async ({ page, backend }) => {
	const path = '/etc/jentera/00000000-0000-4000-8000-000000000001/izin.pub';
	const { readiness } = server();
	backend.servers = [server({ readiness: { ...readiness!, files: [{ path, ok: true, detail: 'root:root 644' }] } })];
	await page.goto(`/server/${server().id}`);
	await expect(page.getByRole('heading', { name: 'Kunci pemeriksa izin' })).toBeVisible();
	await expect(page.getByText(path)).toHaveCount(1);
});

test('server yang dihapus hilang dari daftar', async ({ page, backend }) => {
	const { id } = server();
	backend.on(`DELETE /v1/servers/${id}`, () => reply(null));
	await page.goto(`/server/${id}`);
	await page.getByRole('button', { name: 'Hapus' }).click();
	await page.getByRole('button', { name: 'Hapus server' }).click();
	await expect(page).toHaveURL('/server');
	await expect(page.getByText('dev-jkt-01')).toHaveCount(0);
});

test('fingerprint yang berubah saat menghubungkan harus dicocokkan ulang', async ({ page, backend }) => {
	backend.servers = [server({ status: 'host_key_changed' })];
	const id = server().id;
	backend.on(`POST /v1/servers/${id}/host-key/scan`, () => reply({ algorithm: 'ssh-ed25519', fingerprint: 'SHA256:satu', trusted: false }));
	backend.on(`POST /v1/servers/${id}/connect`, () => failure(409, 'fingerprint_mismatch', 'Server memberi host key lain.'));
	await page.goto(`/server/${id}`);
	await expect(page.getByText('Identitas server berubah')).toBeVisible();
	await page.getByRole('button', { name: 'Ambil fingerprint' }).click();
	await page.getByLabel('Sudah kucocokkan').check();
	await page.getByRole('button', { name: 'Hubungkan' }).click();
	await expect(page.getByText('Server memberi host key lain.')).toBeVisible();
	await expect(page.getByText('SHA256:satu')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Hubungkan' })).toHaveCount(0);
});

test.describe('terminal', () => {
	const path = `/sesi/${session().id}`;
	const type = async (page: import('@playwright/test').Page, text: string) => {
		await page.locator('.xterm-helper-textarea').focus();
		await page.keyboard.type(text);
	};

	test('satu klik di daftar server membuka terminal SSH biasa', async ({ page, backend }) => {
		backend.sessions = [];
		backend.on('POST /v1/sessions', (body) => {
			const made = session({ name: String(body.name) });
			backend.sessions = [made];
			return reply(made, 201);
		});
		await page.goto('/server');
		await page.getByRole('button', { name: 'Buka terminal di dev-jkt-01' }).click();
		await expect(page).toHaveURL(path);
		await expect(page.getByText('Kamu memegang kendali')).toBeVisible();
		await expect.poll(() => backend.sizes.at(-1)?.cols).toBeGreaterThan(80);
		await type(page, 'ls\r');
		await expect.poll(() => backend.typed).toBe('ls\r');
	});

	test('terminal pas di tempatnya, tanpa scrollbar', async ({ page, backend }) => {
		await page.goto(path);
		await expect.poll(() => backend.sizes.length).toBeGreaterThan(0);
		const box = page.getByRole('region', { name: /terminal/i });
		const over = () => box.evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]);
		await expect.poll(over).toEqual([0, 0]);
		const unused = box.locator('.xterm-viewport');
		await expect(unused).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
		await expect(unused).toHaveCSS('overflow-y', 'hidden');
	});

	test('ukuran terminal mengikuti jendela', async ({ page, backend }) => {
		await page.goto(path);
		await expect.poll(() => backend.sizes.length).toBeGreaterThan(0);
		const before = backend.sizes.at(-1)!;
		await page.setViewportSize({ width: 1000, height: 600 });
		await expect.poll(() => backend.sizes.at(-1)!.cols).toBeLessThan(before.cols);
		await expect.poll(() => backend.sizes.at(-1)!.rows).toBeLessThan(before.rows);
	});

	test('jawaban otomatis xterm untuk output lama tidak terkirim ke server', async ({ page, backend }) => {
		const query = '\x1b[c\x1b[6n';
		backend.greeting = query;
		await page.goto(path);
		await expect(page.getByText('Kamu memegang kendali')).toBeVisible();
		await type(page, 'a');
		await expect.poll(() => backend.typed).toBe('a');
		backend.output(query.length, '\x1b[6n');
		await expect.poll(() => backend.typed).toMatch(/^a\x1b\[\d+;\d+R$/);
	});

	test('pengamat tidak bisa mengetik sampai mengambil alih', async ({ page, backend }) => {
		const held = session({ control: { holder: other, kind: 'user', since: null, local: false } });
		backend.sessions = [held];
		backend.on(`POST /v1/sessions/${held.id}/control`, () => reply(session()));
		await page.goto(path);
		await expect(page.getByText('Kamu sedang mengamati')).toBeVisible();
		await type(page, 'rm');
		await page.getByRole('button', { name: 'Ambil alih' }).click();
		await expect(page.getByText('Ketikan dari Raka Contoh berhenti')).toBeVisible();
		await page.getByLabel('Alasan').fill('Membetulkan port');
		await page.getByRole('dialog').getByRole('button', { name: 'Ambil alih' }).click();
		await expect(page.getByText('Kamu memegang kendali')).toBeVisible();
		expect(backend.typed).toBe('');
		expect(backend.calls.at(-1)?.body).toEqual({ action: 'take', note: 'Membetulkan port' });
		await type(page, 'ok');
		await expect.poll(() => backend.typed).toBe('ok');

		backend.terminal!.send(JSON.stringify({ type: 'session', session: held }));
		await expect(page.getByText('Kamu sedang mengamati')).toBeVisible();
		await type(page, 'x');
		expect(backend.typed).toBe('ok');
	});

	test('sambung ulang melanjutkan dari output terakhir', async ({ page, backend }) => {
		await page.goto(path);
		await expect(page.getByText('Kamu memegang kendali')).toBeVisible();
		await backend.terminal!.close({ code: 1001 });
		await expect(page.getByText('Koneksi ke Jentera putus')).toBeVisible();
		await expect.poll(() => backend.terminalUrls.length).toBe(2);
		expect(backend.terminalUrls[1]).toContain(`?stream=a&after=${backend.greeting.length}`);
		await expect(page.getByText('Kamu memegang kendali')).toBeVisible();
	});

	test('beberapa tab bisa terbuka dan menutup tab tidak mengakhiri terminal', async ({ page, backend }) => {
		const second = session({ id: '00000000-0000-4000-8000-000000000021', name: 'Cek log' });
		backend.sessions = [session(), second];
		await page.goto(path);
		await page.getByRole('link', { name: /Cek log/ }).click();
		const open = page.getByRole('navigation', { name: 'Terminal terbuka' });
		await expect(open.getByRole('link')).toHaveCount(2);
		await open.getByRole('button', { name: /Tutup tab Cek log/ }).click();
		await expect(page).toHaveURL(path);
		await expect(open.getByRole('link')).toHaveCount(1);
		expect(backend.calls).toEqual([]);
	});

	test('nama sesi yang panjang dipotong di dalam tab', async ({ page, backend }) => {
		const name = 'Android: penerimaan UnifiedPush dan status struk Aurelia';
		backend.sessions = [session({ name })];
		await page.goto(path);
		const tab = page.getByRole('navigation', { name: 'Terminal terbuka' }).getByRole('link', { name });
		await expect(tab).toBeVisible();
		expect(await tab.evaluate((link) => link.scrollWidth - link.clientWidth)).toBe(0);
	});
});

test.describe('izin sudo', () => {
	test('mengizinkan sekali', async ({ page, backend }) => {
		const request = approval();
		backend.approvals = [request];
		backend.on(`POST /v1/approvals/${request.id}/approve`, () => reply(approval({ status: 'approved', decided_by: me })));
		await page.goto('/izin');
		await page.getByRole('button', { name: 'Periksa dan jawab' }).click();
		await page.getByRole('button', { name: 'Izinkan sekali' }).click();
		await expect(page.getByText('Diizinkan oleh Dana Contoh')).toBeVisible();
		expect(backend.calls).toEqual([{ route: `POST /v1/approvals/${request.id}/approve`, body: { always: false, return_to: '/izin' } }]);
	});

	test('memperingatkan file yang bisa diubah AI dan karakter tersembunyi', async ({ page, backend }) => {
		backend.approvals = [approval({
			command: 'bash /srv/contoh/deploy.sh \u202Etxt', writable_args: ['/srv/contoh/deploy.sh'],
			can_always_allow: false, has_hidden_characters: true
		})];
		await page.goto('/izin');
		await page.getByRole('button', { name: 'Periksa dan jawab' }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByText('AI bisa mengubah isi /srv/contoh/deploy.sh')).toBeVisible();
		await expect(dialog.getByText('Command ini berisi karakter tersembunyi')).toBeVisible();
		await expect(dialog.getByText('U+202E')).toBeVisible();
		await expect(dialog.getByText('Selalu izinkan command persis ini')).toHaveCount(0);
	});

	test('memperingatkan command yang menerima ketikan di terminal', async ({ page, backend }) => {
		backend.approvals = [approval({ command: 'docker run --rm -it binwiederhier/ntfy:v2.41.0 user hash', terminal: true, can_always_allow: false })];
		await page.goto('/izin');
		await page.getByRole('button', { name: 'Periksa dan jawab' }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByText('Yang diketik di terminalnya ikut berjalan sebagai root')).toBeVisible();
		await expect(dialog.getByText('Selalu izinkan command persis ini')).toHaveCount(0);
	});

	test('memperingatkan asal sesi yang tidak cocok', async ({ page, backend }) => {
		backend.approvals = [approval({ session_check: 'mismatch' })];
		await page.goto('/izin');
		await expect(page.getByText('Asal sesinya tidak cocok')).toBeVisible();
		await expect(page.getByText('Mengaku dari sesi')).toBeVisible();
	});

	test('membuka Logto kalau butuh konfirmasi', async ({ page, backend }) => {
		const request = approval();
		backend.approvals = [request];
		backend.on(`POST /v1/approvals/${request.id}/approve`, () =>
			failure(403, 'confirmation_required', 'Perlu konfirmasi', { confirmation_url: 'https://logto.contoh.test/verify' })
		);
		await page.route('https://logto.contoh.test/**', (route) => route.fulfill({ body: 'Logto' }));
		await page.goto('/izin');
		await page.getByRole('button', { name: 'Periksa dan jawab' }).click();
		await page.getByRole('button', { name: 'Izinkan sekali' }).click();
		await expect(page).toHaveURL('https://logto.contoh.test/verify');
	});

	test('permintaan yang dijawab orang lain tetap di tempatnya tanpa tombol', async ({ page, backend }) => {
		const second = approval({ id: '00000000-0000-4000-8000-000000000031', command: 'apt-get update' });
		backend.approvals = [approval(), second];
		await page.goto('/izin');
		await expect(page.getByRole('button', { name: 'Periksa dan jawab' })).toHaveCount(2);
		backend.push('approval.updated', approval({ status: 'denied', decided_by: other }));
		await expect(page.getByText('Ditolak oleh Raka Contoh')).toBeVisible();
		await expect(page.getByRole('article').first()).toContainText('systemctl reload caddy');
		await expect(page.getByRole('button', { name: 'Periksa dan jawab' })).toHaveCount(1);
	});

	test('permintaan yang lewat waktunya tidak bisa dijawab', async ({ page, backend }) => {
		backend.approvals = [approval({ expires_at: new Date(Date.now() + 2500).toISOString() })];
		await page.goto('/izin');
		await page.getByRole('button', { name: 'Periksa dan jawab' }).click();
		await expect(page.getByRole('dialog').getByText('Kedaluwarsa, tidak dijalankan')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Izinkan sekali' })).toHaveCount(0);
	});
});

test('permission yang dicabut langsung mengubah tampilan', async ({ page, backend }) => {
	await page.goto('/server');
	await expect(page.getByRole('link', { name: 'Tambah server' })).toBeVisible();
	backend.me = { ...me, permissions: everything.filter((p) => p === 'server:read') };
	await backend.events!.close({ code: 4403 });
	await expect(page.getByRole('link', { name: 'Tambah server' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Sesi' })).toHaveCount(0);
});

test('notifikasi yang sudah mati bisa langsung dinyalakan lagi', async ({ page, context, backend }) => {
	await context.grantPermissions(['notifications']);
	// The test browser has no push service of its own.
	await page.addInitScript(() => {
		const endpoint = 'https://push.contoh.test/1';
		let made: PushSubscription | null = null;
		PushManager.prototype.getSubscription = async () => made;
		PushManager.prototype.subscribe = async () =>
			(made = { endpoint, unsubscribe: async () => true, toJSON: () => ({ endpoint, keys: { p256dh: 'a', auth: 'b' } }) } as unknown as PushSubscription);
	});
	let subscriptions: unknown[] = [];
	const answer = (data: unknown) => ({ body: { message: 'ok', data } });
	backend.on('GET /v1/push', () => answer({ public_key: 'BContoh', subscriptions }));
	backend.on('POST /v1/push/subscriptions', (body) => {
		subscriptions = [{ ...body, id: 'p1', current: true, created_at: new Date().toISOString() }];
		return answer(subscriptions[0]);
	});
	backend.on('POST /v1/push/subscriptions/p1/test', () => {
		subscriptions = [];
		return { status: 502, body: { message: 'Layanan notifikasi perangkat ini menolak', error: 'push_failed' } };
	});
	await page.goto('/pengaturan');
	const enable = page.getByRole('button', { name: 'Nyalakan di perangkat ini' });
	await enable.click();
	await page.getByRole('button', { name: 'Kirim percobaan' }).click();
	await expect(page.getByText('Layanan notifikasi perangkat ini menolak')).toBeVisible();
	await expect(enable).toBeVisible();
});

test('di aplikasi desktop, notifikasi diatur di aplikasinya', async ({ page, backend }) => {
	backend.on('GET /v1/push', () => ({ body: { message: 'ok', data: { public_key: 'BContoh', subscriptions: [] } } }));
	await page.route('**/pengaturan', async (route) => {
		const response = await route.fetch();
		await route.fulfill({ response, body: (await response.text()).replace('</head>', '<meta name="jentera-editor" content="/_desktop/edits"></head>') });
	});
	await page.goto('/pengaturan');
	await expect(page.getByText('Atur di halaman Komputer ini, lewat tombol Pengaturan aplikasi.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Nyalakan di perangkat ini' })).toHaveCount(0);
});

test('pemilik koneksi AI bisa dikabari dan menjawab permintaan akses tanpa izin sudo', async ({ page, backend }) => {
	backend.me = { ...me, permissions: ['server:read', 'mcp:manage'] };
	backend.accessRequests = [accessRequest()];
	backend.on('GET /v1/push', () => ({
		body: { message: 'ok', data: { public_key: 'BContoh', subscriptions: [{ id: 'p1', endpoint: 'https://push.contoh.test/1', name: 'HP', kinds: [], current: true, created_at: new Date().toISOString() }] } }
	}));
	await page.addInitScript(() => {
		const made = { endpoint: 'https://push.contoh.test/1' } as PushSubscription;
		ServiceWorkerContainer.prototype.getRegistration = async () => ({ pushManager: { getSubscription: async () => made } }) as unknown as ServiceWorkerRegistration;
	});
	await page.goto('/pengaturan');
	await expect(page.getByRole('switch', { name: 'AI minta izin atau akses' })).toBeVisible();
	await page.goto('/izin');
	await expect(page.getByRole('article', { name: 'Minta membuka server dev-jkt-01' }).getByRole('button', { name: 'Izinkan' })).toBeVisible();
	await expect(page.getByText('Akunmu tidak punya izin')).toHaveCount(0);
});

test.describe('file halaman yang belum sampai', () => {
	/** What Traefik answers while the web container is replaced, and what a cache in front of it can keep. */
	const absent = { status: 404, contentType: 'text/plain; charset=utf-8', headers: { 'X-Content-Type-Options': 'nosniff' }, body: '404 page not found' };
	const file = '**/_app/immutable/assets/Field.*.css';

	test('dicoba lagi sampai ada, lalu halamannya terbuka', async ({ page, backend }) => {
		backend.sessions = [];
		await page.clock.install();
		let asked = 0;
		await page.route(file, (route) => {
			asked++;
			return route.fulfill(absent);
		});
		await page.goto('/');
		await page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name: 'Sesi' }).click();
		await expect(page.getByText('Sebagian file Jentera belum bisa diambil')).toBeVisible();
		// The page, the check for what is missing, and the first try all ask once.
		await expect.poll(async () => {
			await page.clock.runFor(10_000);
			return asked;
		}).toBeGreaterThan(4);
		await expect(page.getByText('Sebagian file Jentera belum bisa diambil')).toBeVisible();

		await page.unroute(file);
		await expect(async () => {
			await page.clock.runFor(10_000);
			await expect(page.getByRole('heading', { name: 'Pilih sesi' })).toBeVisible({ timeout: 500 });
		}).toPass();
		await expect(page).toHaveURL('/sesi');
	});

	test('kesalahan lain tidak memuat ulang halaman sendiri', async ({ page }) => {
		await page.clock.install();
		// A page that arrives but fails, as a mistake in its code would.
		let loads = 0;
		await page.route(/\/_app\/immutable\/nodes\/.*\.js$/, async (route) => {
			const answer = await route.fetch();
			const body = await answer.text();
			await route.fulfill({ response: answer, body: body.includes('Pilih sesi') ? 'throw new Error("contoh")' : body });
		});
		page.on('domcontentloaded', () => loads++);
		await page.goto('/sesi');
		await expect(page.getByText('Ada kesalahan saat membuka halaman ini')).toBeVisible();
		await page.waitForLoadState('networkidle');
		await page.clock.runFor(60_000);
		await expect(page.getByRole('button', { name: 'Muat ulang' })).toBeVisible();
		expect(loads).toBe(1);
	});

	test('alamat yang tidak ada dijelaskan', async ({ page }) => {
		await page.goto('/tidak-ada');
		await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeVisible();
	});
});

test('komputer ditambahkan dari aplikasinya, bukan dari halaman Tambah server', async ({ page, backend }) => {
	backend.on('GET /v1/info', () => reply({ name: 'Jentera', api_version: '0.2.0', apps_url: 'https://contoh.test/unduh' }));
	await page.goto('/server/tambah');
	await expect(page.getByLabel('Host')).toBeVisible();
	await expect(page.getByRole('radio')).toHaveCount(0);
	await expect(page.getByText('klik Komputer ini di kanan atas')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Unduh aplikasinya' })).toHaveAttribute('href', 'https://contoh.test/unduh');
});

test('di aplikasi desktop, alamat yang disalin adalah alamat Jentera', async ({ page, backend }) => {
	backend.connections = [];
	// Stands in for the desktop app, which adds this line to the page.
	await page.route((url) => url.pathname === '/koneksi', async (route) => {
		const response = await route.fetch();
		const body = (await response.text()).replace('</head>', '<meta name="jentera-address" content="https://jentera.contoh.test"></head>');
		await route.fulfill({ response, body });
	});
	await page.goto('/koneksi');
	await expect(page.getByText('https://jentera.contoh.test/mcp', { exact: true })).toBeVisible();
});
