# AppFooter

The credit line under both pages: © year and author on the left, a one-line reminder that sheets stay in this browser in the middle, the version and links on the right.

- **Provide:** `author`, `year` (defaults to this year), `version` (e.g. "v0.1.0"; `build` adds a date to its tooltip), `links` (`[{icon, label, href}]` — GitHub uses the `branch` icon, LinkedIn `briefcase`; no brand logos), `repoUrl` (adds "Report a bug" → `/issues`), `lang`.
- Give it to `AppShell` as `footer` (a node, or a function of `lang`). It sits outside the page scroll, 36px tall, on `glass-strong` with a hairline top edge; text is 12px `ink-muted`, the author `ink`.
- Links open in a new tab (`rel="noopener noreferrer"`). Below 1100px the middle note drops out. Hidden in print.
