import { server } from "./server.js";
async function connect() {
  if (process.argv.includes("--sqlite")) {
    const { sqlite } = await import("./services/sqlite.js");
    return sqlite("warmchain.db");
  }
  const { dynamo, hostEndpoint, localTable } =
    await import("./services/dynamo.js");
  return dynamo(hostEndpoint, localTable);
}
const store = await connect();
const preview = process.argv.includes("--sqlite");
const port = Number(process.env.PORT || (preview ? 4173 : 3000));
server(store, preview).listen(port, "127.0.0.1", () =>
  console.log(
    store.name,
    "http://127.0.0.1:" + port + (preview ? "/" : "/api/health"),
  ),
);
