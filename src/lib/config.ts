import {
    createEnvReader,
    EmptyStringPolicy,
    NumberParsing,
    RangePolicy,
} from '@johannes.latzel/env';

const env = createEnvReader({
    emptyString: EmptyStringPolicy.Unset,
    numberParsing: NumberParsing.Strict,
    rangePolicy: RangePolicy.Fallback,
});

/** Default maximum characters returned by a non-export tool. */
export const DEFAULT_MAX_CHARS = 20_000;
/** Default maximum characters returned by an export. */
export const DEFAULT_MAX_EXPORT_CHARS = 3_000_000;

/** Tool-level BookStack settings, separate from the REST client config. */
export interface BookstackToolConfig {
    /** Maximum characters returned by a non-export tool. */
    maxChars: number;
    /** Maximum characters returned by an export. */
    maxExportChars: number;
}

/** Validates a constructor override; environment values are already parsed by the env reader. */
function positiveIntOverride(value: unknown, fallback: number): number {
    const number = typeof value === 'number' ? value : Number(value);
    return Number.isInteger(number) && number > 0 ? number : fallback;
}

/**
 * BookStack tool settings resolved from `LLM_CHAT_BOOKSTACK_MAX_CHARS` and
 * `LLM_CHAT_BOOKSTACK_MAX_EXPORT_CHARS`, with constructor overrides taking
 * precedence.
 */
export class BookstackToolConfiguration implements BookstackToolConfig {
    /** Maximum characters returned by a non-export tool. */
    maxChars: number = env.int('LLM_CHAT_BOOKSTACK_MAX_CHARS', DEFAULT_MAX_CHARS, 1);
    /** Maximum characters returned by an export. */
    maxExportChars: number = env.int(
        'LLM_CHAT_BOOKSTACK_MAX_EXPORT_CHARS',
        DEFAULT_MAX_EXPORT_CHARS,
        1,
    );

    /**
     * @param overrides - Values that take precedence over the environment and default.
     */
    constructor(overrides: Partial<BookstackToolConfig> = {}) {
        if (overrides.maxChars !== undefined) {
            this.maxChars = positiveIntOverride(overrides.maxChars, DEFAULT_MAX_CHARS);
        }
        if (overrides.maxExportChars !== undefined) {
            this.maxExportChars = positiveIntOverride(
                overrides.maxExportChars,
                DEFAULT_MAX_EXPORT_CHARS,
            );
        }
    }
}
