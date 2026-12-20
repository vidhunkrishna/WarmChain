# WarmChain

**Winter relief coordination for volunteer teams** · [WeMakeDevs × AWS Winter Hacks](https://www.wemakedevs.org/aws/winter)

A volunteer needs to know whether a pickup is still theirs. A coordinator needs to see which shelters will go short if a depot closes. WarmChain assigns indivisible bundles, protects claims against concurrent updates and replans around existing promises.

This is an **unauthenticated synthetic demonstration**. All locations, volunteers, requests, costs and outcomes are fictional. Keep it local. Never enter real beneficiary information.

## Try the packaged preview

From the extracted project root with Node.js 22.19 or later in the 22.x line, run the following in PowerShell.

```powershell
npm.cmd run preview
```

Open [127.0.0.1:4173](http://127.0.0.1:4173). The distributed ZIP contains the compiled UI. A source-only checkout needs `npm.cmd ci --prefix frontend` and `npm.cmd run build` first. Rebuild after editing the UI. An experimental Node SQLite warning is expected on Node 22.

Preview mode serves the production React build and local HTTP API in one process. It uses a separate persistent `warmchain.db` in the project root. It shares the exact HTTP, planning and mutation code with Lambda, with SQL revision checks in place of DynamoDB conditional writes. Its label is **SQLite preview**. It does not exercise AWS. The AWS path below is the primary hackathon setup.

## Run the AWS stack locally on Windows

Install [Node 22](https://nodejs.org/), [Docker Desktop](https://www.docker.com/products/docker-desktop/) with Linux containers and [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html). Open Docker Desktop and wait for its engine. First installation needs network access for npm, Docker images and the local Lambda runtime. No AWS account, AWS CLI profile or paid resources are required.

**Terminal 1** · from the project root

```powershell
node --version
sam --version
docker info
npm.cmd run setup
docker compose up -d
docker compose logs dynamodb
npm.cmd run seed
sam build
npm.cmd run sam
```

Wait for DynamoDB Local to initialize on port 8000 before seeding. If it was still starting, rerun the seed. The script creates the local table and inserts only when the scenario does not exist. It never wipes your changes. Rebuild with `sam build` after backend changes when using build artifacts.

**Terminal 2** · in the same directory

```powershell
Invoke-RestMethod http://127.0.0.1:3000/api/health
npm.cmd run dev
```

Check that health reports **DynamoDB Local**. Open [127.0.0.1:5173](http://127.0.0.1:5173). Vite proxies /api to SAM on port 3000. The default API command never switches to SQLite on failure. For quicker debugging with the same DynamoDB Local table, stop SAM and use `npm.cmd run api` on port 3000. That mode skips the Lambda emulator.

**Terminal 3** · optional real database race

```powershell
npm.cmd run test:live
```

This requires a free assignment and an otherwise idle local demo. It refuses a storage label other than DynamoDB Local. It races ten HTTP requests, verifies the persisted winner, retries the same ID, checks stale writes, then cancels the winning claim. The cancellation restores inventory and leaves an audit record. An interrupted test may leave a claim. Check Volunteers. The test never resets the demo.

To stop, use Ctrl+C in the foreground terminals and `docker compose down`. The named volume survives. The sidebar reset asks for confirmation, clears the selected demo history and advances its revision and epoch.

### Networking and troubleshooting

- Compose creates the bridge network **warmchain-local**. The host seed script connects only to 127.0.0.1:8000. SAM runs with `--docker-network warmchain-local --env-vars env.local.json` so the Lambda container resolves the service **dynamodb** on port 8000. Loopback inside Lambda points at its own container.
- SAM local does not create the table. Both processes use **WarmChainLocal**, shared database mode, us-east-1 and explicit dummy keys only for the two local SDK endpoints. The SAM runtime refuses to start without a local endpoint when running under SAM Local. Never put real credentials in this project.
- A missing Docker named pipe means the engine is unavailable. Start Docker Desktop and verify `docker info`. For 503 errors check the container logs, rerun seed and ensure the local env file is passed. For npm ENOTFOUND check registry access. Keep ports 3000, 5173 and 8000 free.
- [SAM local start-api reference](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-cli-command-reference-sam-local-start-api.html) · [DynamoDB Local setup](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DynamoDBLocal.DownloadingAndRunning.html)

## Architecture

```mermaid
flowchart TD
  UI["React, Vite, Tailwind and SVG"] -->|HTTP| SAM["API Gateway and Lambda via SAM"]
  SAM --> API["Validation and revision checks"]
  API --> Planner["Pure JavaScript planner"]
  API --> SDK["AWS SDK v3"]
  SDK --> DB["DynamoDB Local or DynamoDB"]
  UI -->|Preview only| HTTP["Node HTTP"]
  HTTP --> API
  API -->|Preview only| SQL["SQLite"]
```

- **frontend/src** renders the overview, centre inventory, shelter editor, planner, volunteer trips, race lab and technical details. The flow diagram and coverage bars use native SVG and CSS. No map service or AI API is called.
- **backend/services/planner.js** is a pure function. **scenario.js** validates and transitions a snapshot. **api.js** is shared between **index.js** for Lambda and **server.js** for local Node HTTP. **dynamo.js** handles the SDK calls.
- **template.yaml** defines the API using the SAM REST API resource, a Node 22 Lambda and an on-demand table. The execution role has table-specific GetItem and PutItem permissions. See the [REST contract and PowerShell example](docs/API.md).

### Data and transaction boundary

One DynamoDB item uses the string partition key `pk = demo`, a numeric `revision` and a `scenario` map. The map contains the same revision, reset epoch, centres and eligible trip prices, requests, volunteers, uniquely identified bundles, claim history, derived plan, last comparison and up to 20 recent events. All 36 bundles are traceable across three centres and five shelters. Six fictional volunteers can claim either blankets or jackets.

Every mutation reads with ConsistentRead, validates the supplied revision and computes the complete replacement in memory. The conditional write requires the stored revision to equal the version read. Seeding requires attribute_not_exists(pk). No separate assignment or counter write can be left half-applied.

A claim ID is the idempotency key within its epoch. A matching retry returns the existing record without another write, even after completion or cancellation. A different payload on the same ID conflicts. Before accepting a new claim the service checks bundle ownership, active centre, eligible route, current assignment and remaining demand for that item. A conditional loser reloads and checks again. A taken bundle returns 409. Unrelated concurrent edits make an old request stale and require review. No stale plan is silently reapplied.

### Planning and interpretation

1. Reserve delivered and claimed bundles. Track blocked commitments and keep their demand reserved until an operator cancels or reopens the route. Count blocked quantities as uncovered where demand remains. Report excess commitments and delivered surplus separately.
2. Sort shelter and item pairs by urgency, largest unreserved quantity, shelter ID and fixed item order. Consider unclaimed matching bundles at active centres with a listed connection.
3. Rank by fixed trip cost less a ₹15 preference for keeping the prior assignment. Resolve ties by larger bundle then ID. Use a whole bundle only if it fits. The preference affects ranking alone. The displayed cost sums undiscounted planned and viable claimed trips.
4. Compare the old and new destinations, preserved viable claims, costs and shortages. Regeneration and each accepted edit save a new revision.

This deterministic greedy heuristic can strand small gaps or use scarce routes too early. It cannot guarantee minimum cost, fairness or maximum coverage. The model assumes one trip per bundle. It omits travel times, capacity, weather feeds and split deliveries.

**Inventory** equals available + unavailable + claimed + delivered. Planned stock is a subset of available stock. **Outstanding** is demand still undelivered. **Unmet** is what remains after viable commitments and assignments. Coverage caps each shelter and item independently.

## Verification

```powershell
npm.cmd test
npm.cmd run test:integration
npm.cmd run build
npm.cmd run test:ui
npm.cmd ci --prefix qa --ignore-scripts
npm.cmd run test:dom
docker compose config --quiet
```

Tests run against this build on Node 22.19.0 on Windows.

| Check | Observed result |
| --- | --- |
| Node test suite | 16 passed, including ten overlapping conditional attempts and 100 disruption steps |
| HTTP integration with a temporary SQLite file | One 201 and nine 409 responses for B-013. Retry, stale plan, cancellation, disruption, completion and balance checks passed |
| Vite production build | Passed |
| HTTP assets and React rendering | All seven screens rendered before and after closure with zero React console errors |
| Compiled UI with jsdom and the actual local HTTP API | Passed navigation, planning, shelter edit, reset, closure, reopening, race, retry, cancel, claim, complete and graph filters |
| Docker Compose configuration | Parsed successfully |
| SAM build, DynamoDB Local and AWS SDK runtime | Unverified. SAM CLI was missing, Docker's engine was unavailable and the registry could not be reached to download the SDK |
| Interactive browser and visual review | Unverified. The browser could not reach the local ports |
| AWS deployment | Never attempted |

The DOM test uses an isolated development dependency under qa. It exercises client events without a graphical browser. The live test is separate. Use it to verify AWS behavior before recording.

## Demo walkthrough

Use [the 2 minute 50 second script](docs/DEMO.md). Starting from the seed, the 288 items include 246 available, 28 claimed and 14 delivered. Against 358 requested items the plan leaves 70 unmet, 12 at high urgency. Inspect a route, race one bundle and retry the winning key. Cancel that new claim. Close North Depot and show the blocked commitment. On a fresh seed, closure alone changes 21 assignments, blocks 10 items and raises unmet demand to 158. Restore the centre or cancel the blocked claim. Reduce Pine Haven blankets to 2 to show an excess of 8 while Asha's original claim is active.

## Optional cloud path

Only proceed after explicit account, cost and deployment approval. This demo has no authentication. Add an API authorizer and restrict access before exposing it. Review IAM, costs, logging, reset access and data retention. Configure a separate cloud AWS profile outside this project. The local env file is for SAM local only.

```powershell
sam validate --lint
sam build
sam deploy --guided
```

Review the proposed changeset before confirmation. Choose your approved region. Note the Table and ApiUrl outputs. Initialize the new table once with the following manual cloud-only command after replacing the placeholders.

```powershell
node backend/data/cloud-seed.js --create-cloud-demo YOUR_TABLE_NAME YOUR_REGION
$env:VITE_API_URL = 'YOUR_API_URL_INCLUDING_STAGE_WITHOUT_TRAILING_SLASH'
npm.cmd run dev
```

The Lambda uses its IAM role with no local endpoint. For a hosted frontend, update UI_ORIGIN to its exact origin and rebuild the UI with the same API setting. The template provisions the backend only. Review and remove temporary cloud resources after the demo to avoid ongoing costs.

## Limits and development disclosure

This single-item design serializes unrelated updates, retains claim history until reset and is limited by DynamoDB item size. The service stops accepting oversized snapshots at 320,000 serialized bytes. Larger deployments would need partitioned records and transactions. The demo lacks access control, independent audit retention, operator verification and field testing. Never use it to dispatch real aid.

OpenAI Codex assisted with design, implementation, debugging, tests and documentation. WarmChain makes no runtime AI requests. Third-party notices for the packaged build are in [THIRD_PARTY.txt](docs/THIRD_PARTY.txt).
