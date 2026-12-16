import { Client } from "pg";

/**
 * Runs one statement on the real API's database, on a connection of its own, and returns how many rows it changed.
 * Only for what no API call can do (docs/architecture.md, "the testing seam"): the app has no test-only endpoint.
 */
export async function inTheDatabase(sql: string, values: unknown[]): Promise<number> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(sql, values)).rowCount ?? 0;
  } finally {
    await client.end();
  }
}
