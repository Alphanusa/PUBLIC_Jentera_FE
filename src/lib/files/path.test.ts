import { expect, test } from 'vitest';
import { base, crumbs, join, modeText, nameProblem, parent, readText, writeText } from './path';

test('walks up and down folders', () => {
	expect(join('/', 'srv')).toBe('/srv');
	expect(join('/srv', 'app')).toBe('/srv/app');
	expect(parent('/srv/app')).toBe('/srv');
	expect(parent('/srv')).toBe('/');
	expect(base('/srv/app')).toBe('app');
	expect(crumbs('/srv/app').map((c) => c.path)).toEqual(['/', '/srv', '/srv/app']);
	expect(crumbs('/')).toHaveLength(1);
});

test('refuses names that would leave the folder', () => {
	expect(nameProblem('..')).toBeDefined();
	expect(nameProblem('a/b')).toBeDefined();
	expect(nameProblem('')).toBeDefined();
	expect(nameProblem('.env')).toBeUndefined();
});

test('shows permissions the way ls does', () => {
	expect(modeText('0755')).toBe('rwxr-xr-x');
	expect(modeText('0640')).toBe('rw-r-----');
});

test('gives text back byte for byte, or refuses it', async () => {
	const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
	for (const original of ['a\nb\n', 'a\r\nb', '\uFEFFa', '', 'tanpa baris']) {
		const read = readText(bytes(original))!;
		expect(read.eol).not.toBe('mixed');
		const back = await writeText(read.text, read.eol as '\n').arrayBuffer();
		expect(new Uint8Array(back)).toEqual(new Uint8Array(bytes(original)));
	}
	expect(readText(bytes('a\r\nb\nc'))?.eol).toBe('mixed');
	expect(readText(bytes('a\0b'))).toBeUndefined();
	expect(readText(new Uint8Array([0xff, 0xfe, 0x41]).buffer)).toBeUndefined();
});
