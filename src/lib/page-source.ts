import {
    PageSourceFormat,
    PageSourceRequest,
    selectPageSource,
} from '@johannes.latzel/bookstack-client';
import type { PageDetail } from '@johannes.latzel/bookstack-client';

/** Content format returned by the page read and outline tools. */
export type PageFormat = PageSourceFormat | 'text';

/** Format requested by a caller before fallback. */
export type RequestedPageFormat = PageSourceRequest | 'text';

/** One stored page content source. */
export interface PageSource {
    readonly format: PageFormat;
    readonly content: string;
    readonly editor: string;
    readonly fallback: boolean;
}

/** One heading in a page source. */
export interface Heading {
    readonly level: number;
    readonly text: string;
    readonly offset: number;
    readonly end_offset: number;
    readonly size: number;
    readonly line: number;
}

/** One character slice of page content. */
export interface ContentSlice {
    readonly content: string;
    readonly offset: number;
    readonly returned: number;
    readonly total: number;
    readonly next_offset: number | undefined;
    readonly start_line: number;
    readonly end_line: number;
    readonly total_lines: number;
}

/** Highest valid Unicode code point. */
const MAX_CODE_POINT = 0x10ffff;

/** Radix for hexadecimal entity codes. */
const HEXADECIMAL_RADIX = 16;

/** Radix for decimal entity codes. */
const DECIMAL_RADIX = 10;

/** Ellipsis appended to a truncated preview. */
const ELLIPSIS = '...';

/** Character code of a newline. */
const NEWLINE_CHAR_CODE = 10;

/** True for a plain object. */
function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const NAMED_ENTITIES: Record<string, string> = {
    amp: '&',
    apos: "'",
    gt: '>',
    lt: '<',
    nbsp: ' ',
    quot: '"',
};

/**
 * Decodes the HTML entities commonly found in BookStack content.
 *
 * @param text - Text that may contain named, decimal or hexadecimal entities.
 * @returns Text with known entities decoded; unknown entities are left intact.
 */
export function decodeEntities(text: string): string {
    return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
        if (code.startsWith('#')) {
            const hexadecimal = code.startsWith('#x') || code.startsWith('#X');
            const value = Number.parseInt(
                hexadecimal ? code.slice(2) : code.slice(1),
                hexadecimal ? HEXADECIMAL_RADIX : DECIMAL_RADIX,
            );
            const valid = Number.isInteger(value) && value >= 0 && value <= MAX_CODE_POINT;
            return valid ? String.fromCodePoint(value) : match;
        }
        return NAMED_ENTITIES[code.toLowerCase()] ?? match;
    });
}

/**
 * Converts HTML to a single line of readable text.
 *
 * @param html - HTML fragment.
 * @returns Tag-free, whitespace-collapsed text.
 */
