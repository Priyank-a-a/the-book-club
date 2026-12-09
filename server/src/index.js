import { createApp } from "./app.js";
import { connectDb } from "./db.js";
import { PORT } from "./config.js";
import { ensureSeeded } from "./seedLib.js";

async function main() {
  await connectDb();
  await ensureSeeded();
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`API listening on http://localhost:${PORT}`);
    console.log(`Health: http://localhost:${PORT}/api/health`);
  });
}

main().catch((err) => {
  console.error("Failed to start API:", err.message);
  process.exit(1);
});
