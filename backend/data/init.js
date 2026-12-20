import {
  CreateTableCommand,
  waitUntilTableExists,
} from "@aws-sdk/client-dynamodb";
import { dynamo, hostEndpoint, localTable } from "../services/dynamo.js";
import { seed } from "./seed.js";
const store = dynamo(hostEndpoint, localTable);
try {
  await store.raw.send(
    new CreateTableCommand({
      TableName: localTable,
      BillingMode: "PAY_PER_REQUEST",
      AttributeDefinitions: [{ AttributeName: "pk", AttributeType: "S" }],
      KeySchema: [{ AttributeName: "pk", KeyType: "HASH" }],
    }),
  );
} catch (e) {
  if (e.name !== "ResourceInUseException") throw e;
}
await waitUntilTableExists(
  { client: store.raw, maxWaitTime: 60, minDelay: 1, maxDelay: 4 },
  { TableName: localTable },
);
console.log(
  (await store.write(seed(), 0))
    ? "Seeded WarmChainLocal"
    : "Existing scenario preserved",
);
store.raw.destroy();
