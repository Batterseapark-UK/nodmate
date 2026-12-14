# OpenAI Agents SDK

This snippet is an example. It is not installed with Nodmate. Point `NODMATE_API` at a running Nodmate server.

```ts
import { Agent, tool } from "@openai/agents";
import { z } from "zod";

const api = process.env.NODMATE_API ?? "http://127.0.0.1:8787";
const token = process.env.NODMATE_TOKEN ?? "";

function headers(): Record<string, string> {
  const result: Record<string, string> = { "content-type": "application/json" };
  if (token) result.authorization = `Bearer ${token}`;
  return result;
}

const requestApproval = tool({
  name: "request_approval",
  description: "Ask the person for a yes or no in Nodmate. Wait for the decision.",
  parameters: z.object({
    agent: z.string(),
    title: z.string(),
    details: z.string(),
  }),
  async execute({ agent, title, details }) {
    const created = await fetch(`${api}/api/requests`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ agent, title, details, kind: "approval" }),
    });
    const body = (await created.json()) as { id: string };
    const waited = await fetch(`${api}/api/requests/${body.id}/wait?timeout=120000`, {
      headers: headers(),
    });
    return waited.json();
  },
});

const agent = new Agent({
  name: "Website",
  instructions: "Ask before you publish anything.",
  tools: [requestApproval],
});
```

`post_status` and `post_result` are the same POST with `kind` set to `status` or `result`. They do not wait.
