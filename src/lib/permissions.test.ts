import { expect, it } from 'vitest';
import { allows, hasAnyAccess } from './permissions';

it('matches names exactly', () => {
	expect(allows(['server:write'], 'server:read')).toBe(false);
	expect(allows(['server:*', '*', 'Admin'], 'server:read')).toBe(false);
	expect(allows(['server:read'], 'server:read')).toBe(true);
});

it('treats admin as every right', () => {
	expect(allows(['admin'], 'sudo:approve')).toBe(true);
	expect(hasAnyAccess(['admin'])).toBe(true);
});

it('does not count unknown permissions as access', () => {
	expect(hasAnyAccess([])).toBe(false);
	expect(hasAnyAccess(['billing:read'])).toBe(false);
});
