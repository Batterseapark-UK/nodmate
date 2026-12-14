# Connect an agent

Start the server from the repository root with `npm run server`. Then point a client at it.

- [claude-desktop.json](claude-desktop.json) is a Claude Desktop or Claude Code MCP config. Run it from the repository root so the `server/src/stdio.ts` path resolves. Put the same JSON under `mcpServers` in the Claude config file.
- [cursor.mcp.json](cursor.mcp.json) is the same shape for Cursor. Merge the `nodmate` entry into `.cursor/mcp.json`.
- [openai-agents.md](openai-agents.md) is a snippet for the OpenAI Agents SDK. It calls the HTTP API. Nodmate does not depend on that SDK.
- [curl.sh](curl.sh) creates an approval with curl.
- [chatgpt.md](chatgpt.md) is a ChatGPT custom connector for the hosted MCP URL.
- [claude-remote.md](claude-remote.md) is Claude on any device, using remote MCP.
- [http.md](http.md) is the same API with curl, aimed at the hosted worker.

Set `NODMATE_TOKEN` on the server and the same value in the client when you want a bearer token. Leave it empty for a local server with no token.

`request_approval` waits. If you do not decide before the timeout, the tool returns `timedOut: true` and `decision: null`. The request stays on the desk.
