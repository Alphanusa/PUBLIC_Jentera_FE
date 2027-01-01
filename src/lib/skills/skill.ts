import { ApiError, type Skill, type SkillDetail, type SkillFile } from '#lib/api/client.ts';
import { readText } from '#lib/files/path.ts';
import { providers } from '#lib/labels.ts';
import { when } from '#lib/text.ts';

/** The guide itself, which is listed like the other files of a skill. */
export const guide = 'SKILL.md';
/** What the backend takes for a whole skill. */
const limit = 2 * 1024 * 1024;

/** One file while it is edited. `data` is base64, for a file that is no text. */
export type Entry = { path: string; text?: string; data?: string };
/** A skill from a folder on this computer. */
export type Imported = { name: string; about: string; needs: string; files: Entry[] };

/** Who proposed a skill, and when: the leader itself, or one of its workers. */
export function originOf({ agent, app, chat, created_at }: NonNullable<Skill['proposal']>): string {
	const task = agent?.task && agent.task.name !== agent.session.name && `tugas ${agent.task.name}`;
	return [agent && `Worker ${agent.session.name} (${providers[agent.provider]})`, task, app.name, chat.name && `chat ${chat.name}`, when(created_at)].filter(Boolean).join(', ');
}

export function entriesOf(content: SkillDetail['content']): Entry[] {
	return [{ path: guide, text: content.text }, ...content.files.map(({ path, text, data }: SkillFile) => (data === undefined ? { path, text: text ?? '' } : { path, data }))];
}

export function contentOf(entries: Entry[]): { text: string; files: Entry[] } {
	return { text: entries.find((entry) => entry.path === guide)?.text ?? '', files: entries.filter((entry) => entry.path !== guide) };
}

/**
 * Splits the fields at the top of a SKILL.md from its text. It reads only what skills use of
 * YAML: a value on one line, in quotes or not, and one that goes on in the lines below.
 */
