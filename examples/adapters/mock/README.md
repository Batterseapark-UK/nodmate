# Mock adapter

This is the reference adapter. The product name is in [`brand.json`](../../../brand.json). It speaks the [protocol](../../../PROTOCOL.md), stores the desk in `localStorage`, and waits 15 seconds before a choice is final.

The app imports `createMockAdapter` from `store.ts`.

```ts
import { createMockAdapter } from "./store.ts";

const desk = createMockAdapter({
  baseUrl: "/desk/",
  onCommit(event) {
    if (event.type === "result") {
      // POST event.result when the undo window has closed.
      // event.result matches the decision result shape.
    } else {
      // POST event.instruction. The person steered an agent.
    }
  },
});
```

`onCommit` is not called if the person undoes. A second choice commits the previous one immediately, because only the latest choice can be undone.

## A network adapter

Keep the same client behaviour. Load a snapshot, show it, and send a result only when the undo window closes.

```ts
export function createHttpAdapter(url: string) {
  return {
    async pull() {
      const response = await fetch(url);
      if (!response.ok) throw new Error("The desk could not be loaded.");
      return response.json();
    },
    async pushResult(result: unknown) {
      const response = await fetch(`${url}/results`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(result),
      });
      if (!response.ok) throw new Error("The decision could not be sent.");
      return response.json();
    },
  };
}
```

Replace the sample seed in `seed.ts` with `pull()`. Call `pushResult` from `onCommit`. Leave the screen alone: every agent is still doing, needs, and finished.

The sample agents, drafts, and activity in this folder are fiction for the demo. Do not put private data here.
