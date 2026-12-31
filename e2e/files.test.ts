import { expect, file, server, session, test } from './backend';

const reply = (data: unknown, status = 200, headers?: Record<string, string>) => ({ status, headers, body: { message: 'ok', data } });
const failure = (status: number, error: string, message: string, data?: unknown) => ({ status, body: { message, error, data } });
const files = `/v1/servers/${server().id}/files`;
const folder = (path: string, entries: ReturnType<typeof file>[]) => reply({ path, entries, truncated: false });

test.beforeEach(({ backend }) => {
	backend.on(`GET ${files}`, (_, url) =>
		url.searchParams.get('path') === '/srv/app'
			? folder('/srv/app', [file('/srv/app/.env'), file('/srv/app/baca.md')])
			: folder('/srv', [file('/srv/app', { type: 'directory' }), file('/srv/catatan.txt')])
	);
});

test('menelusuri folder lewat alamat, jadi tombol kembali bekerja', async ({ page }) => {
	await page.goto('/file');
	await page.getByRole('link', { name: 'app' }).click();
	await expect(page.getByRole('link', { name: 'baca.md' })).toBeVisible();
	await expect(page.getByRole('navigation', { name: 'Folder' }).getByRole('link')).toHaveText(['/', 'srv', 'app']);
	await page.goBack();
	await expect(page.getByRole('link', { name: 'catatan.txt' })).toBeVisible();
});

