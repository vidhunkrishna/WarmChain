// Manual, cloud-only initializer. Refuse to overwrite a scenario.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { seed } from "./seed.js";

const [, , flag, TableName, region] = process.argv;
if (flag !== "--create-cloud-demo" || !TableName || !region)
  throw Error(
    "Supply --create-cloud-demo, the stack table name and the region",
  );
const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
const scenario = seed();
await client.send(
  new PutCommand({
    TableName,
    Item: { pk: "demo", revision: scenario.revision, scenario },
    ConditionExpression: "attribute_not_exists(pk)",
  }),
);
console.log("Created synthetic demo in", TableName);
