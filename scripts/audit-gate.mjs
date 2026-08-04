import { execSync } from "node:child_process";

// Advisories reviewed and confirmed not exploitable for how this app actually
// uses the affected package. Each entry needs a reason and, where relevant, a
// condition for when to revisit — plain `npm audit` has no per-advisory
// allowlist, so this script fills that gap without silencing the whole gate.
const ALLOWLIST = [
  {
    ghsa: "GHSA-qwww-vcr4-c8h2",
    reason:
      "React Router RSC Mode CSRF bypass — only affects apps using React Router's unstable " +
      "RSC APIs. This app is a plain client-side SPA (BrowserRouter/Routes/Route), no RSC. " +
      "Fixed upstream in react-router 8.3.0, which requires React 19.2.7+ (not yet planned). " +
      "Revisit when upgrading to React Router v8.",
  },
];

const FAIL_SEVERITIES = new Set(["high", "critical"]);

let raw;
try {
  raw = execSync("npm audit --omit=dev --json", { encoding: "utf8" });
} catch (err) {
  // npm audit exits non-zero when it finds vulnerabilities — expected. The
  // JSON report is still on stdout in that case.
  raw = err.stdout?.toString();
  if (!raw) {
    console.error("npm audit failed to produce a report:");
    console.error(err.stderr?.toString() || err.message);
    process.exit(1);
  }
}

const report = JSON.parse(raw);
const vulnerabilities = report.vulnerabilities || {};

const allowlistedIds = new Set(ALLOWLIST.map((a) => a.ghsa));
const seenAllowlisted = new Set();
const blocking = [];

for (const [pkgName, vuln] of Object.entries(vulnerabilities)) {
  for (const via of vuln.via) {
    if (typeof via === "string") continue; // references another package's own finding, not a new advisory
    const severity = via.severity || vuln.severity;
    if (!FAIL_SEVERITIES.has(severity)) continue;

    const ghsa = via.url?.match(/advisories\/(GHSA-[a-z0-9-]+)/i)?.[1];
    if (ghsa && allowlistedIds.has(ghsa)) {
      seenAllowlisted.add(ghsa);
      continue;
    }
    blocking.push({ pkgName, severity, title: via.title, url: via.url });
  }
}

if (seenAllowlisted.size > 0) {
  console.log("Suppressed known/reviewed findings:");
  for (const entry of ALLOWLIST) {
    if (seenAllowlisted.has(entry.ghsa)) console.log(`  - ${entry.ghsa}: ${entry.reason}`);
  }
}

const staleAllowlist = [...allowlistedIds].filter((id) => !seenAllowlisted.has(id));
if (staleAllowlist.length > 0) {
  console.log(`Note: allowlist entries no longer present in audit output (safe to remove): ${staleAllowlist.join(", ")}`);
}

if (blocking.length > 0) {
  console.error(`\n${blocking.length} unreviewed high/critical advisor${blocking.length === 1 ? "y" : "ies"} found:`);
  for (const b of blocking) {
    console.error(`  - [${b.severity}] ${b.pkgName}: ${b.title} (${b.url})`);
  }
  console.error(
    "\nEither upgrade the affected package, or if it doesn't apply to how the app actually " +
    "uses it, add it to ALLOWLIST in scripts/audit-gate.mjs with a documented reason."
  );
  process.exit(1);
}

console.log("Audit gate passed — no unreviewed high/critical vulnerabilities.");
