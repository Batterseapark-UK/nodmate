# Contributing

The product name, package name, and tagline live in [`brand.json`](brand.json). This is the screen a person uses to see what their agents are doing, what those agents need, and what they finished. Thank you for helping keep it that clear.

## Run it

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/desk/`.

```bash
npm test
npm run build
```

`npm run build` typechecks, then writes a static site to `dist/`. The production base path is `/desk/`.

## What to keep true

- A person who is not technical should understand the desk in a few seconds.
- Every agent, from any provider, shows the same three things: what it is doing, what it needs from you, and what it finished.
- A decision shows exactly what will happen if the person says yes, and it can be undone for a few seconds.
- Plain language. No jargon. Do not use an em dash or an en dash in interface copy, docs, or sample text.
- Do not invent customer names, statistics, or testimonials.
- Meet WCAG AA. Keyboard access, screen reader names, contrast, large tap targets, reduced motion, and the larger text control all stay working.
- English and Spanish strings stay in pairs. Add a language by copying `src/i18n.ts` and filling every key.
- Layout uses logical CSS properties so a right to left language can be added later.

## Adapters

Read [PROTOCOL.md](PROTOCOL.md) and [examples/adapters/mock/README.md](examples/adapters/mock/README.md). A new provider should map onto the protocol. It should not add a new kind of screen.

## Issues and commits

Use the issue templates. Keep a change small. Commit messages use the form `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, or `chore:`.

By contributing, you agree that your contributions are licensed under the Apache License 2.0, and you follow the [Code of Conduct](CODE_OF_CONDUCT.md).
