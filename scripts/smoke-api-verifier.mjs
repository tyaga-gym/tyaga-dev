import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ecoDir = path.resolve(here, "../..");
const shimBin = path.join(ecoDir, "tyaga-verified-core", "bin", "tyaga-verifier-shim");
const workerBin = path.join(
  ecoDir,
  "tyaga-verified-core",
  "worker",
  "target",
  "release",
  "tyaga-verifier-worker",
);

for (const bin of [shimBin, workerBin]) {
  if (!fs.existsSync(bin)) {
    throw new Error(`Missing built binary: ${bin}. Run 'make verify-diff' first.`);
  }
}

const { VerifierClient, toVerifyPayload, VERIFIER_ENGINE } = await import(
  path.join(ecoDir, "tyaga-api", "server", "verifier.ts")
);
const { BiomechanicalVerifier } = await import(
  path.join(ecoDir, "tyaga-core", "src", "domain", "BiomechanicalVerifier.ts")
);
const { KinematicMuscleSolver } = await import(
  path.join(ecoDir, "tyaga-core", "src", "domain", "KinematicMuscleSolver.ts")
);
const { SEED_KINEMATICS_74 } = await import(
  path.join(ecoDir, "tyaga-core", "src", "domain", "KinematicSeed74.ts")
);

async function getFreePort() {
  return await new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (!addr || typeof addr === "string") {
        srv.close(() => reject(new Error("Failed to allocate ephemeral port")));
        return;
      }
      srv.close((err) => (err ? reject(err) : resolve(addr.port)));
    });
  });
}

async function waitForHealth(url, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/healthz`, { signal: AbortSignal.timeout(500) });
      if (res.ok) return await res.json();
    } catch {
      // Wait for child startup
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${url}/healthz`);
}

const port = await getFreePort();
const baseUrl = `http://127.0.0.1:${port}`;
const child = spawn(shimBin, [], {
  env: { ...process.env, PORT: String(port), VERIFIER_WORKER_BIN: workerBin },
  stdio: ["ignore", "pipe", "pipe"],
});

let stderrBuf = "";
child.stderr.on("data", (chunk) => {
  stderrBuf += chunk.toString("utf8");
});

const solver = new KinematicMuscleSolver();
const verifier = new BiomechanicalVerifier();

const warnings = [];
const origWarn = console.warn;
console.warn = (...args) => {
  warnings.push(args.join(" "));
};

try {
  const health = await waitForHealth(baseUrl);
  assert.equal(health.engine, VERIFIER_ENGINE, "Unexpected health engine");
  assert.match(health.binarySha256, /^[0-9a-f]{64}$/, "Expected 64-hex binarySha256");

  const client = new VerifierClient(baseUrl, "shadow", 2000);
  let checked = 0;
  let skipped = 0;

  for (const [id, descriptor] of Object.entries(SEED_KINEMATICS_74)) {
    const rawOutput = solver.solveKinematics(descriptor);
    const { correctedResult } = verifier.verifyAndCorrect(descriptor, rawOutput);
    const payload = toVerifyPayload(descriptor, rawOutput);
    if (!payload) {
      skipped++;
      continue;
    }
    const direct = await client.verify(payload);
    assert.ok(direct, `Expected VerifierClient.verify to succeed for ${id}`);
    assert.equal(direct.engine, VERIFIER_ENGINE);
    assert.equal(direct.wireProtocolVersion, "v1");
    assert.equal(direct.binarySha256, health.binarySha256);

    await client.compareShadow(descriptor, rawOutput, correctedResult);
    checked++;
  }

  assert.ok(checked >= 50, `Expected >=50 real catalog exercises verified, got ${checked}`);
  assert.equal(warnings.length, 0, `Unexpected shadow warnings/diffs: ${warnings.join(" | ")}`);

  console.log(
    `OK smoke-api-verifier: engine=${health.engine} sha256=${health.binarySha256} checked=${checked} skipped=${skipped} diffs=0`,
  );
} catch (err) {
  if (stderrBuf.trim()) {
    console.error("Shim stderr:", stderrBuf.trim());
  }
  throw err;
} finally {
  console.warn = origWarn;
  child.kill("SIGTERM");
  await new Promise((resolve) => {
    const t = setTimeout(() => {
      child.kill("SIGKILL");
      resolve();
    }, 2000);
    child.once("exit", () => {
      clearTimeout(t);
      resolve();
    });
  });
}
