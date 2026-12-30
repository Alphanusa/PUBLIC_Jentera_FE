import { expect, test } from 'vitest';
import { clock, parseCast } from './cast';

const cast = [
	'{"version":2,"width":100,"height":30}',
	'[0.5,"o","halo"]',
	'[1.0,"r","120x32"]',
	'[3601.0,"o","dunia"]',
	'[3602.0,"o","terpot'
].join('\n');

test('reads output and sizes, and cuts long silences', () => {
	const { size, duration, events } = parseCast(cast);
	expect(size).toEqual({ cols: 100, rows: 30 });
	expect(events).toEqual([
		{ at: 0.5, output: 'halo' },
		{ at: 1, size: { cols: 120, rows: 32 } },
		{ at: 3, output: 'dunia' }
	]);
	expect(duration).toBe(3);
});

test('refuses another format', () => {
	expect(() => parseCast('{"version":3}')).toThrow();
	expect(() => parseCast('<html>')).toThrow();
});

test('writes positions like a video player', () => {
	expect(clock(5.9)).toBe('0:05');
	expect(clock(245)).toBe('4:05');
	expect(clock(3729)).toBe('1:02:09');
});
