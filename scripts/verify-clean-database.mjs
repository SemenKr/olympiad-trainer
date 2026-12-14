import { verifyCleanDatabase } from "./clean-database.mjs";

try {
  if (
    process.argv.includes("--receipt") &&
    !process.env.RELEASE_SMOKE_SESSION_ID
  )
    throw new Error("Missing synthetic receipt");
  const count = await verifyCleanDatabase(process.env);
  console.log("Clean database verified, migration count", count);
} catch {
  console.error("Clean database verification failed");
  process.exitCode = 1;
}
