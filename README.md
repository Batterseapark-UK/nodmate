# Nodmate

[![Batterseapark-UK/nodmate MCP server](https://glama.ai/mcp/servers/Batterseapark-UK/nodmate/badges/score.svg)](https://glama.ai/mcp/servers/Batterseapark-UK/nodmate) [![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/batterseapark-uk/nodmate)

[![Watch the 25 second Nodmate demo](https://img.youtube.com/vi/qq89a46vdi0/hqdefault.jpg)](https://youtu.be/qq89a46vdi0)

Watch the 25 second demo: [youtu.be/qq89a46vdi0](https://youtu.be/qq89a46vdi0)

<!-- BRAND:START -->
- Product name: Nodmate
- Package name: nodmate
- Tagline: One calm screen for the agents you run.
<!-- BRAND:END -->

One calm screen for the agents you run.

Nodmate is for a person who runs many agents. Each agent shows three things: what it is doing, what it needs from you, and what it finished. Agents draft. You say yes or no.

A chat box is a weak home for many agents at once. Nodmate is one screen: the work, the waits, and the short decisions. It is meant for a parent, a shop owner, or a retiree, with no training.

It is consumer software, and it is provider neutral. LangChain Agent Inbox and HumanLayer are tools for developers who wire approval into code. Nodmate is the screen a person lives in. Any agent from any provider can plug in through the same small JSON shape.

The agents and drafts in this repository are sample data. Nothing here is a real customer, a real statistic, or a testimonial.

## What it does

**Desk.** Every agent is a card. The status is a plain word: Needs you, Working, Waiting, Stuck, Quiet, or Done. A line at the top says how many decisions need you.

**Inbox.** One decision at a time on a phone, and a list on a larger screen. You see what will happen if you say yes, then a large yes and a large no. You can edit the draft, or ask the agent to change it. J and K move. A says yes. R says no. On a phone you can also swipe.

**Agent.** Open a card for the goal, the date, what it is waiting on, a short timeline, and a box to steer it.

**Today.** A quiet list of what the agents did today.

**Activity.** The same record, across days.

Saying yes or no waits a few seconds, with Undo. After that, the choice is final. Reload the page and the choice is still there.

## Screenshots

![The desk on a wide screen, with agents that need you at the front](docs/screenshots/desk-desktop.png)

![The inbox, with the words that will go out and a yes or no](docs/screenshots/inbox-desktop.png)

![The desk on a phone](docs/screenshots/desk-mobile.png)

![The inbox on a phone, with yes and no in reach of a thumb](docs/screenshots/inbox-mobile.png)

## Quick start

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:5173/desk/>.

```bash
npm test
npm run build
```

`npm run build` typechecks, then writes a static site to `dist/`. The default base path is `/desk/`. Copy the contents of `dist/` into the `desk` folder of a static host so `index.html` is served at `/desk/`. Routes use the URL hash (`#/inbox`, `#/today`, `#/activity`), so the host does not need a rewrite rule.

A GitHub Actions workflow can build the same app for GitHub Pages with `VITE_BASE=/nodmate/`.

## Connect your agents

The desk in `npm run dev` and on GitHub Pages uses sample data. It does not call a live agent. To connect a real agent, run the server in this repository and point the desk at it.

```bash
npm run server
```

That listens on `http://127.0.0.1:8787` and stores requests in `data/requests.json`. Set `NODMATE_PORT` and `NODMATE_DATA` to change those. If you set `NODMATE_TOKEN`, every request must send `Authorization: Bearer <token>`. Without a token, the server only answers requests from this machine: a page on another site cannot reach it. Set a token to use it from anywhere else, such as the GitHub Pages desk.

Start the desk against that server:

```bash
VITE_NODMATE_API=http://127.0.0.1:8787 npm run dev
```

If the server has a token, also set `VITE_NODMATE_TOKEN` to the same value. The token is then in the browser bundle, so use it only on your own machine. Leave `VITE_NODMATE_API` unset and the desk stays on the sample adapter. The Pages demo does not set it.

An agent sends `POST /api/requests` with `kind` of `approval`, `status`, or `result`. An approval stays on the desk until you say yes or no. The agent can wait with `GET /api/requests/:id/wait`. Status and result posts show up on the cards and do not wait. After you decide, the server can POST the record to an optional `callbackUrl`. If that call fails, your yes or no still stands.

The same process also serves MCP over streamable HTTP at `http://127.0.0.1:8787/mcp`. For stdio, run `npm run mcp` while the server is up. It reads `NODMATE_API` and `NODMATE_TOKEN`.

Tools:

- `request_approval` asks for a yes or no and waits. It returns the decision, the note, and whether it timed out.
- `post_status` says what the agent is doing.
- `post_result` says what the agent finished.

Example configs and a curl script are in [examples/connect](examples/connect). Server details are in [server/README.md](server/README.md).

## Host it on Cloudflare (free)

You can run the same API and MCP endpoint on Cloudflare Workers. The free plan is enough for one desk. Requests live in a SQLite Durable Object, not in KV. You need a Cloudflare account and the Wrangler CLI, which is installed with this repository.

From the repository root:

```bash
npm install
npx wrangler login
npx wrangler secret put NODMATE_TOKEN -c worker/wrangler.toml
npm run worker:deploy
```

`wrangler secret put` asks you to type a long random token. Do not put that token in a file. Wrangler prints a `workers.dev` address when the deploy finishes. That address is your server URL.

`GET /health` is public. Every `/api` and `/mcp` route requires the token. Send `Authorization: Bearer <token>`. Clients that cannot set a header may call `/mcp?token=<token>` only. That puts the token in the URL, so it can leak into logs. Prefer the header.

A wait lasts at most 25 seconds, which fits the free plan. If nobody has decided yet, the call returns with the request still pending. The request stays on the desk.

Open the GitHub Pages desk, choose Server, and paste the workers.dev address and the token. They are stored in this browser only. Leave the address empty, or choose Use sample data, and the sample agents come back. You can still build the desk with `VITE_NODMATE_API` if you prefer a fixed server.

Remote MCP clients use `https://<your-worker>.workers.dev/mcp`. See [examples/connect](examples/connect) for ChatGPT, Claude, and plain HTTP.

Local development of the worker, without deploying:

```bash
npm run worker:dev
```

## Protocol

The open shape is in [PROTOCOL.md](PROTOCOL.md). The JSON Schema is [protocol/nodmate.schema.json](protocol/nodmate.schema.json).

Every agent reduces to three strings: `doing`, `needs`, and `finished`. A decision request says exactly what will happen if the person says yes, and includes a text, diff, or image preview. A decision result is `approved`, `rejected`, `edited`, or `asked`. It is sent only after the undo window closes.

The mock adapter is in [examples/adapters/mock](examples/adapters/mock). `onCommit` is the hook a real backend implements.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

The product name, package name, and tagline live in [`brand.json`](brand.json). Change that file, then run `npm run brand` to refresh the block at the top of this page, `package.json`, and the schema title.

## Licence

[Apache-2.0](LICENSE). Copyright 2026 Battersea Park Capital Ltd.

Built by [Battersea Park Capital](https://batterseapark.uk/notes/nodmate-one-calm-screen-for-your-agents/), London.
