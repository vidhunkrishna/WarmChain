# WarmChain REST API

The local API base is `http://127.0.0.1:3000/api`. The bundled SQLite preview uses port 4173. Send a JSON object under 4 KB. Use the revision from a fresh scenario response. Unknown mutation fields are rejected. CORS supports localhost and 127.0.0.1 on port 5173 and one optional UI_ORIGIN. The demo is unauthenticated.

| Method and path | Required JSON fields | Success |
| --- | --- | --- |
| GET /api/health | None | 200 with ok, storage, revision after a database read |
| GET /api/scenario | None | 200 with state and storage |
| POST /api/plans | revision | 200 after regenerating assignments |
| POST /api/claims | revision, epoch, claimId, bundleId, volunteerId, shelterId | 201 for a new claim or 200 with replay true |
| POST /api/claims/{id}/cancel | revision | 200 releases stock and reservation |
| POST /api/claims/{id}/complete | revision | 200 finalizes a viable delivery |
| PATCH /api/centres/{id} | revision, active (boolean) | 200 after recalculation |
| PATCH /api/shelters/{id} | revision and at least one change to blankets, jackets or urgency | 200 after recalculation |
| POST /api/scenario/reset | revision | 200 replaces demo data and advances epoch and revision |
| OPTIONS /api/{path} | None | 204 preflight |

Mutation successes include `state` and `storage`. Claim operations also include `claim`. Each scenario holds centres, shelters, volunteers, bundles, claims, epoch, revision, plan and events. A comparison is available after the first non-reset change. Plan rows report units by shelter and type. Assignments identify whole bundles. Commitments include claimed and delivered records. The claims history also keeps cancellations.

Use integer total requirements between 0 and 9999. Urgency is High, Medium or Low. Claim IDs contain 1–64 letters, digits, underscores or hyphens. Use a fresh UUID per intended claim. The claim route does not accept a quantity, item type or centre from the client. The assigned bundle determines all three.

## PowerShell example

This creates a claim on the open local demo and immediately checks idempotency. It leaves the claim in place for inspection.

```powershell
$base = 'http://127.0.0.1:3000/api'
$s = (Invoke-RestMethod "$base/scenario").state
$a = $s.plan.assignments[0]
$body = @{
  revision = $s.revision
  epoch = $s.epoch
  claimId = [guid]::NewGuid().ToString()
  volunteerId = 'V1'
  bundleId = $a.bundleId
  shelterId = $a.shelterId
} | ConvertTo-Json
Invoke-RestMethod "$base/claims" -Method Post -ContentType 'application/json' -Body $body
(Invoke-RestMethod "$base/claims" -Method Post -ContentType 'application/json' -Body $body).replay
```

The second call returns the current record, including a terminal status if another operator already closed it. The same key with different details conflicts. A reset invalidates prior epochs. For a lost response, repeat the exact payload. For a stale revision, refresh and review the new assignment before making another decision.

## Errors

```json
{"error":{"code":"taken","message":"Bundle already taken"}}
```

400 means invalid input. 404 means missing record or route. 409 indicates a conflict such as taken, stale_revision, key_reuse, blocked, reset or a terminal claim. 503 indicates missing seed data or unavailable storage. 507 indicates the conservative demo size limit. HTTP infrastructure may return its own responses before Lambda, including for oversized requests.
