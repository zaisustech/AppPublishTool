import { Command } from "commander";
import { BuildMode } from "../build/index.js";
import { Platform } from "../integrations/eas/build.js";

/**
 * Validates --platform, rejecting anything but exactly "ios"/"android" —
 * silently defaulting an unrecognized value (e.g. a typo like "Android" or
 * "andriod") to "ios" would make a build/submit/status command run against
 * the wrong platform without any indication something was misspelled.
 */
export function parsePlatform(value: string | undefined): Platform | null {
  if (value === undefined || value === "ios" || value === "android") {
    return (value as Platform | undefined) ?? "ios";
  }
  return null;
}

export function parseBuildMode(value: string | undefined): BuildMode | null {
  if (value === undefined || value === "eas" || value === "app-store") {
    return (value as BuildMode | undefined) ?? "eas";
  }
  return null;
}
import { runInitCommand } from "./commands/init.js";
import { runDiscoverCommand } from "./commands/discover.js";
import { runDoctorCommand } from "./commands/doctor.js";
import { runPlanCommand } from "./commands/plan.js";
import { runApplyCommand } from "./commands/apply.js";
import { runBuildCommand } from "./commands/build.js";
import { runSubmitCommand } from "./commands/submit.js";
import { runStatusCommand } from "./commands/status.js";
import { runAuthIosCommand, runAuthAndroidCommand } from "./commands/auth.js";
import {
  runCaptureCommand,
  runPlanCommand as runScreenshotsPlanCommand,
  runRenderCommand,
  runValidateCommand,
  runUploadCommand,
} from "./commands/screenshots.js";
import {
  runConfigShowCommand,
  runConfigSetScreenshotsOutputDirCommand,
  runConfigSetScreenshotsRawDirCommand,
} from "./commands/config.js";
import { runMetadataPlanCommand, runMetadataApplyCommand } from "./commands/metadata.js";
import { runInstallCommand } from "./commands/install.js";
import { runPrivacyPullCommand, runPrivacyApplyCommand, runPrivacyPublishCommand } from "./commands/privacy.js";

const RAW_DIR_OPTION = [
  "--raw-dir <dir>",
  "read/write raw screenshots here instead of the configured/default raw directory (one-off override, not persisted)",
] as const;

