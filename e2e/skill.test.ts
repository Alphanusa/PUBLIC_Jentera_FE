import { readFileSync } from 'node:fs';
import type { Skill, SkillDetail } from '../src/lib/api/client';
import { expect, skill, test } from './backend';

const reply = (data: unknown, status = 200) => ({ status, body: { message: 'ok', data } });
const one = `/v1/skills/${skill().id}`;
const proposal: NonNullable<Skill['proposal']> = {
	about: 'Kode sesederhana mungkin', needs: '', worker: 'chosen', scripts: true, reason: 'Kamu memintanya dua kali',
	chat: { id: 'c', name: 'Booking API' }, app: { id: 'a', name: 'ChatGPT' }, agent: null, created_at: new Date().toISOString()
};
const script = { path: 'scripts/periksa.sh', text: '#!/bin/sh\nnpm test\n', size: 20, script: true };

test('menambah skill dari folder, lengkap dengan scriptnya', async ({ page, backend }) => {
	backend.on('POST /v1/skills', (body) => reply((backend.skills = [skill({ ...(body as Partial<SkillDetail>), scripts: true })])[0], 201));
	await page.goto('/skill');
	await expect(page.getByText('Belum ada. Tambahkan dari folder')).toBeVisible();
	await page.getByRole('link', { name: 'Tambah skill' }).click();
	const save = page.getByRole('button', { name: 'Simpan' });
	await expect(save).toBeDisabled();
	await page.getByLabel('Pilih folder').setInputFiles('e2e/skill-contoh');
	await expect(page.getByLabel('Nama')).toHaveValue('skill-contoh');
	await expect(page.getByLabel('Kegunaan')).toHaveValue('Memeriksa kode sebelum selesai. Dipakai di semua project.');
	await expect(page.getByLabel('Yang harus ada di server')).toHaveValue('Node.js 22');
	await expect(page.getByLabel('Isi SKILL.md')).toHaveValue('# Periksa\n\nJalankan `scripts/periksa.sh`.');
	await page.getByRole('radio', { name: 'Selalu dipakai' }).check();
	await save.click();
	await expect(page).toHaveURL(`/skill/${skill().id}`);
	await expect(save).toBeDisabled();
	expect(backend.calls).toEqual([
		{
			route: 'POST /v1/skills',
			body: {
				name: 'skill-contoh', about: 'Memeriksa kode sebelum selesai. Dipakai di semua project.', needs: 'Node.js 22', worker: 'always', leader: false,
				content: { text: '# Periksa\n\nJalankan `scripts/periksa.sh`.', files: [{ path: 'scripts/periksa.sh', text: readFileSync('e2e/skill-contoh/scripts/periksa.sh', 'utf8') }] }
			}
		}
	]);
});

