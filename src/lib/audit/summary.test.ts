import { expect, test } from 'vitest';
import type { Activity } from '../api/client';
import { summaryText } from './summary';

const count = (action: Activity['summary'][number]['action'], total: number, change = {}) => ({ action, total, failed: 0, server: null, mcp: null, ...change });

test('says how much was done, and where', () => {
	const server = { id: 's', name: 'dev-jkt-01' };
	const summary = [count('mcp.call', 1420, { mcp: { id: 'm', name: 'Penpot' } }), count('file.write', 60, { server }), count('sudo.request', 1), count('file.move', 2), count('file.copy', 1)];
	expect(summaryText(summary)).toBe('Penpot 1.420 panggilan, 60 file disimpan di dev-jkt-01, Meminta izin sudo 1 kali, 2 jenis lain');
	expect(summaryText([])).toBe('Belum ada tindakan');
});
