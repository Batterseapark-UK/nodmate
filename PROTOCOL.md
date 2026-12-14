# Protocol

The product name, package name, and tagline live in [`brand.json`](brand.json). This document is the open shape any agent can speak. Whatever the agent does, and whoever built it, the desk only needs three things:

1. What it is doing.
2. What it needs from the person.
3. What it finished.

A decision is a yes or no. The person sees exactly what will happen if they say yes. The desk holds that choice for a short undo window, then sends a result.

The shapes are in [`nodmate.schema.json`](nodmate.schema.json). A small example is in [`examples/snapshot.json`](examples/snapshot.json). Strings are plain text in the agent's language. The desk translates its own buttons and labels. It shows agent text as written.

Unknown fields should be kept and ignored, so a later version can add fields without breaking an older desk.

## Agent status

| Field | Meaning |
| --- | --- |
| `id` | Stable id. |
| `name` | Name the person sees. |
| `goal.statement` | Why this agent exists. |
| `goal.target` | The concrete thing it is aiming at. |
| `goal.due` | Date, `YYYY-MM-DD`. |
| `status` | `needs_you`, `working`, `waiting`, `stuck`, `quiet`, or `done`. |
| `doing` | One line: what it is doing now. |
| `needs` | One line: what it needs from the person. Use a plain line such as "Nothing right now" when it needs nothing. |
| `finished` | One line: the latest thing it finished. |
| `progress` | Number from 0 to 1. |
| `updatedAt` | ISO 8601 date-time. |
| `waitingOn` | `null`, or `{ "who", "what" }` when it is waiting on someone else. |

`needs_you` means a decision is waiting. If you also send a decision for that agent, the desk treats the agent as needing the person even if `status` says something else.

```json
{
  "id": "website",
  "name": "Website",
  "goal": {
    "statement": "Keep the public site clear and welcoming.",
    "target": "Publish the Thursday visit page.",
    "due": "2026-12-17"
  },
  "status": "working",
  "doing": "Refreshing the visit page",
  "needs": "Nothing right now",
  "finished": "The contact page is up to date",
  "progress": 0.4,
  "updatedAt": "2026-12-14T09:00:00.000Z",
  "waitingOn": null
}
```

## Decision request

Send one of these when the agent must not act until the person says yes.

| Field | Meaning |
| --- | --- |
| `id` | Stable id. |
| `agentId` | Agent that is asking. |
| `title` | What it wants to do, in a few words. |
| `happensIfYes` | Exactly what will happen if the person says yes. One sentence. |
| `yesLabel` | The yes button. Say the action, for example "Yes, post it". |
| `noLabel` | The no button. "No" is enough. |
| `preview` | The draft: `text`, `diff`, or `image`. |
| `createdAt` | ISO 8601 date-time. |

Preview types:

- `text`: `{ "type": "text", "label", "body" }`
- `diff`: `{ "type": "diff", "label", "removed", "added" }`
- `image`: `{ "type": "image", "label", "src", "alt", "caption" }`

`src` may be an absolute URL or a path the desk can load. `alt` is required. For an image, `caption` is the text that will go out. The picture is a preview.

```json
{
  "id": "dec-email",
  "agentId": "email",
  "title": "Send this email",
  "happensIfYes": "This email goes to the printer.",
  "yesLabel": "Yes, send it",
  "noLabel": "No",
  "preview": {
    "type": "text",
    "label": "Email that will be sent",
    "body": "To: The printer\nSubject: Cards for Thursday\n\nPlease print 40 cards on warm white card."
  },
  "createdAt": "2026-12-14T08:25:00.000Z"
}
```

## Decision result

The desk sends this after the undo window closes. It does not send it if the person undoes the choice.

| Field | Meaning |
| --- | --- |
| `id` | Id of this result. |
| `decisionId` | Decision they answered. |
| `agentId` | Agent. |
| `outcome` | `approved`, `rejected`, `edited`, or `asked`. |
| `at` | When they chose, ISO 8601. |
| `summary` | One line for the activity log. |
| `draft` | Present when `outcome` is `edited`. The words that should go out. |
| `instruction` | Present when `outcome` is `asked`. What the agent should change. |

`approved` means do the thing described in `happensIfYes`. `rejected` means do not do it, and revise. `edited` means do it, but use `draft` instead of the original words. `asked` means do not do it yet. Read `instruction` and keep working.

A steer that is not tied to a decision is an instruction, not a result:

```json
{
  "id": "ins-1",
  "agentId": "calendar",
  "instruction": "Try again in the morning",
  "at": "2026-12-14T09:10:00.000Z",
  "summary": "You told Calendar: Try again in the morning"
}
```

## Undo window

The reference client waits 15 seconds before a choice is final. A production adapter should do the same: keep the result on the device, and only then `POST` it. If the person undoes, send nothing.

The mock adapter in `examples/adapters/mock` does this. Pass `onCommit` to receive the result when the window closes. See that folder's README.

## Status words

The desk shows plain words, not the enum values:

| `status` | English |
| --- | --- |
| `needs_you` | Needs you |
| `working` | Working |
| `waiting` | Waiting |
| `stuck` | Stuck |
| `quiet` | Quiet |
| `done` | Done |

Write `doing`, `needs`, `finished`, `title`, and `happensIfYes` in the same plain voice. No jargon. Say what will happen.
