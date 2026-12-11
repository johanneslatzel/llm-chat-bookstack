import { describe, it, expect } from 'vitest';
import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import { BookstackReadToolPackage } from '../../src/packages/read-package.js';

const client = {} as unknown as BookstackClient;
const toolConfig = { maxChars: 1000, maxExportChars: 1000 };

describe('BookstackReadToolPackage', () => {
    it('groups read tools', () => {
        const pkg = new BookstackReadToolPackage(client, toolConfig);
        expect(pkg.tools().map((tool) => tool.name)).toEqual([
            'bookstack_search',
            'bookstack_list',
            'bookstack_get',
            'bookstack_export',
            'bookstack_page_read',
            'bookstack_page_outline',
            'bookstack_recent_changes',
        ]);
    });
});
