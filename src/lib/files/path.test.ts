import { expect, test } from 'vitest';
import { base, crumbs, join, modeText, nameProblem, parent } from './path';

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
	expect(modeText(0o755)).toBe('rwxr-xr-x');
	expect(modeText(0o640)).toBe('rw-r-----');
});