export function buildCli(): Command {
  const program = new Command();
  program.name("zapp").description(
    "Local-first CLI + AI-agent skill suite that automates publishing an existing Expo/React Native app."
  );

  program
    .command("init")
    .description("First-time setup: discover the project and scaffold the screenshot manifest")
    .action(async () => {
      const exitCode = await runInitCommand(process.cwd());
      process.exitCode = exitCode;
    });

  program
    .command("discover")
    .description("Resolve verified project facts into .publisher/app-facts.json")
    .action(async () => {
      const exitCode = await runDiscoverCommand(process.cwd());
      process.exitCode = exitCode;
    });

  program
    .command("doctor")
    .description("Check environment and publishing readiness")
    .action(async () => {
      const exitCode = await runDoctorCommand(process.cwd());
      process.exitCode = exitCode;
    });

  program
    .command("plan")
    .description("Dry-run: evaluate what a publish would do for each platform (read-only)")
    .action(async () => {
      const exitCode = await runPlanCommand(process.cwd());
      process.exitCode = exitCode;
    });

  program
    .command("apply")
    .description("Execute CREATE decisions from plan (requires --confirm to actually mutate)")
    .option("--confirm", "Actually execute mutations (without this flag, behaves as dry-run)")
    .action(async (opts: { confirm?: boolean }) => {
      const exitCode = await runApplyCommand(process.cwd(), opts.confirm ?? false);
      process.exitCode = exitCode;
    });

  program
    .command("build")
    .description("Start a build/upload lane (EAS by default; App Store IPA upload for iOS via --mode app-store)")
    .option("--platform <ios|android>", "Target platform", "ios")
    .option("--mode <eas|app-store>", "Build mode", "eas")
    .option("--profile <name>", "Build profile from eas.json", "production")
    .option("--upload-only", "In iOS app-store mode, upload only and do not try to attach/publish the build")
    .option("--verbose", "Print stage-level iOS app-store progress and underlying tool output")
    .option("--ipa <path>", "Existing IPA to upload when --mode app-store is used")
    .option("--workspace <path>", "Xcode workspace to build when --mode app-store uses a local project")
    .option("--project <path>", "Xcode project to build when --mode app-store uses a local project")
    .option("--scheme <name>", "Xcode scheme to build when --mode app-store uses a local project")
    .option("--team-id <id>", "Apple Developer team ID to wire into the Xcode project for automatic signing in app-store mode")
    .option("--confirm", "Actually start the build (without this flag, behaves as dry-run)")
    .action(async (opts: {
      platform?: string;
      mode?: string;
      profile?: string;
      uploadOnly?: boolean;
      verbose?: boolean;
      ipa?: string;
      workspace?: string;
      project?: string;
      scheme?: string;
      teamId?: string;
      confirm?: boolean;
    }) => {
      const platform = parsePlatform(opts.platform);
      if (platform === null) {
        console.error(`Invalid --platform "${opts.platform}" — must be "ios" or "android"`);
        process.exitCode = 1;
        return;
      }
      const mode = parseBuildMode(opts.mode);
      if (mode === null) {
        console.error(`Invalid --mode "${opts.mode}" — must be "eas" or "app-store"`);
        process.exitCode = 1;
        return;
      }
      const exitCode = await runBuildCommand(
        process.cwd(),
        opts.profile ?? "production",
        platform,
        mode,
        opts.uploadOnly ?? false,
        opts.verbose ?? false,
        opts.ipa,
        opts.workspace,
        opts.project,
        opts.scheme,
        opts.teamId,
        opts.confirm ?? false
      );
      process.exitCode = exitCode;
    });

  program
    .command("submit")
    .description("Submit a completed build to App Store / Play Store (dry-run without --confirm)")
    .option("--platform <ios|android>", "Target platform", "ios")
    .option("--mode <eas|app-store>", "Submit mode", "eas")
    .option("--build-id <id>", "Build ID to submit (defaults to last recorded build)")
    .option("--profile <name>", "Submit profile from eas.json", "production")
    .option("--confirm", "Actually start the submission (without this flag, behaves as dry-run)")
    .action(async (opts: { platform?: string; mode?: string; buildId?: string; profile?: string; confirm?: boolean }) => {
      const platform = parsePlatform(opts.platform);
      if (platform === null) {
        console.error(`Invalid --platform "${opts.platform}" — must be "ios" or "android"`);
        process.exitCode = 1;
        return;
      }
      const mode = parseBuildMode(opts.mode);
      if (mode === null) {
        console.error(`Invalid --mode "${opts.mode}" — must be "eas" or "app-store"`);
        process.exitCode = 1;
        return;
      }
      const exitCode = await runSubmitCommand(process.cwd(), opts.buildId, opts.profile ?? "production", platform, mode, opts.confirm ?? false);
      process.exitCode = exitCode;
    });

  program
    .command("status")
    .description("Check status of a build or submission (read-only)")
    .option("--platform <ios|android>", "Target platform", "ios")
    .option("--build-id <id>", "Build ID to check (defaults to last recorded build)")
    .option("--submission-id <id>", "Submission ID to check (defaults to last recorded submission)")
    .action(async (opts: { platform?: string; buildId?: string; submissionId?: string }) => {
      const platform = parsePlatform(opts.platform);
      if (platform === null) {
        console.error(`Invalid --platform "${opts.platform}" — must be "ios" or "android"`);
        process.exitCode = 1;
        return;
      }
      const exitCode = await runStatusCommand(process.cwd(), opts.buildId, opts.submissionId, platform);
      process.exitCode = exitCode;
    });

  const auth = program.command("auth").description("Configure credentials for App Store Connect and Google Play");

  auth
    .command("ios")
    .description("Configure ASC authentication (delegates to asc auth login)")
    .allowUnknownOption()
    .action(async (_opts, cmd) => {
      const exitCode = await runAuthIosCommand(process.cwd(), cmd.args);
      process.exitCode = exitCode;
    });

  auth
    .command("android")
    .description("Configure Google Play authentication via service-account key")
    .requiredOption("--service-account <path>", "path to Google service-account JSON key file")
    .action(async (opts: { serviceAccount: string }) => {
      const exitCode = await runAuthAndroidCommand(process.cwd(), opts.serviceAccount);
      process.exitCode = exitCode;
    });

  const screenshots = program.command("screenshots").description("Capture, plan, render, and validate store screenshots");

  screenshots
    .command("capture")
    .description("Collect raw app screenshots (developer-provided, simulator, emulator, or imported from elsewhere in the workspace)")
    .option("--screens <names...>", "screen names to attempt capturing from a simulator/emulator", [])
    .option("--from <dir>", "import existing screenshots from this workspace directory (searched recursively) into the raw screenshots directory")
    .option(...RAW_DIR_OPTION)
    .action(async (opts: { screens: string[]; from?: string; rawDir?: string }) => {
      process.exitCode = await runCaptureCommand(process.cwd(), opts.screens, opts.from, opts.rawDir);
    });

  screenshots
    .command("plan")
    .description("Re-validate the manifest in place against captured screenshots and app facts, dropping any screen that fails")
    .option(...RAW_DIR_OPTION)
    .action(async (opts: { rawDir?: string }) => {
      process.exitCode = await runScreenshotsPlanCommand(process.cwd(), opts.rawDir);
    });

  screenshots
    .command("render")
    .description("Render the planned manifest to flat, headline-named PNGs via each screen's template")
    .option(
      "--output-dir <dir>",
      "write rendered PNGs here instead of the configured/default preview directory (one-off override, not persisted)"
    )
    .option("--device <size>", 'Target device: "6.5" or "ipad" (default: 6.5)', "6.5")
    .option("--compress", "Compress screenshots to JPEG under max-size (default: 1.5MB)")
    .option("--max-size <mb>", "Max file size in MB for --compress (default: 1.5)", "1.5")
    .option(...RAW_DIR_OPTION)
    .action(async (opts: { outputDir?: string; rawDir?: string; device?: string; compress?: boolean; maxSize?: string }) => {
      if (opts.device && opts.device !== "6.5" && opts.device !== "ipad") {
        console.error(`Invalid --device "${opts.device}" — must be "6.5" or "ipad"`);
        process.exitCode = 1;
        return;
      }
      const maxBytes = opts.maxSize ? parseFloat(opts.maxSize) * 1024 * 1024 : undefined;
      process.exitCode = await runRenderCommand(process.cwd(), opts.outputDir, opts.rawDir, opts.device as "6.5" | "ipad", opts.compress, maxBytes);
    });

  screenshots
    .command("validate")
    .description("Validate the rendered screenshot set")
    .action(async () => {
      process.exitCode = await runValidateCommand(process.cwd());
    });

  screenshots
    .command("upload")
    .description("Upload rendered screenshots to App Store Connect and/or Google Play")
    .option("--platform <ios|android|both>", "Target platform", "both")
    .option("--version <version>", "App Store version string (required for iOS)")
    .option("--device-type <type>", "Device type for iOS (default: IPHONE_65)")
    .option("--lang <language>", "Language code for Android (default: en-US)")
    .option("--replace", "Replace existing screenshots (requires --confirm)")
    .option("--skip-existing", "Skip files that already exist on the store")
    .option("--dry-run", "Show what would be uploaded without making changes")
    .option("--confirm", "Confirm mutations (required for --replace)")
    .action(async (opts: {
      platform?: string;
      version?: string;
      deviceType?: string;
      lang?: string;
      replace?: boolean;
      skipExisting?: boolean;
      dryRun?: boolean;
      confirm?: boolean;
    }) => {
      const platform = opts.platform as "ios" | "android" | "both" | undefined;
      if (platform !== "ios" && platform !== "android" && platform !== "both") {
        console.error(`Invalid --platform "${opts.platform}" — must be "ios", "android", or "both"`);
        process.exitCode = 1;
        return;
      }
      const exitCode = await runUploadCommand(
        process.cwd(),
        platform,
        opts.version,
        opts.deviceType,
        opts.confirm ?? false,
        opts.dryRun ?? false,
        opts.replace ?? false,
        opts.skipExisting ?? false,
        opts.lang
      );
      process.exitCode = exitCode;
    });

  const config = program.command("config").description("View or set persisted zapp preferences");

  config
    .command("show")
    .description("Show the current config and resolved paths")
    .action(async () => {
      process.exitCode = await runConfigShowCommand(process.cwd());
    });

  config
    .command("set-screenshots-output-dir <dir>")
    .description("Persist where `screenshots render` writes PNGs (relative to the project root)")
    .action(async (dir: string) => {
      process.exitCode = await runConfigSetScreenshotsOutputDirCommand(process.cwd(), dir);
    });

  config
    .command("set-screenshots-raw-dir <dir>")
    .description("Persist where raw screenshots are read from/captured into (relative to the project root)")
    .action(async (dir: string) => {
      process.exitCode = await runConfigSetScreenshotsRawDirCommand(process.cwd(), dir);
    });

  const metadata = program.command("metadata").description("Manage iOS App Store metadata across locales");

  metadata
    .command("plan")
    .description("Dry-run: validate local metadata files and categories against ASC (read-only)")
    .action(async () => {
      process.exitCode = await runMetadataPlanCommand(process.cwd());
    });

  metadata
    .command("apply")
    .description("Apply metadata changes to ASC (dry-run without --confirm)")
    .option("--confirm", "Actually execute mutations (without this flag, behaves as dry-run)")
    .action(async (opts: { confirm?: boolean }) => {
      process.exitCode = await runMetadataApplyCommand(process.cwd(), opts.confirm ?? false);
    });

  const privacy = program.command("privacy").description("Manage App Store privacy declarations");

  privacy
    .command("pull")
    .description("Pull current privacy declaration from App Store Connect")
    .action(async () => {
      process.exitCode = await runPrivacyPullCommand(process.cwd());
    });

  privacy
    .command("apply")
    .description("Apply privacy declaration to App Store Connect (dry-run without --confirm)")
    .option("--confirm", "Actually apply changes")
    .action(async (opts: { confirm?: boolean }) => {
      process.exitCode = await runPrivacyApplyCommand(process.cwd(), opts.confirm ?? false);
    });

  privacy
    .command("publish")
    .description("Publish privacy declaration changes (dry-run without --confirm)")
    .option("--confirm", "Actually publish changes")
    .action(async (opts: { confirm?: boolean }) => {
      process.exitCode = await runPrivacyPublishCommand(process.cwd(), opts.confirm ?? false);
    });

  program
    .command("install")
    .description("Install required CLIs: asc (App Store Connect) and gpc (Google Play Console)")
    .option("--only <tool>", "Install only one tool: asc or gpc")
    .action(async (opts: { only?: string }) => {
      if (opts.only && opts.only !== "asc" && opts.only !== "gpc") {
        console.error(`Invalid --only "${opts.only}" — must be "asc" or "gpc"`);
        process.exitCode = 1;
        return;
      }
      const exitCode = await runInstallCommand(process.cwd(), opts.only as "asc" | "gpc" | undefined);
      process.exitCode = exitCode;
    });

  return program;
}
