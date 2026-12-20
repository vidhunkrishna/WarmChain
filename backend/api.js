import { check, transact } from "./services/scenario.js";
const routes = [
  ["GET", /^\/api\/health$/, "health"],
  ["GET", /^\/api\/scenario$/, "scenario"],
  ["POST", /^\/api\/plans$/, "plan"],
  ["POST", /^\/api\/claims$/, "claim"],
  ["POST", /^\/api\/claims\/([\w-]+)\/cancel$/, "cancel"],
  ["POST", /^\/api\/claims\/([\w-]+)\/complete$/, "complete"],
  ["POST", /^\/api\/scenario\/reset$/, "reset"],
  ["PATCH", /^\/api\/centres\/([\w-]+)$/, "centre"],
  ["PATCH", /^\/api\/shelters\/([\w-]+)$/, "shelter"],
];
export async function handle(event, store) {
  const origin = event.headers?.origin || event.headers?.Origin;
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    Vary: "Origin",
  };
  if (
    ["http://localhost:5173", "http://127.0.0.1:5173", process.env.UI_ORIGIN]
      .filter(Boolean)
      .includes(origin)
  )
    headers["Access-Control-Allow-Origin"] = origin;
  const respond = (statusCode, payload) => ({
    statusCode,
    headers,
    body: payload ? JSON.stringify(payload) : "",
  });
  try {
    const method = event.httpMethod,
      path = event.path;
    if (method === "OPTIONS") return respond(204);
    const route = routes.find(([m, p]) => p.test(path) && m === method);
    check(route, "Route not found", 404, "not_found");
    const [, regex, action] = route;
    if (method === "GET") {
      const state = await store.read();
      check(state, "Run the database seed first", 503, "unseeded");
      return respond(
        200,
        action === "health"
          ? { ok: true, storage: store.name, revision: state.revision }
          : { state, storage: store.name },
      );
    }
    let body;
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, "base64").toString()
      : event.body;
    check(
      typeof raw === "string" && raw.length <= 4096,
      "Expected small JSON body",
    );
    try {
      body = JSON.parse(raw);
    } catch {
      check(false, "Malformed JSON");
    }
    check(
      body && typeof body === "object" && !Array.isArray(body),
      "Expected JSON object",
    );
    const result = await transact(store, action, path.match(regex)[1], body);
    return respond(action === "claim" && !result.replay ? 201 : 200, {
      ...result,
      storage: store.name,
    });
  } catch (e) {
    if (!e.status) console.error("Backend failure", e.name);
    return respond(e.status || 503, {
      error: {
        code: e.status ? e.code : "storage_error",
        message: e.status
          ? e.message
          : "Storage unavailable. Check the database and seed.",
      },
    });
  }
}