test('mengubah, menonaktifkan, dan menghapus skill', async ({ page, backend }) => {
	backend.skills = [skill({ content: { text: 'Lama', files: [script] }, scripts: true })];
	backend.on(`PUT ${one}`, (body) => reply((backend.skills = [{ ...backend.skills[0], ...(body as Partial<SkillDetail>) }])[0]));
	backend.on(`PUT ${one}/enabled`, (body) => reply((backend.skills = [{ ...backend.skills[0], enabled: !!body.enabled }])[0]));
	backend.on(`DELETE ${one}`, () => ((backend.skills = []), reply(null)));
	await page.goto('/skill');
	const row = page.getByRole('article', { name: 'ponytail' });
	await expect(row).toContainText('Berisi script');
	await row.getByRole('switch').uncheck();
	await expect(row).toContainText('Nonaktif');
	await row.getByRole('link', { name: 'ponytail' }).click();

	await page.getByLabel('Isi SKILL.md').fill('Baru');
	await page.getByRole('button', { name: 'scripts/periksa.sh' }).click();
	await page.getByRole('button', { name: 'Hapus scripts/periksa.sh dari skill' }).click();
	await page.getByRole('button', { name: 'Tambah file' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('Path di dalam folder skill').fill('../luar.sh');
	await expect(dialog.getByRole('button', { name: 'Buat file kosong' })).toBeDisabled();
	await dialog.getByLabel('Path di dalam folder skill').fill('contoh.md');
	await dialog.getByRole('button', { name: 'Buat file kosong' }).click();
	await page.getByLabel('Isi contoh.md').fill('Contoh');

	// Leaving asks first.
	await page.getByRole('link', { name: 'Koneksi' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Batal' }).click();
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(page.getByRole('button', { name: 'Simpan' })).toBeDisabled();
	await page.getByRole('button', { name: 'Hapus', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Hapus' }).click();
	await expect(page).toHaveURL('/skill');
	expect(backend.calls).toEqual([
		{ route: `PUT ${one}/enabled`, body: { enabled: false } },
		{ route: `PUT ${one}`, body: { name: 'ponytail', about: 'Kode sesederhana mungkin', needs: '', worker: 'chosen', leader: false, content: { text: 'Baru', files: [{ path: 'contoh.md', text: 'Contoh' }] } } },
		{ route: `DELETE ${one}`, body: expect.anything() }
	]);
});

test('usulan AI terlihat di Permintaan izin, dan yang disetujui adalah yang dibaca', async ({ page, backend }) => {
	const proposed = { text: 'Tulis kode sesedikit mungkin.\nLalu jalankan scripts/periksa.sh.', files: [{ ...script, text: '#!/bin/sh\nnpm test\u202e\n' }] };
	backend.skills = [skill({ proposal, proposed })];
	backend.on(`PUT ${one}`, (body) => reply((backend.skills = [{ ...backend.skills[0], ...(body as Partial<SkillDetail>), proposal: null, proposed: null }])[0]));
	await page.goto('/izin');
	await expect(page.getByRole('link', { name: '1 izin menunggu' })).toBeVisible();
	const ask = page.getByRole('article', { name: 'Usulan skill ponytail' });
	await expect(ask).toContainText('Kamu memintanya dua kali');
	await ask.getByRole('link', { name: 'Periksa' }).click();

	await expect(page.getByText('Skill ini berisi script')).toBeVisible();
	await expect(page.getByLabel('Perubahan SKILL.md')).toHaveText('  Tulis kode sesedikit mungkin.\n+ Lalu jalankan scripts/periksa.sh.\n');
	await page.getByRole('region', { name: 'Usulan dari AI' }).getByRole('button', { name: 'scripts/periksa.sh' }).click();
	await expect(page.getByLabel('Perubahan scripts/periksa.sh')).toContainText('npm testU+202E');

	// The AI changes its mind while the user reads: what is on the screen stays, until the user wants the new one.
	backend.skills = [skill({ proposal: { ...proposal, reason: 'Diperbaiki' }, proposed: { ...proposed, files: [script] } })];
	backend.push('skill.updated', { id: skill().id });
	await expect(page.getByText('AI baru saja mengubah usulannya')).toBeVisible();
	await expect(page.getByLabel('Perubahan scripts/periksa.sh')).toContainText('npm testU+202E');
	await page.getByRole('button', { name: 'Muat yang baru' }).click();
	await expect(page.getByLabel('Perubahan scripts/periksa.sh')).not.toContainText('U+202E');
	await page.getByRole('button', { name: 'Setujui' }).click();
	await expect(page.getByLabel('Isi scripts/periksa.sh')).toHaveValue(script.text);
	expect(backend.calls).toEqual([
		{ route: `PUT ${one}`, body: { name: 'ponytail', about: 'Kode sesederhana mungkin', needs: '', worker: 'chosen', leader: false, content: { text: proposed.text, files: [{ path: script.path, text: script.text }] } } }
	]);
});

test('menolak usulan skill baru', async ({ page, backend }) => {
	const agent = { provider: 'codex' as const, session: { id: 's', name: 'Rilis toko' }, task: { id: 't', name: 'Rilis toko' } };
	backend.skills = [skill({ active: false, content: { text: '', files: [] }, proposal: { ...proposal, scripts: false, agent }, proposed: { text: 'Isi', files: [] } })];
	backend.on(`DELETE ${one}/proposal`, () => ((backend.skills = []), reply(null)));
	await page.goto('/skill');
	await expect(page.getByText('Belum ada. Tambahkan dari folder')).toBeVisible();
	await expect(page.getByRole('article', { name: 'Usulan skill ponytail' })).toContainText('Worker mengusulkan skill baru: ponytail Worker Rilis toko (Codex), ChatGPT, chat Booking API');
	await page.getByRole('link', { name: 'Periksa' }).click();
	await expect(page.getByRole('heading', { name: 'Worker mengusulkan skill baru' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Lihat sesi worker' })).toHaveAttribute('href', '/sesi/s');
	await page.getByRole('button', { name: 'Tolak' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Tolak' }).click();
	await expect(page).toHaveURL('/skill');
	await expect(page.getByRole('article')).toHaveCount(0);
});

test('di aplikasi desktop, file skill dibuka di editor lain', async ({ page, backend }) => {
	backend.skills = [skill()];
	await page.route((url) => url.pathname.startsWith('/skill/'), async (route) => {
		const response = await route.fetch();
		await route.fulfill({ response, body: (await response.text()).replace('</head>', '<meta name="jentera-editor" content="/_desktop/edits"></head>') });
	});
	const asked: unknown[] = [];
	await page.route('**/_desktop/edits', async (route) => {
		if (route.request().method() === 'POST') asked.push(route.request().postDataJSON());
		const edits = asked.length ? [{ id: 'e', server: `skill:${skill().id}`, path: 'SKILL.md', state: 'open', code: '', error: '', saved_at: null }] : [];
		await route.fulfill({ json: { editor: 'VS Code', edits } });
	});
	await page.goto(`/skill/${skill().id}`);
	await page.getByRole('button', { name: 'Buka di VS Code' }).click();
	await expect(page.getByRole('region', { name: 'Dibuka di VS Code' })).toContainText('Skill: SKILL.md');
	expect(asked).toEqual([{ server: `skill:${skill().id}`, path: 'SKILL.md' }]);

	// What the editor saved shows up by itself.
	backend.skills = [skill({ content: { text: 'Dari editor', files: [] } })];
	backend.push('skill.updated', { id: skill().id });
	await expect(page.getByLabel('Isi SKILL.md')).toHaveValue('Dari editor');
});
