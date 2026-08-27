import { Command } from "commander";
import { runInitCommand } from "./commands/init.js";
import { runDiscoverCommand } from "./commands/discover.js";
import { runDoctorCommand } from "./commands/doctor.js";
import {
  runCaptureCommand,
  runPlanCommand,
  runRenderCommand,
  runValidateCommand,
} from "./commands/screenshots.js";
import {
  runConfigShowCommand,
  runConfigSetScreenshotsOutputDirCommand,
  runConfigSetScreenshotsRawDirCommand,
} from "./commands/config.js";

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
      process.exitCode = await runPlanCommand(process.cwd(), opts.rawDir);
    });

  screenshots
    .command("render")
    .description("Render the planned manifest to flat, headline-named PNGs via each screen's template")
    .option(
      "--output-dir <dir>",
      "write rendered PNGs here instead of the configured/default preview directory (one-off override, not persisted)"
    )
    .option(...RAW_DIR_OPTION)
    .action(async (opts: { outputDir?: string; rawDir?: string }) => {
      process.exitCode = await runRenderCommand(process.cwd(), opts.outputDir, opts.rawDir);
    });

  screenshots
    .command("validate")
    .description("Validate the rendered screenshot set")
    .action(async () => {
      process.exitCode = await runValidateCommand(process.cwd());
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

  return program;
}