test('menghapus folder baru jalan setelah dikonfirmasi', async ({ page, backend }) => {
	backend.on(`POST ${files}/delete`, () => reply(undefined));
	await page.goto('/file?path=/srv');
	await page.getByRole('button', { name: 'Tindakan untuk app' }).click();
	await page.getByRole('button', { name: 'Hapus', exact: true }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText('Folder ini dan semua isinya dihapus');
	expect(backend.calls).toHaveLength(0);
	await dialog.getByRole('button', { name: 'Hapus' }).click();
	await expect(dialog).toHaveCount(0);
	expect(backend.calls).toEqual([{ route: `POST ${files}/delete`, body: { path: '/srv/app', recursive: true } }]);
});

test('ganti nama tidak menimpa file lain tanpa bertanya', async ({ page, backend }) => {
	backend.on(`POST ${files}/move`, (body) => (body.overwrite ? reply(file('/srv/lain.txt')) : failure(409, 'file_exists', 'Sudah ada')));
	await page.goto('/file?path=/srv');
	await page.getByRole('button', { name: 'Tindakan untuk catatan.txt' }).click();
	await page.getByRole('button', { name: 'Ganti nama' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('Nama baru').fill('../lain.txt');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog).toContainText('Nama tidak boleh memuat /');
	await dialog.getByLabel('Nama baru').fill('lain.txt');
	await dialog.getByRole('button', { name: 'Simpan' }).click();
	await expect(dialog).toContainText('Sudah ada yang memakai nama ini');
	await dialog.getByRole('button', { name: 'Timpa' }).click();
	await expect(dialog).toHaveCount(0);
	expect(backend.calls.map((c) => c.body)).toEqual([
		{ from: '/srv/catatan.txt', to: '/srv/lain.txt', overwrite: false },
		{ from: '/srv/catatan.txt', to: '/srv/lain.txt', overwrite: true }
	]);
});

test('mengunggah per potongan dan melanjutkan setelah koneksi putus', async ({ page, backend }) => {
	const upload = (received: number) => ({ id: 'u1', path: '/srv/besar.txt', size: 10, received, chunk_size: 4, expires_at: '2099-01-01T00:00:00Z' });
	let failed = false;
	const offsets: string[] = [];
	backend.on(`POST /v1/servers/${server().id}/uploads`, () => reply(upload(0), 201));
	backend.on('GET /v1/uploads/u1', () => reply(upload(8)));
	backend.on('PUT /v1/uploads/u1', (_, url) => {
		const offset = url.searchParams.get('offset')!;
		offsets.push(offset);
		// The second part arrives, but its answer gets lost.
		if (offset === '4' && !failed) {
			failed = true;
			return failure(502, 'file_failed', 'Koneksi putus');
		}
		return reply(upload(Math.min(10, +offset + 4)));
	});
	backend.on('POST /v1/uploads/u1/complete', () => reply(file('/srv/besar.txt')));
	await page.goto('/file?path=/srv');
	await expect(page.getByRole('link', { name: 'catatan.txt' })).toBeVisible();
	await page.locator('input[type=file]').setInputFiles({ name: 'besar.txt', mimeType: 'text/plain', buffer: Buffer.from('0123456789') });
	await expect(page.getByLabel('Unggahan', { exact: true })).toContainText('Selesai');
	expect(offsets).toEqual(['0', '4', '8']);
	expect(backend.calls.at(-1)?.route).toBe('POST /v1/uploads/u1/complete');
});

test.describe('editor', () => {
	test.beforeEach(({ backend }) => {
		backend.on(`GET ${files}/stat`, () => reply(file('/srv/app/.env')));
		backend.on(`GET ${files}/content`, () => ({ body: 'A=1\r\nB=2\r\n', headers: { etag: '"satu"' } }));
	});

	test('menyimpan dengan akhiran baris aslinya, hanya kalau file belum berubah', async ({ page, backend }) => {
		backend.on(`PUT ${files}/content`, ({ match }) =>
			match === '"satu"' ? reply(file('/srv/app/.env'), 200, { etag: '"dua"' }) : failure(409, 'file_changed', 'Berubah')
		);
		await page.goto('/file?path=/srv/app&buka=/srv/app/.env');
		const text = page.getByRole('textbox', { name: 'Isi .env' });
		await expect(text).toHaveValue('A=1\nB=2\n');
		await text.fill('A=1\nB=3\n');
		await page.getByRole('button', { name: 'Simpan' }).click();
		await expect(page.getByText('Belum disimpan')).toHaveCount(0);
		expect(backend.calls[0].body).toEqual({ raw: 'A=1\r\nB=3\r\n', match: '"satu"' });

		// The next save uses the version the first one made, which this backend refuses.
		await text.fill('A=9\n');
		await page.getByRole('button', { name: 'Simpan' }).click();
		await expect(page.getByRole('dialog')).toContainText('File ini berubah di server');
		expect(backend.calls[1].body.match).toBe('"dua"');
	});

	test('file yang hanya boleh diubah root dijelaskan, dan ketikannya tidak hilang', async ({ page, backend }) => {
		backend.on(`PUT ${files}/content`, () => failure(409, 'file_permission_denied', 'Tidak punya izin untuk file atau folder ini'));
		await page.goto('/file?path=/srv/app');
		await page.getByRole('button', { name: 'Tindakan untuk .env' }).click();
		await expect(page.getByRole('button', { name: 'Buka di' })).toHaveCount(0);
		await page.getByRole('button', { name: 'Edit', exact: true }).click();
		await page.getByRole('textbox', { name: 'Isi .env' }).fill('A=9');
		await page.getByRole('button', { name: 'Simpan' }).click();
		await expect(page.getByRole('alert')).toContainText('File milik root hanya bisa diubah lewat terminal, dengan izin sudo');
		await expect(page.getByRole('textbox', { name: 'Isi .env' })).toHaveValue('A=9');
	});

	test('file kosong bisa dibuka dan diisi', async ({ page, backend }) => {
		backend.on(`GET ${files}/content`, () => ({ body: '', headers: { etag: '"satu"', 'content-length': '0' } }));
		backend.on(`PUT ${files}/content`, () => reply(file('/srv/app/.env')));
		await page.goto('/file?path=/srv/app&buka=/srv/app/.env');
		await page.getByRole('textbox', { name: 'Isi .env' }).fill('A=1');
		await page.getByRole('button', { name: 'Simpan' }).click();
		await expect(page.getByRole('button', { name: 'Simpan' })).toBeDisabled();
		expect(backend.calls[0].body).toEqual({ raw: 'A=1', match: '"satu"' });
	});

	test('bertanya sebelum membuang perubahan', async ({ page }) => {
		await page.goto('/file?path=/srv/app&buka=/srv/app/.env');
		await page.getByRole('textbox', { name: 'Isi .env' }).fill('baru');
		await page.getByRole('link', { name: 'Ke folder' }).click();
		await expect(page.getByRole('dialog')).toContainText('Buang perubahan?');
		await page.getByRole('button', { name: 'Batal' }).click();
		await expect(page.getByRole('textbox', { name: 'Isi .env' })).toHaveValue('baru');
		await page.getByRole('link', { name: 'Ke folder' }).click();
		await page.getByRole('button', { name: 'Buang' }).click();
		await expect(page).toHaveURL(/\/file\?server=.*path=%2Fsrv%2Fapp$/);
	});

	test('tidak membuka file biner sebagai teks', async ({ page, backend }) => {
		backend.on(`GET ${files}/content`, () => ({ body: 'ELF\0\0' }));
		await page.goto('/file?path=/srv/app&buka=/srv/app/.env');
		await expect(page.getByText('Isinya bukan teks UTF-8')).toBeVisible();
		await expect(page.getByRole('textbox')).toHaveCount(0);
	});
});

test.describe('editor di komputer ini', () => {
	const path = '/srv/app/.env';
	const edit = (change = {}) => ({ id: 'e1', server: server().id, path, state: 'open', code: '', error: '', saved_at: null, ...change });
	let edits: ReturnType<typeof edit>[];
	let calls: string[];

	/** Stands in for the desktop app, which serves the page with this line and answers these requests. */
	test.beforeEach(async ({ page, backend }) => {
		edits = [];
		calls = [];
		backend.on(`GET ${files}/stat`, () => reply(file(path)));
		backend.on(`GET ${files}/content`, () => ({ body: 'A=1\n', headers: { etag: '"satu"' } }));
		await page.route((url) => url.pathname === '/file', async (route) => {
			const response = await route.fetch();
			const body = (await response.text()).replace('</head>', '<meta name="jentera-editor" content="/_desktop/edits"></head>');
			await route.fulfill({ response, body });
		});
		await page.route('**/_desktop/edits**', async (route) => {
			const request = route.request();
			const { pathname, search } = new URL(request.url());
			const call = [request.method(), pathname.slice('/_desktop/edits'.length) + search, request.postData()].filter(Boolean).join(' ');
			if (request.method() !== 'GET') calls.push(call);
			if (call.startsWith('POST {')) edits = [edit()];
			if (call === 'DELETE /e1' && edits[0].state !== 'saved') {
				return route.fulfill({ status: 409, json: { error: 'unsent', message: 'Perubahan terakhir belum tersimpan ke server' } });
			}
			if (call.startsWith('DELETE')) edits = [];
			if (call.includes('overwrite')) edits = [edit({ state: 'saved', saved_at: '2026-01-01T03:00:00Z' })];
			await route.fulfill({ json: { editor: 'VS Code', edits } });
		});
	});

	test('membuka file dari menu, lalu menyelesaikan konflik', async ({ page }) => {
		await page.goto('/file?path=/srv/app');
		await page.getByRole('button', { name: 'Tindakan untuk .env' }).click();
		await page.getByRole('button', { name: 'Buka di VS Code' }).click();
		const list = page.getByRole('region', { name: 'Dibuka di VS Code' });
		await expect(list).toContainText('Belum ada perubahan');
		await expect(list).toContainText('dev-jkt-01: /srv/app/.env');

		edits = [edit({ state: 'changed', code: 'file_changed', error: 'File ini sudah berubah sejak dibuka' })];
		await list.getByRole('button', { name: 'Pilih versi' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Timpa' }).click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(list).toContainText('Tersimpan ke server, 1 Jan 2026');
		await list.getByRole('button', { name: 'Selesai mengedit .env' }).click();
		await expect(list).toHaveCount(0);
		expect(calls).toEqual([`POST ${JSON.stringify({ server: server().id, path })}`, 'POST /e1 {"action":"overwrite"}', 'DELETE /e1']);
	});

	test('file milik root dijelaskan, dan perubahannya tidak dibuang tanpa bertanya', async ({ page }) => {
		edits = [edit({ state: 'failed', code: 'file_permission_denied', error: 'Tidak punya izin untuk file atau folder ini' })];
		await page.goto(`/file?path=/srv/app&buka=${path}`);
		const list = page.getByRole('region', { name: 'Dibuka di VS Code' });
		await expect(list).toContainText('hanya bisa diubah lewat terminal, dengan izin sudo');
		await list.getByRole('button', { name: 'Selesai mengedit .env' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Buang' }).click();
		await expect(list).toHaveCount(0);
		expect(calls).toEqual(['DELETE /e1', 'DELETE /e1?discard']);
	});

	test('perubahan di editor bawaan disimpan dulu sebelum pindah editor', async ({ page }) => {
		await page.goto(`/file?path=/srv/app&buka=${path}`);
		const open = page.getByRole('button', { name: 'Buka di VS Code' });
		await expect(open).toBeEnabled();
		await page.getByRole('textbox', { name: 'Isi .env' }).fill('A=2');
		await expect(open).toBeDisabled();
	});
});

test('memutar rekaman terminal dan bisa lompat ke akhir', async ({ page, backend }) => {
	backend.sessions = [session({ status: 'ended' })];
	backend.on(`GET /v1/sessions/${session().id}/recording`, () => ({
		body: '{"version":2,"width":80,"height":24}\n[0.1,"o","halo "]\n[900,"o","selesai"]\n'
	}));
	await page.goto(`/sesi/${session().id}`);
	await page.getByRole('link', { name: 'Lihat rekaman' }).click();
	await expect(page.getByRole('button', { name: 'Jeda' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Putar', exact: true })).toBeVisible();
	await expect(page.getByText('0:02 / 0:02')).toBeVisible();
	await page.getByRole('slider').fill('0');
	await expect(page.getByText('0:00 / 0:02')).toBeVisible();
	expect(backend.calls).toHaveLength(0);
});

test('rekaman yang sudah dihapus dijelaskan', async ({ page }) => {
	await page.goto(`/sesi/${session().id}/rekaman`);
	await expect(page.getByText('Tidak ada rekaman')).toBeVisible();
});
