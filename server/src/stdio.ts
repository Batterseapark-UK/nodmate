import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMcpServer } from "./mcp.ts";

const api = process.env.NODMATE_API ?? "http://127.0.0.1:8787";
const token = process.env.NODMATE_TOKEN || undefined;
const mcp: McpServer = createMcpServer({ remote: { api, token } });
const transport = new StdioServerTransport();
await mcp.connect(transport);
