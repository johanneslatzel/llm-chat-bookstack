import { PageSourceFormat, PageSourceRequest } from '@johannes.latzel/bookstack-client';
import { describe, expect, it } from 'vitest';
import {
    afterHeadingOffset,
    decodeEntities,
    findHeading,
    htmlToText,
    insertBlock,
    lineAt,
    pageSourceFromDetail,
    parseHeadings,
    previewFromHtml,
    sliceContent,
    stringField,
    type Heading,
} from '../../src/lib/page-source.js';

function heading(level: number, text: string, offset = 0): Heading {
    return { level, text, offset, end_offset: offset + 10, size: 10, line: 1 };
}

describe('decodeEntities', () => {
    it('decodes named, decimal and hexadecimal entities', () => {
        expect(decodeEntities('&amp; &#39; &#x27; &AMP; &LT;')).toBe("& ' ' & <");
    });

    it('leaves unknown and out-of-range entities intact', () => {
        expect(decodeEntities('&unknown; &#99999999;')).toBe('&unknown; &#99999999;');
    });
});

describe('htmlToText', () => {
    it('strips tags and collapses whitespace', () => {
        expect(htmlToText('<p>Hello <strong>world</strong></p>')).toBe('Hello world');
    });
});

describe('previewFromHtml', () => {
    it('accepts a plain string', () => {
        expect(previewFromHtml('<p>x</p>', 200)).toBe('x');
    });

    it('accepts the object content field', () => {
        expect(previewFromHtml({ name: 'Name', content: '<em>match</em>' }, 200)).toBe('match');
    });

    it('falls back to the object name field', () => {
        expect(previewFromHtml({ name: 'Name' }, 200)).toBe('Name');
    });

    it('returns undefined for unusable values', () => {
        expect(previewFromHtml({ other: 1 }, 200)).toBeUndefined();
        expect(previewFromHtml(null, 200)).toBeUndefined();
        expect(previewFromHtml([], 200)).toBeUndefined();
        expect(previewFromHtml('<p></p>', 200)).toBeUndefined();
    });

    it('truncates long previews', () => {
        expect(previewFromHtml('abcdef', 4)).toBe('a...');
        expect(previewFromHtml('abcdef', 2)).toBe('ab');
        expect(previewFromHtml('abcdef', 10)).toBe('abcdef');
    });
});

describe('pageSourceFromDetail', () => {
    const detail = {
        editor: 'markdown',
        markdown: '# md',
        raw_html: '<p>raw</p>',
        html: '<p>html</p>',
    };

    it('returns each requested format', () => {
        expect(pageSourceFromDetail(detail, PageSourceRequest.Html)).toMatchObject({
            format: 'html',
            content: '<p>html</p>',
            editor: 'markdown',
            fallback: false,
        });
        expect(pageSourceFromDetail(detail, 'text').content).toBe('html');
        expect(pageSourceFromDetail(detail, PageSourceRequest.Raw)).toMatchObject({
            format: 'raw_html',
            content: '<p>raw</p>',
            fallback: false,
        });
        expect(pageSourceFromDetail(detail).format).toBe('markdown');
    });

    it('uses the available fallback when the requested source is missing', () => {
        expect(
            pageSourceFromDetail({ raw_html: '<p>raw</p>' }, PageSourceRequest.Html).content,
        ).toBe('<p>raw</p>');
        expect(pageSourceFromDetail({ markdown: 'md' }, PageSourceRequest.Html).content).toBe('md');
        expect(pageSourceFromDetail({ markdown: 'md' }, 'text').content).toBe('md');
        expect(pageSourceFromDetail({ html: '<p>h</p>' }, PageSourceRequest.Raw)).toMatchObject({
            format: 'html',
            fallback: true,
        });
        expect(pageSourceFromDetail({ markdown: 'md' }, PageSourceRequest.Raw)).toMatchObject({
            format: 'markdown',
            fallback: true,
        });
    });

    it('falls back to stored HTML for WYSIWYG pages', () => {
        expect(pageSourceFromDetail({ raw_html: '<p>raw</p>' })).toMatchObject({
            format: 'raw_html',
            content: '<p>raw</p>',
            fallback: true,
        });
        expect(pageSourceFromDetail({ html: '<p>h</p>' })).toMatchObject({
            format: 'html',
            content: '<p>h</p>',
            fallback: true,
        });
        expect(pageSourceFromDetail({})).toMatchObject({
            format: 'markdown',
            content: '',
            fallback: true,
        });
    });

    it('normalizes non-string fields', () => {
        expect(stringField({ name: 'x', id: 1 }, 'name')).toBe('x');
        expect(stringField({ name: 'x', id: 1 }, 'id')).toBe('');
    });
});

describe('lineAt', () => {
    it('maps offsets to 1-based lines and clamps input', () => {
        expect(lineAt('a\nb\nc', 0)).toBe(1);
        expect(lineAt('a\nb\nc', 2)).toBe(2);
        expect(lineAt('a\nb\nc', 4)).toBe(3);
        expect(lineAt('a\nb\nc', 100)).toBe(3);
        expect(lineAt('a\nb\nc', -1)).toBe(1);
    });
});