export function frontMatter(source: string): { fields: Record<string, string>; text: string } {
	const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
	const found = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text);
	const fields: Record<string, string> = {};
	if (!found) return { fields, text: text.trim() };
	let key = '';
	for (const line of found[1].split('\n')) {
		const start = /^([\w-]+):[ \t]*(.*)$/.exec(line);
		if (start) fields[(key = start[1])] = /^[>|][+-]?\d?$/.test(start[2].trim()) ? '' : start[2].trim();
		else if (key && /^\s+\S/.test(line)) fields[key] = `${fields[key]} ${line.trim()}`.trim();
	}
	for (const [name, value] of Object.entries(fields)) {
		if (/^'.*'$/.test(value)) fields[name] = value.slice(1, -1).replaceAll("''", "'");
		else if (/^".*"$/.test(value)) fields[name] = value.slice(1, -1).replace(/\\(["\\])/g, '$1');
	}
	return { fields, text: text.slice(found[0].length).trim() };
}

/** Files that belong to a tool and not to the skill. */
const noise = /(^|\/)(\.git|node_modules|__pycache__|\.DS_Store|Thumbs\.db)(\/|$)/;

/** Makes a skill of a folder, or of a single SKILL.md, that the user picked. */
export async function importSkill(picked: File[]): Promise<Imported> {
	const all = picked.map((file) => ({ file, path: file.webkitRelativePath || file.name })).filter(({ path }) => !noise.test(path));
	const depth = (path: string) => path.split('/').length;
	const guides = all.filter(({ path }) => /(^|\/)skill\.md$/i.test(path)).sort((a, b) => depth(a.path) - depth(b.path));
	const main = guides[0] ?? (all.length === 1 && /\.md$/i.test(all[0].path) ? all[0] : undefined);
	if (!main) throw new ApiError(0, 'no_guide', 'Tidak ada SKILL.md di folder itu. Pilih folder yang langsung berisi SKILL.md.');
	if (guides[1] && depth(guides[1].path) === depth(main.path)) throw new ApiError(0, 'many_skills', `Folder itu berisi ${guides.length} skill. Pilih folder salah satunya.`);
	const root = main.path.slice(0, main.path.length - main.path.split('/').at(-1)!.length);
	const inside = all.filter(({ path }) => path.startsWith(root));
	if (inside.reduce((sum, { file }) => sum + file.size, 0) > limit) throw new ApiError(0, 'too_large', 'Folder itu lebih dari 2 MB. Batas satu skill 2 MB.');

	const entries = await Promise.all(inside.map(async ({ file, path }) => readEntry(file, path.slice(root.length))));
	const top = entries[inside.indexOf(main)];
	if (top.text === undefined) throw new ApiError(0, 'not_text', 'SKILL.md di folder itu bukan teks.');
	const { fields, text } = frontMatter(top.text);
	const name = (fields.name || root.split('/').at(-2) || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
	const files = entries.filter((entry) => entry !== top).sort((a, b) => a.path.localeCompare(b.path));
	return { name, about: fields.description ?? '', needs: fields.compatibility ?? '', files: [{ path: guide, text }, ...files] };
}

export async function readEntry(file: File, path: string): Promise<Entry> {
	const bytes = await file.arrayBuffer();
	const read = readText(bytes);
	if (read) return { path, text: read.text };
	let binary = '';
	for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
	return { path, data: btoa(binary) };
}

/** Why a file cannot have this path in a skill, or undefined when it can. The backend decides in the end. */
export function pathProblem(path: string, entries: Entry[]): string | undefined {
	if (!path) return 'Wajib diisi';
	if (path.split('/').some((part) => !part || part === '.' || part === '..') || /[\\:*?"<>|]/.test(path)) return 'Tulis path di dalam folder skill, seperti scripts/periksa.sh';
	if (entries.some((entry) => entry.path.toLowerCase() === path.toLowerCase())) return 'Sudah ada file dengan nama itu';
}

/** What happened to a file between two versions of a skill. */
export type Change = { path: string; kind: 'added' | 'changed' | 'removed'; before: string; after: string };

export function changesOf(before: Entry[], after: Entry[]): Change[] {
	const shown = (entry?: Entry) => entry?.text ?? (entry ? `(bukan teks)\n${entry.data}` : '');
	const changes: Change[] = [];
	for (const entry of after) {
		const old = before.find((one) => one.path === entry.path);
		if (!old || shown(old) !== shown(entry)) changes.push({ path: entry.path, kind: old ? 'changed' : 'added', before: shown(old), after: shown(entry) });
	}
	for (const old of before) if (!after.some((one) => one.path === old.path)) changes.push({ path: old.path, kind: 'removed', before: shown(old), after: '' });
	return changes;
}

export type Line = { kind: 'same' | 'added' | 'removed'; text: string };

/** The lines of two texts, in order, with what was removed before what came in its place. */
export function diffLines(before: string, after: string): Line[] {
	const a = before ? before.split('\n') : [];
	const b = after ? after.split('\n') : [];
	let start = 0;
	while (start < a.length && start < b.length && a[start] === b[start]) start++;
	let end = 0;
	while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
	const line = (kind: Line['kind']) => (text: string): Line => ({ kind, text });
	const old = a.slice(start, a.length - end);
	const fresh = b.slice(start, b.length - end);
	return [...a.slice(0, start).map(line('same')), ...middle(old, fresh), ...a.slice(a.length - end).map(line('same'))];

	function middle(old: string[], fresh: string[]): Line[] {
		// shortcut: a table of all pairs, so two long texts that differ everywhere show as one block.
		if (old.length * fresh.length > 4_000_000) return [...old.map(line('removed')), ...fresh.map(line('added'))];
		const width = fresh.length + 1;
		const common = new Uint32Array((old.length + 1) * width);
		for (let i = old.length - 1; i >= 0; i--)
			for (let j = fresh.length - 1; j >= 0; j--)
				common[i * width + j] = old[i] === fresh[j] ? common[(i + 1) * width + j + 1] + 1 : Math.max(common[(i + 1) * width + j], common[i * width + j + 1]);
		const lines: Line[] = [];
		let i = 0, j = 0;
		while (i < old.length || j < fresh.length) {
			if (i < old.length && j < fresh.length && old[i] === fresh[j]) lines.push({ kind: 'same', text: old[i++] }), j++;
			else if (i < old.length && (j === fresh.length || common[(i + 1) * width + j] >= common[i * width + j + 1])) lines.push({ kind: 'removed', text: old[i++] });
			else lines.push({ kind: 'added', text: fresh[j++] });
		}
		return lines;
	}
}
