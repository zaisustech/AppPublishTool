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

export function buildCli(): Command {
  const program = new Command();
  program.name("zapp").description(
    "Local-first CLI + AI-agent skill suite that automates publishing an existing Expo/React Native app."
  );

  program
    .command("init")
    .description("First-time setup: discover the project and scaffold the screenshot draft manifest")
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
    .option("--from <dir>", "import existing screenshots from this workspace directory (searched recursively) into .publisher/screenshots/raw/")
    .action(async (opts: { screens: string[]; from?: string }) => {
      process.exitCode = await runCaptureCommand(process.cwd(), opts.screens, opts.from);
    });

  screenshots
    .command("plan")
    .description("Validate an AI-authored draft manifest against captured screenshots and app facts")
    .option("--draft <path>", "path to the draft manifest JSON")
    .action(async (opts: { draft?: string }) => {
      process.exitCode = await runPlanCommand(process.cwd(), opts.draft);
    });

  screenshots
    .command("render")
    .description("Render the planned manifest to PNGs via the selected template")
    .action(async () => {
      process.exitCode = await runRenderCommand(process.cwd());
    });

  screenshots
    .command("validate")
    .description("Validate the rendered screenshot set")
    .action(async () => {
      process.exitCode = await runValidateCommand(process.cwd());
    });

  return program;
}
