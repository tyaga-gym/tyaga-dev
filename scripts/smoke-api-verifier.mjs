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

const {
  VerifierClient,
  toVerifyPayload,
  toVerifyV2Payload,
  VERIFIER_ENGINE,
  VERIFIER_ENGINE_V2,
} = await import(path.join(ecoDir, "tyaga-api", "server", "verifier.ts"));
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

function buildAll15InvariantSmokeCases(solver) {
  const baseDesc = SEED_KINEMATICS_74.bench;
  const baseRaw = solver.solveKinematics(baseDesc);
  return [
    // INV-01 unknown muscle + INV-14 SFR bounds
    {
      name: "inv01-inv14",
      descriptor: baseDesc,
      raw: {
        ...baseRaw,
        sfrBase: 12.5,
        sfrLongLevers: 13.0,
        muscles: {
          ...baseRaw.muscles,
          "unknown-hallucinated-head": { role: "assistant", weight: 0.5, score: 0.6 },
        },
      },
    },
    // INV-02 antagonist conflict
    {
      name: "inv02-antagonist",
      descriptor: { ...baseDesc, actions: { elbow_flexion: 0.8, elbow_extension: 0.8 } },
      raw: baseRaw,
    },
    // INV-03 empty kinematics + INV-11 impossible angles
    {
      name: "inv03-inv11",
      descriptor: {
        ...baseDesc,
        actions: { shoulder_horizontal_adduction: 0.3 },
        geometry: { ...baseDesc.geometry, benchAngleDeg: -35 },
      },
      raw: baseRaw,
    },
    // INV-04 Lombard's paradox
    {
      name: "inv04-rf",
      descriptor: { ...baseDesc, actions: { hip_extension: 0.5, knee_extension: 0.8 } },
      raw: {
        ...baseRaw,
        regions: { quads_rectus_femoris: 1.0 },
        muscles: {
          "quadriceps-vasti": { role: "primary", weight: 1.0, score: 0.9 },
          "rectus-femoris": { role: "primary", weight: 1.0, score: 0.85 },
        },
      },
    },
    // INV-05 gastroc active insufficiency
    {
      name: "inv05-gastroc",
      descriptor: {
        ...baseDesc,
        actions: { ankle_plantarflexion: 0.9 },
        geometry: { ...baseDesc.geometry, kneeFlexionDeg: 90 },
      },
      raw: {
        ...baseRaw,
        regions: { calves_gastroc: 1.0 },
        muscles: {
          gastrocnemius: { role: "primary", weight: 1.0, score: 0.9 },
        },
      },
    },
    // INV-06 seated hamstring stretch
    {
      name: "inv06-ham",
      descriptor: {
        ...baseDesc,
        actions: { knee_flexion: 0.9 },
        geometry: { ...baseDesc.geometry, hipFlexionDeg: 85 },
        profile: { ...baseDesc.profile, rom: "full" },
      },
      raw: { ...baseRaw, stretchScore: 1 },
    },
    // INV-07 overhead triceps long head
    {
      name: "inv07-triceps",
      descriptor: {
        ...baseDesc,
        actions: { elbow_extension: 0.9 },
        geometry: { ...baseDesc.geometry, shoulderFlexionDeg: 110 },
      },
      raw: { ...baseRaw, regions: { triceps_long_head: 0.5 } },
    },
    // INV-08 erector spinae + INV-09 axial floor
    {
      name: "inv08-inv09",
      descriptor: {
        ...baseDesc,
        actions: { hip_extension: 0.9 },
        geometry: { ...baseDesc.geometry, torsoAngleDeg: 35 },
        profile: { ...baseDesc.profile, supportType: "free_standing", implement: "barbell" },
      },
      raw: {
        ...baseRaw,
        axialLoadMultiplier: 0.5,
        muscles: { "gluteus-maximus": { role: "primary", weight: 1.0, score: 0.9 } },
      },
    },
    // INV-10 supported axial cap
    {
      name: "inv10-cap",
      descriptor: {
        ...baseDesc,
        profile: { ...baseDesc.profile, supportType: "machine_guided" },
      },
      raw: { ...baseRaw, axialLoadMultiplier: 1.0 },
    },
    // INV-12 quantization + INV-13 role mismatch + INV-15 no primary
    {
      name: "inv12-inv13-inv15",
      descriptor: baseDesc,
      raw: {
        ...baseRaw,
        muscles: {
          "biceps-brachii": { role: "assistant", weight: 0.33, score: 0.85 },
        },
      },
    },
  ];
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
  assert.deepEqual(health.protocols, ["v1", "v2"], "Expected v1 and v2 protocols in healthz");
  assert.match(health.binarySha256, /^[0-9a-f]{64}$/, "Expected 64-hex binarySha256");
  assert.ok(health.poolSize >= 1, "Expected poolSize >= 1");

  const client = new VerifierClient(baseUrl, "shadow", 2000);
  const catalogEntries = Object.entries(SEED_KINEMATICS_74);
  let checkedV1 = 0;
  let checkedV2 = 0;
  let skippedV1 = 0;

  for (const [id, descriptor] of catalogEntries) {
    const rawOutput = solver.solveKinematics(descriptor);
    const verification = verifier.verifyAndCorrect(descriptor, rawOutput);
    const { correctedResult } = verification;

    const payloadV1 = toVerifyPayload(descriptor, rawOutput);
    if (payloadV1) {
      const directV1 = await client.verify(payloadV1);
      assert.ok(directV1, `Expected VerifierClient.verify (v1) to succeed for ${id}`);
      assert.equal(directV1.engine, VERIFIER_ENGINE);
      assert.equal(directV1.wireProtocolVersion, "v1");
      assert.equal(directV1.binarySha256, health.binarySha256);
      checkedV1++;
    } else {
      skippedV1++;
    }

    const payloadV2 = toVerifyV2Payload(descriptor, rawOutput);
    assert.ok(payloadV2, `Expected toVerifyV2Payload to succeed for catalog exercise ${id}`);
    const directV2 = await client.verifyV2(payloadV2);
    assert.ok(directV2, `Expected VerifierClient.verifyV2 to succeed for ${id}`);
    assert.equal(directV2.engine, VERIFIER_ENGINE_V2);
    assert.equal(directV2.wireProtocolVersion, "v2");
    assert.equal(directV2.binarySha256, health.binarySha256);
    assert.equal(directV2.passed, verification.passed, `v2 passed mismatch for ${id}`);
    assert.equal(directV2.status, verification.status, `v2 status mismatch for ${id}`);

    await client.compareShadow(descriptor, rawOutput, correctedResult);
    checkedV2++;
  }

  assert.equal(
    checkedV2,
    catalogEntries.length,
    `Expected all ${catalogEntries.length} catalog exercises verified via v2, got ${checkedV2}`,
  );
  assert.ok(checkedV1 >= 50, `Expected >=50 real catalog exercises verified via v1, got ${checkedV1}`);

  // Also verify real BiomechanicalVerifier vs Rust worker across all 15 invariant triggers.
  const observedInvariants = new Set();
  for (const tc of buildAll15InvariantSmokeCases(solver)) {
    const verification = verifier.verifyAndCorrect(tc.descriptor, tc.raw);
    const payloadV2 = toVerifyV2Payload(tc.descriptor, tc.raw);
    assert.ok(payloadV2, `Expected payloadV2 for ${tc.name}`);
    const res = await client.verifyV2(payloadV2);
    assert.ok(res, `Expected verifyV2 response for ${tc.name}`);
    for (const code of res.violationCodes) observedInvariants.add(code);
    await client.compareShadow(tc.descriptor, tc.raw, verification.correctedResult);
  }
  assert.equal(
    observedInvariants.size,
    15,
    `Expected all 15 invariants triggered across smoke cases, got ${observedInvariants.size}: ${[...observedInvariants].sort().join(",")}`,
  );

  assert.equal(warnings.length, 0, `Unexpected shadow warnings/diffs: ${warnings.join(" | ")}`);

  const afterHealth = await waitForHealth(baseUrl);
  assert.ok(
    afterHealth.workerSpawns >= 1 && afterHealth.workerSpawns <= afterHealth.poolSize,
    `Expected persistent worker pool reuse: workerSpawns=${afterHealth.workerSpawns}, poolSize=${afterHealth.poolSize}`,
  );

  console.log(
    `OK smoke-api-verifier: engine=${health.engine}/${VERIFIER_ENGINE_V2} sha256=${health.binarySha256} catalogV1=${checkedV1} catalogV2=${checkedV2} skippedV1=${skippedV1} invariants=${observedInvariants.size}/15 workerSpawns=${afterHealth.workerSpawns}/${afterHealth.poolSize} diffs=0`,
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
