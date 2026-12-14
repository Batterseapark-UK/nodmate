# Nodmate server

A small HTTP server and an MCP server. Agents send requests. A person says yes or no in the desk.

```bash
npm run server
```

The server listens on `http://127.0.0.1:8787`. Requests are stored in `data/requests.json`. Set `NODMATE_PORT` and `NODMATE_DATA` to change those.

If `NODMATE_TOKEN` is set, every call must send `Authorization: Bearer <token>`.

## HTTP

`POST /api/requests` with JSON:

```json
{
  "agent": "Website",
  "title": "Publish the visit page",
  "details": "The visit page on the public site is updated.",
  "kind": "approval",
  "callbackUrl": "https://example.com/nodmate"
}
```

`kind` is `approval`, `status`, or `result`. The response is `{ "id": "..." }`.

`GET /api/requests` lists them. `GET /api/requests/:id` reads one.

`GET /api/requests/:id/wait?timeout=30000` waits until an approval is decided, or until the timeout. The timeout is milliseconds, at most 600000.

`POST /api/requests/:id/decision` with `{ "decision": "approve", "note": "optional" }` or `"deny"`. Only `approval` requests can be decided. If `callbackUrl` was set, the server POSTs the finished record there. A failed callback does not undo the decision.

Streamable HTTP MCP is on `POST /mcp` in the same process.

## MCP stdio

From the repository root, with the HTTP server already running:

```bash
npm run mcp
```

That runs `server/src/stdio.ts`. It reads `NODMATE_API` (default `http://127.0.0.1:8787`) and `NODMATE_TOKEN`.

Tools:

- `request_approval` posts an approval and waits. It returns `decision`, `note`, and `timedOut`.
- `post_status` records what the agent is doing.
- `post_result` records what the agent finished.

See [examples/connect](../examples/connect) for Claude, Cursor, OpenAI, and curl.
