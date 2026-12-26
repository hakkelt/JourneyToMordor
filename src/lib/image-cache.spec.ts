import { describe, expect, it } from 'vitest';
import { selectSrcsetUrls } from './image-cache';

describe('selectSrcsetUrls', () => {
	it('picks the file for the screen density', () => {
		const srcset = '/a.avif 1x, /b.avif 2x';
		expect(selectSrcsetUrls(srcset, 1)).toEqual(['/a.avif']);
		expect(selectSrcsetUrls(srcset, 1.5)).toEqual(['/b.avif']);
		expect(selectSrcsetUrls(srcset, 3)).toEqual(['/b.avif']);
	});

	it('picks a small, medium and large file by width', () => {
		const srcset = '/s.webp 480w, /m.webp 1000w, /l.webp 1600w, /xl.webp 3000w';
		expect(selectSrcsetUrls(srcset, 2)).toEqual(['/s.webp', '/m.webp', '/l.webp']);
	});

	it('handles a single file with or without a descriptor', () => {
		expect(selectSrcsetUrls('/a.jpg', 2)).toEqual(['/a.jpg']);
		expect(selectSrcsetUrls('/a.jpg 1x', 2)).toEqual(['/a.jpg']);
	});
});
