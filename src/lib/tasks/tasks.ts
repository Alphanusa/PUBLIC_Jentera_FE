import type { Task, TaskList } from '../api/client';
import { waitingFor } from '../labels';

export const reviewable = (task: Task) => task.status === 'review' || task.status === 'failed';
export const retryable = (task: Task) => task.status === 'failed' || task.status === 'cancelled' || task.status === 'review';
export const cancellable = (task: Task) => task.status !== 'done' && task.status !== 'cancelled' && task.status !== 'failed';
/** Statuses where nothing moves until a person does something. */
export const needsUser = (task: Task) => ['waiting_input', 'waiting_login', 'review', 'failed'].includes(task.status);

/** One line under the title: why it waits, what went wrong, or what came out of it. */
export function taskDetail(task: Task, list: TaskList): string {
	if (task.status === 'queued' && task.waiting_for) {
		if (task.waiting_for !== 'tasks') return waitingFor[task.waiting_for];
		const names = list.tasks.filter((t) => task.depends_on.includes(t.id) && t.status !== 'done').map((t) => t.title);
		return names.length ? `Menunggu ${names.join(', ')} selesai` : waitingFor.tasks;
	}
	if (task.status === 'checking' && task.waiting_for) return waitingFor[task.waiting_for];
	if (task.status === 'waiting_login') return `Dijeda karena akun AI-nya logout di ${task.server.name}`;
	if ((task.status === 'failed' || task.status === 'waiting_input') && task.error) return task.error;
	return report(task) || task.criteria || task.instructions;
}

/** The report of the agent without the list at its end, which is shown as results. */
export function report(task: Task): string {
	return task.results?.length ? task.summary.replace(/(^|\n)[^\w\n]*results:[^\w\n]*(\n[ \t]*[-*] .*)+\s*$/i, '').trimEnd() : task.summary;
}

/** The new order after moving one task a place up or down, or undefined at either end. */
export function moved(list: TaskList, id: string, by: -1 | 1): string[] | undefined {
	const order = [...list.tasks].sort((a, b) => a.position - b.position).map((t) => t.id);
	const from = order.indexOf(id);
	const to = from + by;
	if (from < 0 || to < 0 || to >= order.length) return;
	[order[from], order[to]] = [order[to], order[from]];
	return order;
}

/** "24 menit", or "1 jam 5 menit" from an hour on. */
export function duration(ms: number): string {
	const minutes = Math.max(0, Math.round(ms / 60_000));
	if (minutes < 1) return 'kurang dari 1 menit';
	if (minutes < 60) return `${minutes} menit`;
	return minutes % 60 ? `${Math.floor(minutes / 60)} jam ${minutes % 60} menit` : `${minutes / 60} jam`;
}
