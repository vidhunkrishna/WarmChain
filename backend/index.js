import { dynamo } from "./services/dynamo.js";
import { handle } from "./api.js";
const store = dynamo(process.env.DDB_ENDPOINT, process.env.TABLE_NAME);
export const handler = (event) => handle(event, store);
