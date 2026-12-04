import { describe, it, expect, afterEach } from 'vitest';
import {
    BookstackToolConfiguration,
    DEFAULT_MAX_CHARS,
    DEFAULT_MAX_EXPORT_CHARS,
} from '../../src/lib/config.js';

afterEach(() => {
    delete process.env.LLM_CHAT_BOOKSTACK_MAX_CHARS;
    delete process.env.LLM_CHAT_BOOKSTACK_MAX_EXPORT_CHARS;
});

describe('BookstackToolConfiguration', () => {
    it('uses the default limits', () => {
        expect(new BookstackToolConfiguration()).toEqual({
            maxChars: DEFAULT_MAX_CHARS,
            maxExportChars: DEFAULT_MAX_EXPORT_CHARS,
        });
    });

    it('reads env and applies constructor overrides', () => {
        process.env.LLM_CHAT_BOOKSTACK_MAX_CHARS = '1000';
        process.env.LLM_CHAT_BOOKSTACK_MAX_EXPORT_CHARS = '3000';
        expect(new BookstackToolConfiguration()).toEqual({
            maxChars: 1000,
            maxExportChars: 3000,
        });
        expect(new BookstackToolConfiguration({ maxChars: 2, maxExportChars: 4 })).toEqual({
            maxChars: 2,
            maxExportChars: 4,
        });
    });

    it('falls back for invalid values', () => {
        process.env.LLM_CHAT_BOOKSTACK_MAX_CHARS = '-1';
        process.env.LLM_CHAT_BOOKSTACK_MAX_EXPORT_CHARS = '-1';
        expect(new BookstackToolConfiguration()).toEqual({
            maxChars: DEFAULT_MAX_CHARS,
            maxExportChars: DEFAULT_MAX_EXPORT_CHARS,
        });
        expect(new BookstackToolConfiguration({ maxChars: 0, maxExportChars: 0 })).toEqual({
            maxChars: DEFAULT_MAX_CHARS,
            maxExportChars: DEFAULT_MAX_EXPORT_CHARS,
        });
    });

    it('parses numeric strings in overrides', () => {
        expect(
            new BookstackToolConfiguration({
                maxChars: '5' as unknown as number,
                maxExportChars: '6' as unknown as number,
            }),
        ).toMatchObject({ maxChars: 5, maxExportChars: 6 });
    });
});
