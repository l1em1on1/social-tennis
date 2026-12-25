import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { fetchRetryingReads } from "../../src/lib/api/retry-reads";

/** Asks a server that answers its nth request with the nth status, or hangs up on "none"; the last one repeats. */
async function ask(method: string, answers: (number | "none")[]): Promise<{ outcome: number | "failed"; asked: number }> {
  let asked = 0;
  /** Gives the next answer in line, or hangs up. */
  const answer: RequestListener = (_, response) => {
    const next = answers[Math.min(asked, answers.length - 1)];
    asked++;
    if (next === "none") response.destroy();
    else response.writeHead(next).end();
  };
  const server = createServer(answer).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const outcome = await fetchRetryingReads(new Request(`http://127.0.0.1:${port}/players`, { method })).then(
      (response) => response.status,
      () => "failed" as const,
    );
    return { outcome, asked };
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test("a read that fails while the API wakes is asked again", async () => {
  expect(await ask("GET", ["none", 503, 200])).toEqual({ outcome: 200, asked: 3 });
  expect(await ask("GET", [500, 200])).toEqual({ outcome: 200, asked: 2 });
});

test("a read that keeps failing ends with the failure", async () => {
  expect(await ask("GET", [500])).toEqual({ outcome: 500, asked: 4 });
  expect(await ask("GET", ["none"])).toEqual({ outcome: "failed", asked: 4 });
});

test("an answer that isn't a failure of the moment is kept", async () => {
  for (const status of [200, 401, 403, 404, 409]) {
    expect(await ask("GET", [status, 200])).toEqual({ outcome: status, asked: 1 });
  }
});

test("a write is sent once, whatever comes back", async () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    expect(await ask(method, [503, 200])).toEqual({ outcome: 503, asked: 1 });
    expect(await ask(method, ["none", 200])).toEqual({ outcome: "failed", asked: 1 });
  }
});
