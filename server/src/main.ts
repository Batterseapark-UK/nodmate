import { resolve } from "node:path";
import { createApiServer } from "./http.ts";
import { RequestStore } from "./store.ts";

const port = Number(process.env.NODMATE_PORT ?? "8787");
const file = resolve(process.env.NODMATE_DATA ?? "data/requests.json");
const token = process.env.NODMATE_TOKEN || undefined;
const store = new RequestStore(file);
const server = createApiServer(store, { token, mcp: true });

server.listen(port, "127.0.0.1", () => {
  console.log(`Nodmate is listening on http://127.0.0.1:${port}`);
});
