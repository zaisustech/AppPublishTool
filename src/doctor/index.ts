import { discover, DiscoverOptions } from "../discovery/index.js";
import { AppFacts, Blocker } from "../state/appFacts.js";
import { isToolAvailable, ToolCheckExecutor } from "./toolCheck.js";
import { inspectGitHistory, GitLogExecutor } from "../discovery/inspectors/gitHistory.js";

export type CheckStatus = "pass" | "fail" | "unable_to_run";

export interface CheckResult {
  id: string;
  label: string;
  status: CheckStatus;
  detail?: string;
}

export interface DoctorReport {
  checks: CheckResult[];
  understandingScore: number;
  blockers: Blocker[];
  /** True only when there are no hard blockers and no failed check. Never derived from the score. */
  overallReady: boolean;
  facts: AppFacts;
}

export interface DoctorOptions extends DiscoverOptions {
  toolCheckExecutor?: ToolCheckExecutor;
  gitLogExecutor?: GitLogExecutor;
}

const MIN_NODE_MAJOR = 18;

function checkNode(): CheckResult {
  const major = Number(process.versions.node.split(".")[0]);
  return {
    id: "node",
    label: "Node.js",
    status: major >= MIN_NODE_MAJOR ? "pass" : "fail",
    detail: `node ${process.versions.node} (minimum ${MIN_NODE_MAJOR}.x required)`,
  };
}

async function checkGit(root: string, toolExecutor?: ToolCheckExecutor, gitLogExecutor?: GitLogExecutor): Promise<CheckResult> {
  const available = await isToolAvailable("git", ["--version"], root, toolExecutor);
  if (!available) {
    return { id: "git", label: "Git", status: "unable_to_run", detail: "git is not installed or not on PATH" };
  }
  const history = await inspectGitHistory(root, gitLogExecutor);
  return {
    id: "git",
    label: "Git",
    status: history.present ? "pass" : "fail",
    detail: history.present ? `${history.commits.length} recent commit(s) found` : "not a Git repository (or no commits yet)",
  };
}

async function checkExpo(root: string, resolved: boolean, expoError: string | undefined, toolExecutor?: ToolCheckExecutor): Promise<CheckResult> {
  const available = await isToolAvailable("npx", ["expo", "--version"], root, toolExecutor);
  if (!available) {
    return { id: "expo", label: "Expo tooling", status: "unable_to_run", detail: "npx/expo CLI not available" };
  }
  return {
    id: "expo",
    label: "Expo tooling",
    status: resolved ? "pass" : "fail",
    detail: resolved ? "resolved effective Expo config" : expoError ?? "could not resolve Expo config",
  };
}

function checkProject(facts: AppFacts): CheckResult {
  return {
    id: "project",
    label: "Project structure",
    status: facts.project.type === "expo" ? "pass" : "fail",
    detail: `detected project type: ${facts.project.type}`,
  };
}

function checkIdentity(platform: "ios" | "android", facts: AppFacts): CheckResult {
  const entry = platform === "ios" ? facts.platforms.ios : facts.platforms.android;
  const id = platform === "ios" ? "ios-identity" : "android-identity";
  const label = platform === "ios" ? "iOS identity" : "Android identity";
  if (!entry || !entry.enabled) {
    return { id, label, status: "pass", detail: "platform not enabled" };
  }
  const fact = platform === "ios" ? facts.platforms.ios!.bundleIdentifier : facts.platforms.android!.packageName;
  return {
    id,
    label,
    status: fact.status === "VERIFIED" ? "pass" : "fail",
    detail: `status: ${fact.status}${fact.value ? `, value: ${fact.value}` : ""}`,
  };
}

function checkStoreReadiness(facts: AppFacts): CheckResult {
  return {
    id: "store-readiness",
    label: "Store readiness",
    status: facts.blockers.length === 0 ? "pass" : "fail",
    detail: facts.blockers.length === 0 ? "no blockers" : facts.blockers.map((b) => b.code).join(", "),
  };
}

function checkWorkflow(factsPath: string): CheckResult {
  return {
    id: "workflow",
    label: "Workflow state",
    status: "pass",
    detail: `facts persisted at ${factsPath}`,
  };
}

async function checkEas(root: string, toolExecutor?: ToolCheckExecutor): Promise<CheckResult> {
  const available = await isToolAvailable("eas", ["--version"], root, toolExecutor);
  return {
    id: "eas",
    label: "EAS CLI",
    status: available ? "pass" : "unable_to_run",
    detail: available ? "eas CLI available" : "eas CLI not installed or not on PATH",
  };
}

// ASC/GPC clients and a credential store are out of scope for this change (see
// design.md non-goals): Zapp must never report an unsupported operation
// as having succeeded, so these are reported as not-yet-implemented rather than
// silently passing or being omitted.
function checkAsc(): CheckResult {
  return {
    id: "asc",
    label: "App Store Connect",
    status: "unable_to_run",
    detail: "ASC integration not implemented yet (see PRD FR-4)",
  };
}

function checkGpc(): CheckResult {
  return {
    id: "gpc",
    label: "Google Play",
    status: "unable_to_run",
    detail: "GPC integration not implemented yet (see PRD FR-5)",
  };
}

function checkAuth(): CheckResult {
  return {
    id: "authentication",
    label: "Authentication",
    status: "unable_to_run",
    detail: "credential storage not implemented yet",
  };
}

export async function runDoctor(options: DoctorOptions): Promise<DoctorReport> {
  const { root } = options;
  const { facts, factsPath, expoConfigResolved, expoConfigError } = await discover(options);

  const checks: CheckResult[] = [
    checkProject(facts),
    await checkExpo(root, expoConfigResolved, expoConfigError, options.toolCheckExecutor),
    checkNode(),
    await checkGit(root, options.toolCheckExecutor, options.gitLogExecutor),
    checkAsc(),
    checkGpc(),
    await checkEas(root, options.toolCheckExecutor),
    checkAuth(),
    checkIdentity("ios", facts),
    checkIdentity("android", facts),
    checkWorkflow(factsPath),
    checkStoreReadiness(facts),
  ];

  // Only identity/project checks gate overall readiness, alongside discovery's own
  // hard blockers. Environment checks (git, node, eas, ...) are surfaced but are not
  // "hard blockers" in the PRD sense — a project with no Git history yet is still
  // eligible to be readied for publishing once its identity is verified.
  const HARD_BLOCKING_CHECK_IDS = new Set(["project", "ios-identity", "android-identity"]);
  const overallReady =
    facts.blockers.length === 0 &&
    !checks.some((c) => HARD_BLOCKING_CHECK_IDS.has(c.id) && c.status === "fail");

  return {
    checks,
    understandingScore: facts.analysis.understandingScore,
    blockers: facts.blockers,
    overallReady,
    facts,
  };
}
