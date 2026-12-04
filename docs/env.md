# Environment Variables

## Connection Settings

Connection variables such as `BOOKSTACK_URL`, `BOOKSTACK_TOKEN_ID`, `BOOKSTACK_TOKEN_SECRET`, and the retry and cache settings are owned by `@johannes.latzel/bookstack-client`. See its [environment reference](https://johanneslatzel.github.io/bookstack-client/env/) for names, defaults, and behavior.

Set those variables before constructing the client.

## Tool Settings

Tool variables are read by this package.

| Variable                              | Type    | Default   | Description                                                   |
| ------------------------------------- | ------- | --------- | ------------------------------------------------------------- |
| `LLM_CHAT_BOOKSTACK_MAX_CHARS`        | integer | `20000`   | Maximum characters returned by a non-export tool              |
| `LLM_CHAT_BOOKSTACK_MAX_EXPORT_CHARS` | integer | `3000000` | Maximum characters returned by an export; larger exports fail |

Invalid or out-of-range numeric values fall back to their defaults. Constructor overrides take precedence. See the [`.env.example`](https://github.com/johanneslatzel/llm-chat-bookstack/blob/main/.env.example) template.
