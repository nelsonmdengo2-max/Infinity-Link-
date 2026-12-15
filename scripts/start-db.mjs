// Infinity Link — embedded PostgreSQL 17 launcher (no root required).
// Idempotent: safe to run repeatedly. Data persists in ./data/pgdata.
import EmbeddedPostgres from "embedded-postgres";
import fs from "fs";
import path from "path";
import net from "net";

const DATA_DIR = path.join(process.cwd(), "data", "pgdata");
const PORT = 5432;
const DB_NAME = "infinity_link";
const USER = "infinity";
const PASSWORD = "infinity_local";

function portOpen(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: "127.0.0.1", port });
    s.once("connect", () => { s.end(); resolve(true); });
    s.once("error", () => resolve(false));
    s.setTimeout(1500, () => { s.destroy(); resolve(false); });
  });
}

async function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (await portOpen(PORT)) {
    console.log(`PostgreSQL already running on port ${PORT}`);
    return;
  }
  const initialized = fs.existsSync(path.join(DATA_DIR, "PG_VERSION"));
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
    onError: (m) => console.error("[pg]", m),
  });
  if (!initialized) {
    console.log("Initialising PostgreSQL data directory ...");
    await pg.initialise();
  }
  console.log("Starting PostgreSQL 17 ...");
  await pg.start();
  try {
    await pg.createDatabase(DB_NAME);
    console.log(`Database "${DB_NAME}" created.`);
  } catch {
    console.log(`Database "${DB_NAME}" already exists.`);
  }
  console.log(`PostgreSQL ready: postgresql://${USER}:${PASSWORD}@localhost:${PORT}/${DB_NAME}`);
  // Keep this launcher alive so the postgres child process persists.
  setInterval(() => {}, 1 << 30);
}

main().catch((e) => {
  console.error("Failed to start PostgreSQL:", e);
  process.exit(1);
});
