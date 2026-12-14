# Plain HTTP

Any program that can send HTTP can use the hosted desk. Replace the host and token.

```bash
export NODMATE_API="https://<your-worker>.workers.dev"
export NODMATE_TOKEN="your-token"
```

Create an approval:

```bash
curl -sS -X POST "$NODMATE_API/api/requests" \
  -H "authorization: Bearer $NODMATE_TOKEN" \
  -H "content-type: application/json" \
  -d '{"agent":"Website","title":"Publish the visit page","details":"The visit page on the public site is updated.","kind":"approval"}'
```

Read the list:

```bash
curl -sS "$NODMATE_API/api/requests" \
  -H "authorization: Bearer $NODMATE_TOKEN"
```

Wait up to 25 seconds:

```bash
curl -sS "$NODMATE_API/api/requests/REQUEST_ID/wait?timeout=25000" \
  -H "authorization: Bearer $NODMATE_TOKEN"
```

Say yes:

```bash
curl -sS -X POST "$NODMATE_API/api/requests/REQUEST_ID/decision" \
  -H "authorization: Bearer $NODMATE_TOKEN" \
  -H "content-type: application/json" \
  -d '{"decision":"approve","note":"Ship it."}'
```

`kind` may also be `status` or `result`. Those do not wait for a decision.

Health check, with no token:

```bash
curl -sS "$NODMATE_API/health"
```
