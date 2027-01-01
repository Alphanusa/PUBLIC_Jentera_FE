import { accessRequest, connection, expect, gitApp, test } from './backend';

const reply = (data: unknown, status = 200) => ({ status, body: { message: 'ok', data } });
const one = `/v1/git/apps/${gitApp().id}`;
const manifest = { name: 'Jentera contoh 1a2b3c', redirect_url: 'http://localhost:4173/koneksi/github', public: false };

test('menghubungkan GitHub dari tombol sampai repo terpilih', async ({ page, backend }) => {
	const fresh = gitApp({ status: 'not_installed', repos: [] });
	backend.on('POST /v1/git/github', () => reply({ url: 'https://github.com/organizations/contoh/settings/apps/new?state=s1', manifest }));
	backend.on('POST /v1/git/github/finish', () => reply(fresh, 201));
	backend.on(`POST ${one}/check`, () => reply((backend.gitApps = [gitApp()])[0]));
	// Stands in for the two pages of GitHub, where the user presses one button each.
	const visits: (string | null)[] = [];
	await page.route('https://github.com/**', async (route) => {
		const request = route.request();
		const first = request.url().includes('/settings/apps/new');
		visits.push(`${request.method()} ${request.url()}`, first ? new URLSearchParams(request.postData() ?? '').get('manifest') : null);
		if (!first) backend.gitApps = [fresh];
		const next = first ? 'code=c1&state=s1' : 'installation_id=7&setup_action=install';
		await route.fulfill({ contentType: 'text/html', body: `<a href="http://localhost:4173/koneksi/github?${next}">Lanjut di GitHub</a>` });
	});

	await page.goto('/koneksi');
	await expect(page.getByText('Belum terhubung. Git memakai login')).toBeVisible();
	await page.getByRole('button', { name: 'Hubungkan GitHub' }).click();
	const dialog = page.getByRole('dialog');
	const go = dialog.getByRole('button', { name: 'Lanjut ke GitHub' });
	await expect(go).toBeDisabled();
	await dialog.getByRole('radio', { name: 'Organisasi' }).check();
	await expect(go).toBeDisabled();
	await dialog.getByLabel('Nama organisasi').fill(' contoh ');
	await go.click();
	await page.getByRole('link', { name: 'Lanjut di GitHub' }).click();
	await expect(page).toHaveURL(fresh.install_url);
	await page.getByRole('link', { name: 'Lanjut di GitHub' }).click();
	await expect(page).toHaveURL('/koneksi');
	const row = page.getByRole('article', { name: 'GitHub contoh' });
	await expect(row).toContainText('Terhubung');
	await expect(row).toContainText('2 repo');

	expect(backend.calls).toEqual([
		{ route: 'POST /v1/git/github', body: { organization: 'contoh' } },
		{ route: 'POST /v1/git/github/finish', body: { state: 's1', code: 'c1' } },
		{ route: `POST ${one}/check`, body: expect.anything() }
	]);
	expect(visits).toEqual(['POST https://github.com/organizations/contoh/settings/apps/new?state=s1', JSON.stringify(manifest), `GET ${fresh.install_url}`, null]);
});

