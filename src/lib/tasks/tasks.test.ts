import { expect, test } from 'vitest';
import type { Task, TaskList } from '../api/client';
import { duration, moved, report, taskDetail } from './tasks';

const task = (id: string, position: number, change: Partial<Task> = {}) =>
	({ id, title: `Tugas ${id}`, position, status: 'queued', depends_on: [], waiting_for: null, summary: '', criteria: '', instructions: 'Isi', server: { id: 's', name: 'dev' }, error: null, ...change }) as Task;
const list = (...tasks: Task[]) => ({ tasks }) as TaskList;

test('moves a task by one place and stops at the ends', () => {
	const all = list(task('b', 1), task('a', 0), task('c', 2));
	expect(moved(all, 'c', -1)).toEqual(['a', 'c', 'b']);
	expect(moved(all, 'a', 1)).toEqual(['b', 'a', 'c']);
	expect(moved(all, 'a', -1)).toBeUndefined();
	expect(moved(all, 'c', 1)).toBeUndefined();
});

test('names the tasks that hold a task back', () => {
	const waiting = task('b', 1, { waiting_for: 'tasks', depends_on: ['a', 'd'] });
	expect(taskDetail(waiting, list(task('a', 0), waiting, task('d', 2, { status: 'done' })))).toBe('Menunggu Tugas a selesai');
	expect(taskDetail(task('a', 0, { status: 'failed', error: 'Test gagal' }), list())).toBe('Test gagal');
	expect(taskDetail(task('a', 0), list())).toBe('Isi');
	expect(taskDetail(task('a', 0, { status: 'checking', waiting_for: 'heavy', summary: 'Selesai' }), list())).toContain('Menunggu giliran');
});

test('leaves the list of results out of the report', () => {
	const results: Task['results'] = [{ kind: 'pr', text: 'https://contoh.test/pr/1' }];
	const summary = 'Login selesai:\n- form\n\n**Results:**\n- pr: https://contoh.test/pr/1\n- test: npm test passed\n';
	expect(report(task('a', 0, { summary, results }))).toBe('Login selesai:\n- form');
	expect(report(task('a', 0, { summary: `${summary}Masih ada satu bug.`, results }))).toContain('Results');
	expect(report(task('a', 0, { summary: 'Results:\n- belum ada' }))).toBe('Results:\n- belum ada');
});

test('writes durations in words', () => {
	expect(duration(20_000)).toBe('kurang dari 1 menit');
	expect(duration(24 * 60_000)).toBe('24 menit');
	expect(duration(65 * 60_000)).toBe('1 jam 5 menit');
	expect(duration(120 * 60_000)).toBe('2 jam');
});
