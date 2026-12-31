import type { Activity, AuditEvent } from '../api/client';
import { auditActions } from '../labels';

/** What is counted, for the actions that happen a lot. The others are named and counted in times. */
const nouns: Partial<Record<AuditEvent['action'], string>> = {
	'mcp.call': 'panggilan',
	'file.read': 'file dibaca',
	'file.write': 'file disimpan',
	'file.delete': 'file dihapus',
	'command.run': 'command',
	'session.create': 'terminal',
	'agent.start': 'agent dimulai'
};

const number = (count: number) => count.toLocaleString('id-ID');

/** "Penpot 142 panggilan, 60 file disimpan di dev-jkt-01". Only the first few kinds. */
export function summaryText(summary: Activity['summary'], most = 3): string {
	const parts = summary.slice(0, most).map(({ action, server, mcp, total }) => {
		const noun = nouns[action];
		const count = noun ? `${number(total)} ${noun}` : `${auditActions[action] ?? action} ${number(total)} kali`;
		return `${mcp ? `${mcp.name} ` : ''}${count}${server ? ` di ${server.name}` : ''}`;
	});
	if (summary.length > most) parts.push(`${summary.length - most} jenis lain`);
	return parts.join(', ') || 'Belum ada tindakan';
}