describe('parseHeadings', () => {
    it('parses markdown headings and computes section sizes', () => {
        const headings = parseHeadings('# Top\nintro\n## Child\ntext', PageSourceFormat.Markdown);
        expect(headings).toHaveLength(2);
        expect(headings[0]).toMatchObject({
            level: 1,
            text: 'Top',
            offset: 0,
            end_offset: 12,
            size: 12,
            line: 1,
        });
        expect(headings[1]).toMatchObject({
            level: 2,
            text: 'Child',
            offset: 12,
            end_offset: 25,
            size: 13,
            line: 3,
        });
    });

    it('ignores markdown headings inside fenced code blocks', () => {
        const tick = String.fromCharCode(96);
        const content = ['# Real', tick.repeat(3) + 'md', '# Not', tick.repeat(3), '## After'].join(
            '\n',
        );
        expect(parseHeadings(content, PageSourceFormat.Markdown).map((item) => item.text)).toEqual([
            'Real',
            'After',
        ]);
        const mismatch = [
            '# Real',
            tick.repeat(3),
            '~~~',
            '# Still code',
            tick.repeat(3),
            '## After',
        ].join('\n');
        expect(parseHeadings(mismatch, PageSourceFormat.Markdown).map((item) => item.text)).toEqual(
            ['Real', 'After'],
        );
    });

    it('cleans inline markdown and trailing hashes from heading text', () => {
        const tick = String.fromCharCode(96);
        const [first] = parseHeadings(
            '## **Bold** [Link](url) ![img](x) ' + tick + 'code' + tick + ' ##',
            PageSourceFormat.Markdown,
        );
        expect(first?.text).toBe('Bold Link img code');
    });

    it('parses HTML headings and skips empty ones', () => {
        const content = '<h1>Top</h1>\n<h2 class="x">Child &amp; more</h2>\n<h3></h3>';
        const headings = parseHeadings(content, PageSourceFormat.Html);
        expect(headings.map((item) => [item.level, item.text])).toEqual([
            [1, 'Top'],
            [2, 'Child & more'],
        ]);
        expect(headings[0]?.offset).toBe(0);
        expect(headings[1]?.line).toBe(2);
    });

    it('ends a section at the next heading of the same or higher level', () => {
        const content = '# A\n## B\n### C\n## D';
        const headings = parseHeadings(content, PageSourceFormat.Markdown);
        expect(headings.map((item) => item.text)).toEqual(['A', 'B', 'C', 'D']);
        expect(headings[0]?.end_offset).toBe(content.indexOf('## B'));
        expect(headings[1]?.end_offset).toBe(content.indexOf('### C'));
        expect(headings[2]?.end_offset).toBe(content.indexOf('## D'));
        expect(headings[3]?.end_offset).toBe(content.length);
    });

    it('returns no headings for text or empty content', () => {
        expect(parseHeadings('# A', 'text')).toEqual([]);
        expect(parseHeadings('', PageSourceFormat.Markdown)).toEqual([]);
        expect(parseHeadings('<p>none</p>', PageSourceFormat.RawHtml)).toEqual([]);
    });
});

describe('findHeading', () => {
    const headings = parseHeadings('# Alpha\n## Beta\n## Alphabet', PageSourceFormat.Markdown);

    it('matches an exact heading', () => {
        expect(findHeading(headings, 'alpha').text).toBe('Alpha');
    });

    it('matches one unique substring', () => {
        expect(findHeading(headings, 'eta').text).toBe('Beta');
    });

    it('rejects ambiguous and missing headings', () => {
        expect(() => findHeading(headings, 'alp')).toThrow('ambiguous');
        expect(() => findHeading(headings, 'zzz')).toThrow('not found');
        expect(() => findHeading([heading(1, 'Same'), heading(2, 'Same')], 'same')).toThrow(
            'ambiguous',
        );
    });
});

describe('sliceContent', () => {
    it('returns a bounded slice with continuation metadata', () => {
        expect(sliceContent('abcdefghij', 2, 3)).toEqual({
            content: 'cde',
            offset: 2,
            returned: 3,
            total: 10,
            next_offset: 5,
            start_line: 1,
            end_line: 1,
            total_lines: 1,
        });
    });

    it('omits the continuation on the final slice', () => {
        expect(sliceContent('abcdefghij', 8, 5)).toMatchObject({
            content: 'ij',
            next_offset: undefined,
        });
    });

    it('tracks line numbers across newlines and empty slices', () => {
        expect(sliceContent('a\nb\nc', 2, 1)).toMatchObject({
            content: 'b',
            start_line: 2,
            end_line: 2,
            total_lines: 3,
        });
        expect(sliceContent('a\nb\nc', 100, 5)).toMatchObject({
            content: '',
            offset: 5,
            returned: 0,
            start_line: 3,
            end_line: 3,
        });
    });
});

describe('afterHeadingOffset', () => {
    it('returns the offset after the heading line', () => {
        expect(afterHeadingOffset('# H\ntext', heading(1, 'H', 0))).toBe(4);
        expect(afterHeadingOffset('# H', heading(1, 'H', 0))).toBe(3);
    });
});

describe('insertBlock', () => {
    it('keeps one blank line at each seam', () => {
        expect(insertBlock('body', 0, 'block')).toBe('block\n\nbody\n');
        expect(insertBlock('body', 4, 'block')).toBe('body\n\nblock\n');
        expect(insertBlock('a\n\nb', 2, 'block')).toBe('a\n\nblock\n\nb\n');
        expect(insertBlock('', 0, 'block')).toBe('block\n');
    });
});
