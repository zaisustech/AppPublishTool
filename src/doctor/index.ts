import { discover, DiscoverOptions } from "../discovery/index.js";
import { AppFacts, Blocker } from "../state/appFacts.js";
import { isToolAvailable, ToolCheckExecutor } from "./toolCheck.js";
import { inspectGitHistory, GitLogExecutor } from "../discovery/inspectors/gitHistory.js";
import { checkAscToolAvailable, checkAscAuth } from "../integrations/asc/index.js";
import { checkGpcToolAvailable, checkGpcAuth } from "../integrations/gpc/index.js";
import { checkEasAuth } from "../integrations/eas/index.js";
import { getAndroidServiceAccountPath } from "../credentials/store.js";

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

async function checkAsc(toolExecutor?: ToolCheckExecutor): Promise<CheckResult> {
  // Non-macOS: ASC cannot run at all
  if (process.platform !== "darwin") {
    return {
      id: "asc",
      label: "App Store Connect",
      status: "unable_to_run",
      detail: "asc requires macOS (Swift, macOS 13+)",
    };
  }

  const toolResult = await checkAscToolAvailable(
    toolExecutor
      ? (cmd, args, opts) => toolExecutor(cmd, args, opts.cwd ?? process.cwd())
      : undefined
  );

  if (!toolResult.available) {
    return {
      id: "asc",
      label: "App Store Connect",
      status: "unable_to_run",
      detail: toolResult.reason ?? "asc CLI not available",
    };
  }

  const authResult = await checkAscAuth(
    toolExecutor
      ? (cmd, args, opts) => toolExecutor(cmd, args, opts.cwd ?? process.cwd())
      : undefined
  );

  return {
    id: "asc",
    label: "App Store Connect",
    status: authResult.authenticated ? "pass" : "fail",
    detail: authResult.detail,
  };
}

async function checkGpc(facts: AppFacts, toolExecutor?: ToolCheckExecutor): Promise<CheckResult> {
  const toolResult = await checkGpcToolAvailable(
    toolExecutor
      ? (cmd, args, opts) => toolExecutor(cmd, args, opts.cwd ?? process.cwd())
      : undefined
  );

  if (!toolResult.available) {
    return {
      id: "gpc",
      label: "Google Play",
      status: "unable_to_run",
      detail: toolResult.reason ?? "gpc CLI not available",
    };
  }

  // Pass the verified package name (if any) so the auth check can validate
  // against gpc's real `apps details` lookup instead of a local-only guess,
  // and the service-account path stored by `zapp auth android`.
  const packageName = facts.platforms.android?.packageName;
  const verifiedPackageName = packageName?.status === "VERIFIED" ? packageName.value ?? undefined : undefined;
  const serviceAccountPath = await getAndroidServiceAccountPath();

  const authResult = await checkGpcAuth(
    toolExecutor
      ? (cmd, args, opts) => toolExecutor(cmd, args, opts.cwd ?? process.cwd())
      : undefined,
    serviceAccountPath ?? undefined,
    verifiedPackageName
  );

  return {
    id: "gpc",
    label: "Google Play",
    status: authResult.authenticated ? "pass" : "fail",
    detail: authResult.detail,
  };
}

async function checkAuth(toolExecutor?: ToolCheckExecutor): Promise<CheckResult> {
  const easResult = await checkEasAuth(
    toolExecutor
      ? (cmd, args, opts) => toolExecutor(cmd, args, opts.cwd ?? process.cwd())
      : undefined
  );

  if (!easResult.cliAvailable) {
    return {
      id: "authentication",
      label: "Authentication",
      status: "unable_to_run",
      detail: easResult.detail,
    };
  }

  return {
    id: "authentication",
    label: "Authentication",
    status: easResult.authenticated ? "pass" : "fail",
    detail: easResult.detail,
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
    await checkAsc(options.toolCheckExecutor),
    await checkGpc(facts, options.toolCheckExecutor),
    await checkEas(root, options.toolCheckExecutor),
    await checkAuth(options.toolCheckExecutor),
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
