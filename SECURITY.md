# Security

## Reporting a vulnerability

Please do **not** open a public GitHub issue, discussion, or pull request
with vulnerability details — that exposes users before a fix exists.

Instead, report privately to the maintainers:

1. Use GitHub private vulnerability reporting ("Report a vulnerability"
   under the repository's Security tab) if it is enabled, **or**
2. open a public issue that contains *only* a short notice asking for a
   private contact channel, with no technical details, proof-of-concept, or
   affected configuration.

Please include, in the private report:

- the type of issue (e.g. injection, XSS, info leak, denial of service)
- full paths of the affected source files
- step-by-step reproduction (web app and/or desktop edition)
- impact, and any configuration required to trigger it

There is no bug-bounty program; reports are handled by the maintainers on a
best-effort basis and credited (with permission) in the release notes.

## Known limitations (documented behaviour)

These are intentional trade-offs of the local-first design, also noted in
the README:

- API endpoint header values are stored **unencrypted** (browser local
  storage / the desktop library file) and masked in the UI. Do not use real
  secrets on shared machines.
- Extensions run as **unrestricted code** — JavaScript in the web app,
  Python on desktop — with full access to app data. Only load extensions
  you trust; the extension managers warn about this before you add one.
- Library backups are plain JSON in a shared format between editions;
  treat exported files as sensitive if they contain prompts you consider
  private.
