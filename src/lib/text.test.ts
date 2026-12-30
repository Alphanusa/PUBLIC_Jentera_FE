import { describe, expect, it } from 'vitest';
import { age, countdown, revealHidden } from './text';

const shown = (value: string) => revealHidden(value).map((s) => (s.hidden ? `[${s.text}]` : s.text)).join('');

describe('revealHidden', () => {
	it('leaves an ordinary command in one piece', () => {
		expect(revealHidden('systemctl reload caddy')).toEqual([
			{ text: 'systemctl reload caddy', hidden: false }
		]);
	});
	it.each([
		['right-to-left override', 'cat \u202Etxt.sh', 'cat [U+202E]txt.sh'],
		['zero-width space', 'rm\u200B -r', 'rm[U+200B] -r'],
		['no-break space', 'a\u00A0b', 'a[U+00A0]b'],
		['newline', 'a\nb', 'a[U+000A]b'],
		['escape', 'a\u001B[2Kb', 'a[U+001B][2Kb'],
		['tag character outside the BMP', 'a\u{E0041}', 'a[U+E0041]'],
		['Hangul filler', 'a\u3164', 'a[U+3164]'],
		['variation selector', 'a\uFE0F', 'a[U+FE0F]']
	])('shows a %s', (_, input, output) => expect(shown(input)).toBe(output));
});

describe('countdown', () => {
	it.each([
		[581_000, '9 menit 41 detik'],
		[60_000, '1 menit'],
		[200, '1 detik'],
		[-5_000, '0 detik']
	])('%i ms', (ms, text) => expect(countdown(ms)).toBe(text));
});

describe('age', () => {
	it.each([
		[12_000, '12 dtk'],
		[240_000, '4 mnt'],
		[3_600_000, '1 jam'],
		[-1, '0 dtk']
	])('%i ms', (ms, text) => expect(age(ms)).toBe(text));
});
