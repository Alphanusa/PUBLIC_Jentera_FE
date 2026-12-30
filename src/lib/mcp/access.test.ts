import { expect, test } from 'vitest';
import { accessProblem, fromAccess, noAccess, toAccess } from './access';

test('opens nothing by itself', () => {
	expect(toAccess(noAccess()).server_ids).toEqual([]);
	expect(accessProblem(noAccess())).toBe('Pilih minimal satu server');
});

test('never allows agents without a terminal', () => {
	const form = { ...noAccess(), serverIds: { a: true }, capabilities: { terminal: false, files: true, agent: true } };
	expect(toAccess(form).capabilities).toEqual(['files']);
	expect(accessProblem(form)).toBeUndefined();
});

test('reads folders per line and refuses relative ones', () => {
	const form = { ...noAccess(), serverIds: { a: true, b: false }, folders: ' /srv \n\n/home/x' };
	expect(toAccess(form)).toMatchObject({ server_ids: ['a'], folders: ['/srv', '/home/x'] });
	expect(accessProblem({ ...form, folders: 'srv' })).toMatch('path lengkap');
});

test('keeps an existing access as it is', () => {
	const access = {
		all_servers: false, servers: [{ id: 's', name: 'S' }], folders: ['/srv'], capabilities: ['terminal' as const],
		all_accounts: false, accounts: [{ id: 'a', name: 'A' }]
	};
	expect(toAccess(fromAccess(access))).toEqual({
		all_servers: false, server_ids: ['s'], folders: ['/srv'], capabilities: ['terminal'], all_accounts: false, account_ids: ['a']
	});
});
