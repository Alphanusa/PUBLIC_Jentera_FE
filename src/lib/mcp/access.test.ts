import { expect, test } from 'vitest';
import { accessProblem, fromAccess, noAccess, toAccess } from './access';

test('opens nothing by itself', () => {
	expect(toAccess(noAccess())).toMatchObject({ server_ids: [], all_mcps: false, mcp_ids: [], all_repos: false, repos: [] });
	expect(accessProblem(noAccess())).toBe('Pilih minimal satu server');
});

test('never allows agents without a terminal', () => {
	const form = { ...noAccess(), serverIds: { a: true }, capabilities: { terminal: false, files: true, agent: true } };
	expect(toAccess(form).capabilities).toEqual(['files']);
	expect(accessProblem(form)).toBeUndefined();
});

test('reads folders per line and refuses relative ones', () => {
	const form = { ...noAccess(), serverIds: { a: true, b: false }, folderPaths: ' /srv \n\n/home/x' };
	expect(toAccess(form)).toMatchObject({ server_ids: ['a'], folders: ['project_folder', '/srv', '/home/x'] });
	expect(accessProblem(form)).toBeUndefined();
	expect(accessProblem({ ...form, folderPaths: 'srv' })).toMatch('path lengkap');
});

test('never turns "no folder" into every folder', () => {
	const form = { ...noAccess(), serverIds: { a: true }, projectFolder: false };
	expect(accessProblem(form)).toMatch('minimal satu folder');
	expect(accessProblem({ ...form, folders: 'all' })).toBeUndefined();
	expect(toAccess({ ...form, folders: 'all', projectFolder: true, folderPaths: '/srv' }).folders).toEqual([]);
});

test.each([[['/srv']], [['project_folder']], [['project_folder', '/srv']], [[]]])('keeps an existing access as it is: %j', (folders: string[]) => {
	const access = {
		all_servers: false, servers: [{ id: 's', name: 'S' }], folders, capabilities: ['terminal' as const],
		all_accounts: false, accounts: [{ id: 'a', name: 'A' }], all_mcps: false, mcps: [{ id: 'm', name: 'M' }], all_repos: false, repos: ['contoh/api']
	};
	expect(toAccess(fromAccess(access))).toEqual({
		all_servers: false, server_ids: ['s'], folders, capabilities: ['terminal'], all_accounts: false, account_ids: ['a'], all_mcps: false, mcp_ids: ['m'],
		all_repos: false, repos: ['contoh/api']
	});
});