export function htmlToText(html: string): string {
    return decodeEntities(html.replace(/<[^>]*>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Extracts a readable preview from BookStack's `preview_html` value.
 *
 * Current BookStack versions return `{ name, content }`; older versions
 * return a plain HTML string. Both shapes are accepted.
 *
 * @param value - Raw `preview_html` field.
 * @param maxChars - Maximum preview length.
 * @returns Plain text, or `undefined` when the value has no usable content.
 */
export function previewFromHtml(value: unknown, maxChars: number): string | undefined {
    let html: string | undefined;
    if (typeof value === 'string') {
        html = value;
    } else if (isRecord(value)) {
        if (typeof value['content'] === 'string') html = value['content'];
        else if (typeof value['name'] === 'string') html = value['name'];
    }
    if (html === undefined) return undefined;
    const text = htmlToText(html);
    if (text.length === 0) return undefined;
    if (text.length <= maxChars) return text;
    if (maxChars <= ELLIPSIS.length) return text.slice(0, maxChars);
    return `${text.slice(0, maxChars - ELLIPSIS.length)}${ELLIPSIS}`;
}

/**
 * Reads a string field from a BookStack page detail object.
 *
 * @param detail - Page detail response.
 * @param key - Field name.
 * @returns The field when it is a string, otherwise an empty string.
 */
export function stringField(detail: PageDetail, key: keyof PageDetail): string {
    const value = detail[key];
    return typeof value === 'string' ? value : '';
}

/**
 * Selects the content source of a page.
 *
 * Markdown editor pages expose `markdown`; WYSIWYG pages only expose HTML,
 * so markdown requests fall back to the stored `raw_html` editor source.
 *
 * @param detail - Page detail response.
 * @param requested - Requested format; defaults to markdown.
 * @returns The source, its actual format, and whether a fallback was used.
 */
export function pageSourceFromDetail(
    detail: PageDetail,
    requested: RequestedPageFormat = PageSourceRequest.Markdown,
): PageSource {
    if (requested === 'text') {
        const source = selectPageSource(detail, PageSourceRequest.Html);
        return { ...source, format: 'text', content: htmlToText(source.content) };
    }
    return selectPageSource(detail, requested);
}

/**
 * Counts the newlines before an offset to derive a 1-based line number.
 *
 * @param content - Full content.
 * @param offset - Character offset.
 * @returns 1-based line number containing the offset.
 */
export function lineAt(content: string, offset: number): number {
    const clamped = Math.max(0, Math.min(offset, content.length));
    let line = 1;
    for (let index = 0; index < clamped; index += 1) {
        if (content.charCodeAt(index) === NEWLINE_CHAR_CODE) line += 1;
    }
    return line;
}

function stripInlineMarkdown(text: string): string {
    return text
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[*_~`]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function rawMarkdownHeadings(content: string): Array<Omit<Heading, 'end_offset' | 'size'>> {
    const headings: Array<Omit<Heading, 'end_offset' | 'size'>> = [];
    let offset = 0;
    let line = 1;
    let fence: string | undefined;
    for (const text of content.split('\n')) {
        const trimmed = text.trim();
        const startsFence = trimmed.startsWith('```') || trimmed.startsWith('~~~');
        if (startsFence) {
            const marker = trimmed.charAt(0);
            if (fence === undefined) fence = marker;
            else if (fence === marker) fence = undefined;
        } else if (fence === undefined) {
            const [, hashes = '', headingText = ''] =
                /^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(text) ?? [];
            if (hashes.length > 0) {
                headings.push({
                    level: hashes.length,
                    text: stripInlineMarkdown(headingText),
                    offset,
                    line,
                });
            }
        }
        offset += text.length + 1;
        line += 1;
    }
    return headings;
}

function rawHtmlHeadings(content: string): Array<Omit<Heading, 'end_offset' | 'size'>> {
    const headings: Array<Omit<Heading, 'end_offset' | 'size'>> = [];
    const pattern = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(content)) !== null) {
        const full = String(match);
        const innerStart = full.indexOf('>') + 1;
        const innerEnd = full.lastIndexOf('</');
        const text = htmlToText(full.slice(innerStart, innerEnd));
        if (text.length === 0) continue;
        headings.push({
            level: Number(full.charAt(2)),
            text,
            offset: match.index,
            line: lineAt(content, match.index),
        });
    }
    return headings;
}

function finalizeHeadings(
    raw: Array<Omit<Heading, 'end_offset' | 'size'>>,
    contentLength: number,
): Heading[] {
    return raw.map((heading, index) => {
        const next = raw[index + 1];
        const end = next === undefined ? contentLength : next.offset;
        return { ...heading, end_offset: end, size: end - heading.offset };
    });
}

/**
 * Parses headings from markdown or HTML page content.
 *
 * Markdown ATX headings inside fenced code blocks are ignored. A section
 * ends at the next heading, so its size covers the heading's own block.
 *
 * @param content - Page content.
 * @param format - Content format.
 * @returns Headings in document order.
 */
export function parseHeadings(content: string, format: PageFormat): Heading[] {
    if (format === PageSourceFormat.Markdown) {
        return finalizeHeadings(rawMarkdownHeadings(content), content.length);
    }
    if (format === PageSourceFormat.RawHtml || format === PageSourceFormat.Html) {
        return finalizeHeadings(rawHtmlHeadings(content), content.length);
    }
    return [];
}

/**
 * Finds one heading by text.
 *
 * @param headings - Parsed headings.
 * @param section - Heading text, matched case-insensitively; a unique
 *   substring match is accepted when no exact match exists.
 * @returns The matching heading.
 * @throws When no heading, or more than one, matches.
 */
export function findHeading(headings: readonly Heading[], section: string): Heading {
    const needle = section.trim().toLowerCase();
    const exact = headings.filter((heading) => heading.text.toLowerCase() === needle);
    if (exact.length === 1) {
        for (const only of exact) return only;
    }
    if (exact.length > 1) {
        throw new Error(`section is ambiguous (${exact.length} headings match "${section}")`);
    }
    const partial = headings.filter((heading) => heading.text.toLowerCase().includes(needle));
    if (partial.length === 1) {
        for (const only of partial) return only;
    }
    if (partial.length > 1) {
        throw new Error(`section is ambiguous (${partial.length} headings match "${section}")`);
    }
    throw new Error(`section not found: ${section}`);
}

/**
 * Slices page content by character offset.
 *
 * @param content - Full content.
 * @param offset - 0-based character offset.
 * @param limit - Maximum characters to return.
 * @returns The slice plus continuation and line metadata.
 */
export function sliceContent(content: string, offset: number, limit: number): ContentSlice {
    const total = content.length;
    const start = Math.min(offset, total);
    const end = Math.min(start + limit, total);
    const slice = content.slice(start, end);
    const totalLines = content.split('\n').length;
    const startLine = lineAt(content, start);
    const endLine = slice.length === 0 ? startLine : lineAt(content, end - 1);
    return {
        content: slice,
        offset: start,
        returned: slice.length,
        total,
        next_offset: end < total ? end : undefined,
        start_line: startLine,
        end_line: endLine,
        total_lines: totalLines,
    };
}

/**
 * Returns the character offset just after a heading line.
 *
 * @param content - Page content.
 * @param heading - Heading to insert after.
 * @returns Offset after the heading's newline, or the end of the content.
 */
export function afterHeadingOffset(content: string, heading: Heading): number {
    const newline = content.indexOf('\n', heading.offset);
    return newline === -1 ? content.length : newline + 1;
}

/**
 * Inserts a block between two content regions, keeping one blank line at
 * each seam and a trailing newline.
 *
 * @param content - Existing content.
 * @param index - Insertion offset.
 * @param block - Text to insert.
 * @returns Updated content.
 */
export function insertBlock(content: string, index: number, block: string): string {
    const before = content.slice(0, index).replace(/\n+$/, '');
    const after = content.slice(index).replace(/^\n+/, '');
    return [before, block, after].filter((part) => part.length > 0).join('\n\n') + '\n';
}
