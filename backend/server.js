import { createServer } from "node:http";
import { handle } from "./api.js";
import { readFile } from "node:fs/promises";
export function server(store, serveUI = false) {
  return createServer(async (req, res) => {
    const path = req.url.split("?")[0];
    if (
      serveUI &&
      req.method === "GET" &&
      (path === "/" || /^\/assets\/[\w-]+\.(css|js)$/.test(path))
    ) {
      try {
        const file = path === "/" ? "/index.html" : path;
        const bytes = await readFile(
          new URL("../frontend/dist" + file, import.meta.url),
        );
        res.writeHead(200, {
          "Content-Type":
            path === "/"
              ? "text/html; charset=utf-8"
              : path.endsWith(".css")
                ? "text/css"
                : "text/javascript",
        });
        res.end(bytes);
      } catch {
        res.writeHead(404);
        res.end("Missing UI. Run npm run build first.");
      }
      return;
    }
    let body = "";
    req.setEncoding("utf8");
    for await (const part of req) {
      body += part;
      if (body.length > 4096) {
        res.writeHead(413, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: { code: "too_large", message: "Payload too large" },
          }),
        );
        return;
      }
    }
    const response = await handle(
      {
        httpMethod: req.method,
        path: req.url.split("?")[0],
        body,
        headers: req.headers,
      },
      store,
    );
    res.writeHead(response.statusCode, response.headers);
    res.end(response.body);
  });
}
