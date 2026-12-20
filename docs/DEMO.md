# Recording script · 2 minutes 50 seconds

Use a freshly seeded local SAM run. Keep the terminal, browser and template ready. Confirm the storage label says DynamoDB Local before describing AWS execution. Use the real results on screen. All counts below refer to the original synthetic scenario.

**0:00–0:20 · Overview**

“Two volunteers can leave for the same blanket bundle while a shelter is still waiting. WarmChain coordinates pickups and keeps commitments visible when a depot closes. Here we have 288 donated items against requests for 358. All of this is synthetic.”

**0:20–0:48 · Allocation planner**

Select a centre and filter by blankets. Show a row under Allocation decisions.

“We reserve existing claims and deliveries first. The planner takes urgent requests first and compares the cost of eligible trips. A small preference for the last route reduces reshuffling. Bundles stay intact. Even after planning, there are shortages, including 12 items at high-priority shelters.”

**0:48–1:28 · Concurrency Lab**

Choose B-013 if still available. Click Run race once. Show the ten rows, the revision and the updated stock count. Retry the winning key.

“Ten distinct requests target the same physical bundle. Each includes the revision the volunteer saw. Here are the actual HTTP responses. The database only accepts a write against the current revision. Losing requests reload the scenario. Retrying the winning ID retrieves its claim without a second deduction.”

**1:28–2:05 · Disruption**

In Volunteers cancel the new winning claim so the next comparison starts with the original commitments. Open Allocation planner and close North Depot. Expand Inspect changes.

“North Depot has just closed. The plan withdraws its unclaimed stock. Asha's ten blankets for Pine Haven are blocked. The other viable commitments keep their destinations. Shortages increase, while estimated cost falls because fewer trips can run. A cheaper plan can leave more people waiting.”

**2:05–2:25 · Decision**

Show the blocked row in Volunteers. Cancel Asha's claim or reopen North Depot. Show the changed inventory and shortage numbers.

“An operator can release this reservation or restore pickup. WarmChain never changes a volunteer’s destination silently. Lowering a shelter request below committed stock also flags the excess.”

**2:25–2:50 · AWS evidence and close**

Show the running SAM terminal, the API event and table in template.yaml, then the conditional PutCommand in backend/services/dynamo.js. Return to the balance panel.

“Here SAM runs the API Gateway and Lambda path locally. The JavaScript SDK reads and conditionally updates DynamoDB Local. One scenario item keeps this small demonstration consistent. Authentication and field validation would come before operational use.”

If only the SQLite preview is running, disclose that explicitly. Record the AWS segment after verifying SAM and DynamoDB Local.
