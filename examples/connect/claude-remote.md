# Claude remote MCP

Use this when Claude runs in a browser or on a phone and cannot start a local process.

Deploy the worker first. Then add a remote MCP server:

- Name: Nodmate
- URL: `https://<your-worker>.workers.dev/mcp`
- Header: `Authorization: Bearer <NODMATE_TOKEN>`

A Claude Desktop config for the remote server looks like this:

```json
{
  "mcpServers": {
    "nodmate": {
      "url": "https://<your-worker>.workers.dev/mcp",
      "headers": {
        "Authorization": "Bearer <NODMATE_TOKEN>"
      }
    }
  }
}
```

For a connector that cannot set headers, append `?token=<NODMATE_TOKEN>` to the URL. That is less safe, because the token is visible in the address.

`request_approval` waits at most 25 seconds on the hosted server. Call it again only if you mean to ask a new question. The first request stays on the desk until someone decides.
