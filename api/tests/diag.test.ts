import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/lib/config";
import { newAgent, registerUser, resetDb } from "./helpers";

const RUN = "6f1c2c8e-3b1a-4d55-9a3e-0b7f1d2e4c5a";
let dir: string;

beforeEach(async () => {
  await resetDb();
  dir = await mkdtemp(join(tmpdir(), "diag-"));
  config.adminUsernames = ["diag_admin"];
  config.diagDir = dir;
});

afterEach(async () => {
  config.adminUsernames = [];
  config.diagDir = null;
  await rm(dir, { recursive: true, force: true });
});

describe("admin diagnostics (spec 002 §3)", () => {
  it("only admins may send; the user payload says who is admin", async () => {
    const agent = newAgent();
    const reg = await agent.post("/api/v1/auth/register").send({
      email: "plain@example.com",
      username: "plain_user",
      password: "password123",
    });
    expect(reg.body.user.admin).toBe(false);
    const res = await agent.post("/api/v1/diag").send({ run: RUN, rows: [{ kind: "start" }] });
    expect(res.status).toBe(403);
    expect(await newAgent().post("/api/v1/diag").send({ run: RUN, rows: [{ kind: "x" }] })).toHaveProperty(
      "status",
      401
    );
  });

  it("appends one JSON line per row, server fields winning", async () => {
    const agent = newAgent();
    await registerUser(agent, { username: "diag_admin" });
    expect((await agent.get("/api/v1/auth/me")).body.user.admin).toBe(true);
    const res = await agent.post("/api/v1/diag").send({
      run: RUN,
      rows: [
        { kind: "window", fps: 17.5, faceMean: 25.1, state: "ok", user: "spoofed" },
        { kind: "end", error: null },
      ],
    });
    expect(res.status).toBe(204);
    const file = join(dir, `${new Date().toISOString().slice(0, 10)}.jsonl`);
    const lines = (await readFile(file, "utf8")).trim().split("\n").map((l) => JSON.parse(l));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ kind: "window", fps: 17.5, user: "diag_admin", run: RUN });
    expect(lines[1].kind).toBe("end");
  });

  it("rejects nested values (flat numbers and short strings only)", async () => {
    const agent = newAgent();
    await registerUser(agent, { username: "diag_admin" });
    const res = await agent.post("/api/v1/diag").send({ run: RUN, rows: [{ landmarks: [1, 2, 3] }] });
    expect(res.status).toBe(400);
  });
});
