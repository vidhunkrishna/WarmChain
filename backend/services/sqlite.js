// Explicit offline test harness. Lambda never imports this module.
import { DatabaseSync } from "node:sqlite";
import { seed } from "../data/seed.js";
export function sqlite(file) {
  const db = new DatabaseSync(file);
  db.exec(
    "PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS demo (id INTEGER PRIMARY KEY, revision INTEGER, scenario TEXT)",
  );
  db.prepare("INSERT OR IGNORE INTO demo VALUES (1,1,?)").run(
    JSON.stringify(seed()),
  );
  return {
    name: "SQLite preview",
    close: () => db.close(),
    async read() {
      return JSON.parse(
        db.prepare("SELECT scenario FROM demo WHERE id=1").get().scenario,
      );
    },
    async write(s, expected) {
      return (
        db
          .prepare(
            "UPDATE demo SET revision=?, scenario=? WHERE id=1 AND revision=?",
          )
          .run(s.revision, JSON.stringify(s), expected).changes === 1
      );
    },
  };
}