test('kembali dari GitHub: kode lama, GitHub putus, dan menunggu owner', async ({ page, backend }) => {
	backend.on('POST /v1/git/github/finish', () => ({ status: 502, body: { error: 'github_unreachable', message: 'GitHub sedang tidak bisa dihubungi' } }));
	await page.goto('/koneksi/github?code=c1&state=s1');
	await expect(page.getByText('GitHub sedang tidak bisa dihubungi')).toBeVisible();
	backend.on('POST /v1/git/github/finish', () => ({ status: 404, body: { error: 'git_expired', message: 'Proses ini sudah lewat waktunya' } }));
	await page.getByRole('button', { name: 'Coba lagi' }).click();
	await expect(page.getByText('Proses ini sudah lewat waktunya')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Coba lagi' })).toHaveCount(0);

	await page.goto('/koneksi/github?setup_action=request');
	await expect(page.getByText('Menunggu persetujuan di GitHub')).toBeVisible();
});

test('di aplikasi desktop, GitHub dibuka di browser dan statusnya menyusul sendiri', async ({ page, backend }) => {
	await page.clock.install();
	await page.route((url) => url.pathname === '/koneksi', async (route) => {
		const response = await route.fetch();
		const body = (await response.text()).replace('</head>', '<meta name="jentera-github" content="/_desktop/github"></head>');
		await route.fulfill({ response, body });
	});
	const asked: (string | null)[] = [];
	await page.route('**/_desktop/github', async (route) => {
		asked.push(route.request().postData());
		await route.fulfill({ json: {} });
	});
	await page.goto('/koneksi');
	await page.getByRole('button', { name: 'Hubungkan GitHub' }).click();
	await page.getByRole('radio', { name: 'Akun pribadiku' }).check();
	await page.getByRole('button', { name: 'Lanjut ke GitHub' }).click();
	await expect(page.getByText('Lanjutkan di browser')).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	expect(asked).toEqual(['{"organization":""}']);

	backend.gitApps = [gitApp({ status: 'not_installed', repos: [] })];
	backend.on(`POST ${one}/check`, () => reply(gitApp()));
	backend.push('git.updated', { id: gitApp().id });
	const row = page.getByRole('article', { name: 'GitHub contoh' });
	await expect(row).toContainText('Repo belum dipilih');
	await page.clock.runFor(5000);
	await expect(row).toContainText('Terhubung');
	await expect(page.getByText('Lanjutkan di browser')).toHaveCount(0);
});

test('memutus GitHub, lalu menghapus app-nya di sana', async ({ page, backend }) => {
	backend.gitApps = [gitApp()];
	backend.on(`DELETE ${one}`, () => reply(null));
	await page.goto('/koneksi');
	await page.getByRole('article', { name: 'GitHub contoh' }).getByRole('button', { name: 'Putuskan' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Putuskan' }).click();
	await expect(page.getByText('GitHub contoh sudah diputus')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Buka di GitHub' })).toHaveAttribute('href', gitApp().settings_url);
});

test('repo dipilih per aplikasi AI, dan repo lain ditanyakan', async ({ page, backend }) => {
	backend.connections = [connection({ access: { ...connection().access, repos: ['contoh/lama'] } })];
	backend.gitApps = [gitApp(), gitApp({ id: 'g2', account: 'raka', repos: [{ name: 'raka/rahasia', private: true }], owner: { id: 'lain', name: 'Raka Contoh' } })];
	backend.accessRequests = [accessRequest({ kind: 'repo', server: null, repo: 'contoh/web', reason: 'git di sesi Backend booking, server dev-jkt-01' })];
	backend.on(`PATCH /v1/connections/${connection().id}`, () => reply(connection({ access: { ...connection().access, repos: ['contoh/api', 'contoh/lama'] } })));
	backend.on(`POST /v1/access-requests/${accessRequest().id}/approve`, () => reply(accessRequest({ status: 'approved' })));
	await page.goto('/koneksi');
	const asked = page.getByRole('article', { name: 'Minta membuka repo contoh/web' });
	await expect(asked).toContainText('git di sesi Backend booking, server dev-jkt-01');
	await expect(asked).not.toContainText('menurut AI');
	await asked.getByRole('button', { name: 'Izinkan' }).click();
	await expect(asked).toHaveCount(0);

	const row = page.getByRole('article', { name: 'ChatGPT' });
	await row.getByRole('button', { name: 'Ubah izin' }).click();
	await expect(page.getByRole('switch', { name: 'contoh/lama' })).toBeChecked();
	await expect(page.getByRole('switch', { name: 'raka/rahasia' })).toHaveCount(0);
	await page.getByRole('switch', { name: 'contoh/api' }).check();
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(row).toContainText('contoh/api, contoh/lama');
	expect(backend.calls.at(-1)?.body.access).toMatchObject({ all_repos: false, repos: ['contoh/lama', 'contoh/api'] });
});
