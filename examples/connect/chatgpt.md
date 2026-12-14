# ChatGPT custom connector

ChatGPT can use Nodmate as a remote MCP server.

1. Deploy the worker and set `NODMATE_TOKEN`. See the README section "Host it on Cloudflare (free)".
2. In ChatGPT, add a custom connector.
3. Server URL: `https://<your-worker>.workers.dev/mcp`
4. Authentication: bearer token, the same value as `NODMATE_TOKEN`.

If the connector cannot send a header, the URL `https://<your-worker>.workers.dev/mcp?token=<token>` also works. The token is then part of the address, so it is easier to leak. Use the header when you can.

The tools are `request_approval`, `post_status`, and `post_result`. A wait on the hosted server lasts at most 25 seconds. If it times out, the request is still on the desk.
