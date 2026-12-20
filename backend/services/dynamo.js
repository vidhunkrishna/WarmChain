import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";

export const hostEndpoint = "http://127.0.0.1:8000";
export const localTable = "WarmChainLocal";
export function dynamo(endpoint, TableName) {
  if (endpoint && ![hostEndpoint, "http://dynamodb:8000"].includes(endpoint))
    throw Error("Invalid local endpoint");
  if (
    !endpoint &&
    (!process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.AWS_SAM_LOCAL === "true")
  )
    throw Error("Missing local database endpoint");
  const raw = new DynamoDBClient(
    endpoint
      ? {
          endpoint,
          region: "us-east-1",
          credentials: {
            accessKeyId: "localonly",
            secretAccessKey: "localonly",
          },
        }
      : {},
  );
  const client = DynamoDBDocumentClient.from(raw);
  const Key = { pk: "demo" };
  return {
    name: endpoint ? "DynamoDB Local" : "Amazon DynamoDB",
    raw,
    async read() {
      const { Item } = await client.send(
        new GetCommand({ TableName, Key, ConsistentRead: true }),
      );
      return Item?.scenario;
    },
    async write(scenario, expected) {
      try {
        await client.send(
          new PutCommand({
            TableName,
            Item: { ...Key, revision: scenario.revision, scenario },
            ...(expected === 0
              ? { ConditionExpression: "attribute_not_exists(pk)" }
              : {
                  ConditionExpression: "#rev = :expected",
                  ExpressionAttributeNames: { "#rev": "revision" },
                  ExpressionAttributeValues: { ":expected": expected },
                }),
          }),
        );
        return true;
      } catch (e) {
        if (e.name === "ConditionalCheckFailedException") return false;
        throw e;
      }
    },
  };
}
