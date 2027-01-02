import { expect, it } from 'vitest';
import { blank, check } from './form';

const valid = { ...blank, name: 'dev-jkt-01', host: '10.20.0.12' };

it('accepts an address with the defaults', () => expect(check(valid)).toEqual({}));

it.each([
	['host', { host: '' }],
	['host', { host: 'jentera@10.20.0.12' }],
	['host', { host: 'http://10.20.0.12' }],
	['port', { port: '0' }],
	['port', { port: '65536' }],
	['port', { port: '22a' }],
	['name', { name: '  ' }],
	['projectFolder', { projectFolder: 'projects' }],
	['heavyLimit', { heavyLimit: '21' }],
	['heavyLimit', { heavyLimit: 'dua' }],
	['username', { username: 'root' }],
	['username', { username: 'Ai Dev' }]
])('rejects a wrong %s: %o', (field, change) => {
	expect(Object.keys(check({ ...valid, ...change }))).toEqual([field]);
});
