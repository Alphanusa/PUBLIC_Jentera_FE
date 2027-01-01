import { describe, expect, it } from 'vitest';
import { changesOf, diffLines, frontMatter, importSkill, pathProblem } from './skill';

const file = (path: string, content: string | Uint8Array<ArrayBuffer>) => {
	const made = new File([content], path.split('/').at(-1)!);
	Object.defineProperty(made, 'webkitRelativePath', { value: path });
	return made;
};

describe('frontMatter', () => {
	it('reads what skills write at the top', () => {
		const { fields, text } = frontMatter('---\r\nname: ponytail\r\ndescription: >-\r\n  Kode sederhana.\r\n  Untuk semua tugas.\r\ncompatibility: "Python \\"3\\""\r\nlicense: \'it\'\'s MIT\'\r\nmetadata:\r\n  author: a\r\n---\r\n\r\n# Isi\r\n\r\n---\r\nlagi');
		expect(fields).toMatchObject({ name: 'ponytail', description: 'Kode sederhana. Untuk semua tugas.', compatibility: 'Python "3"', license: "it's MIT" });
		expect(text).toBe('# Isi\n\n---\nlagi');
	});
	it('leaves a text without it alone', () => {
		expect(frontMatter('# Isi\n---\na: b\n---')).toEqual({ fields: {}, text: '# Isi\n---\na: b\n---' });
	});
});

describe('importSkill', () => {
	it('takes the folder of the SKILL.md with its scripts, and no tool folders', async () => {
		const skill = await importSkill([
			file('repo/README.md', 'x'), file('repo/Pony Tail/SKILL.md', '---\ndescription: Singkat\n---\nIsi'), file('repo/Pony Tail/scripts/a.sh', '#!/bin/sh\r\n'),
			file('repo/Pony Tail/logo.png', new Uint8Array([0x89, 0])), file('repo/Pony Tail/.git/config', 'x')
		]);
		expect(skill).toEqual({ name: 'pony-tail', about: 'Singkat', needs: '', files: [{ path: 'SKILL.md', text: 'Isi' }, { path: 'logo.png', data: 'iQA=' }, { path: 'scripts/a.sh', text: '#!/bin/sh\n' }] });
	});
	it('says what is wrong with other folders', async () => {
		await expect(importSkill([file('a/README.md', 'x'), file('a/b.md', 'x')])).rejects.toThrow('Tidak ada SKILL.md');
		await expect(importSkill([file('a/b/SKILL.md', 'x'), file('a/c/SKILL.md', 'x')])).rejects.toThrow('berisi 2 skill');
		await expect(importSkill([file('a/SKILL.md', 'x'), file('a/b.bin', new Uint8Array(2 ** 21))])).rejects.toThrow('2 MB');
	});
});

describe('changes', () => {
	it('names every file that differs', () => {
		const before = [{ path: 'SKILL.md', text: 'a' }, { path: 'b.sh', text: 'b' }, { path: 'c', data: 'AA==' }];
		const after = [{ path: 'SKILL.md', text: 'a' }, { path: 'b.sh', text: 'B' }, { path: 'd', text: '' }];
		expect(changesOf(before, after).map(({ path, kind }) => `${path} ${kind}`)).toEqual(['b.sh changed', 'd added', 'c removed']);
	});
	it('shows lines that came, went, and stayed', () => {
		const show = (a: string, b: string) => diffLines(a, b).map(({ kind, text }) => ({ same: ' ', added: '+', removed: '-' })[kind] + text).join('|');
		expect(show('a\nb\nc\nd', 'a\nB\nc\ne\nd')).toBe(' a|-b|+B| c|+e| d');
		expect(show('', 'a\n')).toBe('+a|+');
		expect(show('a', 'a')).toBe(' a');
		expect(show('a\na', 'a')).toBe(' a|-a');
	});
});

it('refuses paths that lead out of the skill', () => {
	for (const path of ['', '/a', 'a//b', '../a', 'a\\b', 'skill.md']) expect(pathProblem(path, [{ path: 'SKILL.md' }]), path).toBeTruthy();
	expect(pathProblem('scripts/a b.sh', [])).toBeUndefined();
});
