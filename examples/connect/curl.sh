#!/bin/sh
# Talk to a local Nodmate server. Set NODMATE_TOKEN if the server requires one.
API="${NODMATE_API:-http://127.0.0.1:8787}"
AUTH=""
if [ -n "$NODMATE_TOKEN" ]; then
  AUTH="Authorization: Bearer $NODMATE_TOKEN"
fi

echo "Create an approval"
ID=$(curl -sS -X POST "$API/api/requests" \
  -H "content-type: application/json" \
  ${AUTH:+-H "$AUTH"} \
  -d '{"agent":"Website","title":"Publish the visit page","details":"The visit page on the public site is updated.","kind":"approval"}' \
  | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
echo "id=$ID"

echo "Read it"
curl -sS "$API/api/requests/$ID" ${AUTH:+-H "$AUTH"}
echo

echo "Wait, then decide from the desk or with the next command"
echo "curl -sS -X POST \"$API/api/requests/$ID/decision\" -H \"content-type: application/json\" ${AUTH:+-H \"$AUTH\"} -d '{\"decision\":\"approve\",\"note\":\"Ship it.\"}'"
