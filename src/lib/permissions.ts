export type Permission =
	| 'server:read'
	| 'server:write'
	| 'session:read'
	| 'session:control'
	| 'sudo:approve'
	| 'mcp:manage'
	| 'settings:manage';

const known: Permission[] = [
	'server:read', 'server:write', 'session:read', 'session:control',
	'sudo:approve', 'mcp:manage', 'settings:manage'
];

/**
 * Whether to show a control. This only shapes the screen: the backend checks every request.
 * `admin` holds every right; names match exactly, so `server:write` does not imply `server:read`.
 */
export function allows(held: readonly string[], permission: Permission): boolean {
	return held.includes('admin') || held.includes(permission);
}

export function hasAnyAccess(held: readonly string[]): boolean {
	return known.some((permission) => allows(held, permission));
}
