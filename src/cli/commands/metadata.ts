import { runMetadataPlan } from "../../metadata/plan.js";
import { runMetadataApply } from "../../metadata/apply.js";
import { readAppFacts } from "../../state/appFacts.js";
import { findAscApp, checkAscAuth, checkAscToolAvailable } from "../../integrations/asc/index.js";
import { defaultAscCommandExecutor } from "../../integrations/asc/toolCheck.js";
import type { GpcMetadataIssue } from "../../integrations/gpc/metadata.js";

function printAndroidPlan(android: GpcMetadataIssue[]) {
  console.log("Android Metadata:\n");
  if (android.length === 0) {
    console.log("  No validation issues found.\n");
  } else {
    for (const issue of android) {
      console.log(`  Issue: ${issue.message ?? JSON.stringify(issue)}`);
    }
    console.log();
  }
}

export async function runMetadataPlanCommand(cwd: string): Promise<number> {
  try {
    const facts = await readAppFacts(cwd);
    // Pass a real ASC executor so live category validation (src/metadata/plan.ts)
    // actually runs instead of silently skipping and reporting categories as
    // valid regardless of whether they exist in ASC.
    const report = await runMetadataPlan({ root: cwd, appFacts: facts, ascExecutor: defaultAscCommandExecutor });

    console.log("Zapp metadata plan (dry-run)\n");

    if (report.versionString) {
      console.log(`iOS Version: ${report.versionString}\n`);
    } else {
      console.log("iOS Version: not found\n");
    }

    for (const locale of report.locales) {
      const appInfoStatus = locale.appInfoValid ? "✓ valid" : "✗ invalid";
      const versionInfoStatus = locale.versionInfoValid ? "✓ valid" : "✗ invalid";
      console.log(`Locale: ${locale.locale}`);
      console.log(`  App Info:    ${appInfoStatus}`);
      for (const err of locale.appInfoErrors) {
        console.log(`    ${err}`);
      }
      console.log(`  Version Info: ${versionInfoStatus}`);
      for (const err of locale.versionInfoErrors) {
        console.log(`    ${err}`);
      }
      console.log();
    }

    if (report.categoriesFile) {
      const catStatus = report.categoriesValid ? "✓ valid" : "✗ invalid";
      console.log(`Categories: ${catStatus}`);
      for (const err of report.categoryErrors) {
        console.log(`  ${err}`);
      }
      console.log();
    } else {
      console.log("Categories: no file found\n");
    }

    if (report.ageRatingFile) {
      const arStatus = report.ageRatingValid ? "✓ valid" : "✗ invalid";
      console.log(`Age Rating: ${arStatus}`);
      for (const err of report.ageRatingErrors) {
        console.log(`  ${err}`);
      }
      console.log();
    } else {
      console.log("Age Rating: no file found\n");
    }

    if (report.android) {
      printAndroidPlan(report.android);
    }

    if (report.valid) {
      console.log("Result: All metadata files valid.");
      return 0;
    }
    console.log("Result: Validation errors found — fix the issues above.");
    return 1;
  } catch (err) {
    console.error(`Metadata plan failed: ${(err as Error).message}`);
    return 1;
  }
}

export async function runMetadataApplyCommand(cwd: string, confirm: boolean): Promise<number> {
  try {
    const facts = await readAppFacts(cwd);
    const plan = await runMetadataPlan({ root: cwd, appFacts: facts, ascExecutor: defaultAscCommandExecutor });

    const hasIos = !!facts?.platforms.ios?.bundleIdentifier?.value;
    const hasAndroid = !!facts?.platforms.android?.packageName?.value;

    if (!hasIos && !hasAndroid) {
      console.error("No iOS bundle identifier or Android package name found. Run `zapp discover` first.");
      return 1;
    }

    if (!plan.valid) {
      console.error("Metadata plan has validation errors. Run `zapp metadata plan` first.");
      return 1;
    }

    console.log(confirm ? "Zapp metadata apply (confirmed)\n" : "Zapp metadata apply (dry-run)\n");

    let result;
    if (hasIos && facts?.platforms.ios?.bundleIdentifier?.value) {
      const bundleId = facts.platforms.ios.bundleIdentifier.value;
      const bundleIdStatus = facts.platforms.ios.bundleIdentifier.status;
      const ascExecutor = defaultAscCommandExecutor;

      const toolCheck = await checkAscToolAvailable();
      if (!toolCheck.available) {
        console.error(`ASC not available: ${toolCheck.reason}`);
        return 1;
      }

      const authCheck = await checkAscAuth();
      if (!authCheck.authenticated) {
        console.error(`ASC not authenticated: ${authCheck.detail}`);
        return 1;
      }

      const appResult = await findAscApp(bundleId, bundleIdStatus);
      if (!appResult.found || !appResult.appId) {
        console.error(appResult.refusal ?? `No ASC app found for bundle identifier ${bundleId}`);
        return 1;
      }

      const appId = appResult.appId;

      result = await runMetadataApply({
        root: cwd,
        appId,
        confirm,
        plan,
        ascExecutor,
      });
    } else {
      result = await runMetadataApply({
        root: cwd,
        appId: "",
        confirm,
        plan,
      });
    }

    if (result.metadataPush) {
      const icon = result.metadataPush.pushed ? "✓" : "✗";
      console.log(`${icon} iOS Metadata: ${result.metadataPush.detail}`);
    }

    if (result.categoriesApplied) {
      const icon = result.categoriesApplied.applied ? "✓" : "✗";
      console.log(`${icon} Categories: ${result.categoriesApplied.detail}`);
    }

    if (result.ageRatingApplied) {
      const icon = result.ageRatingApplied.applied ? "✓" : "✗";
      console.log(`${icon} Age Rating: ${result.ageRatingApplied.detail}`);
    }

    if (result.privacyApplied) {
      const icon = result.privacyApplied.applied ? "✓" : "✗";
      console.log(`${icon} Privacy: ${result.privacyApplied.detail}`);
    }

    if (result.androidValidation) {
      const androidValid = result.androidValidation.length === 0 ? "✓ valid" : "✗ invalid";
      console.log(`Android: ${androidValid}`);
      if (result.androidPush) {
        const pushIcon = result.androidPush.pushed ? "✓" : "✗";
        console.log(`  ${pushIcon} Push: ${result.androidPush.detail}`);
      }
    }

    console.log();

    if (result.executed.length > 0) {
      console.log("Executed:");
      for (const action of result.executed) {
        const label = action.success ? `[${action.action}]` : "[failed]";
        console.log(`  ${label} ${action.scope}: ${action.detail}`);
      }
      console.log();
    }

    if (!confirm) {
      const hasChanges = !!result.metadataPush || !!result.categoriesApplied || !!result.ageRatingApplied || !!result.androidPush;
      if (hasChanges) {
        console.log("Result: Changes would be applied. Run with --confirm to execute.");
      } else {
        console.log("Result: No metadata changes detected.");
      }
      return 0;
    }

    if (result.executed.length > 0) {
      const succeeded = result.executed.filter((a) => a.success).length;
      const failed = result.executed.length - succeeded;
      console.log(`Result: ${succeeded} resource(s) updated${failed > 0 ? `, ${failed} failed` : ""}.`);
      return failed > 0 ? 1 : 0;
    }

    console.log("Result: No metadata changes executed.");
    return 0;
  } catch (err) {
    console.error(`Metadata apply failed: ${(err as Error).message}`);
    return 1;
  }
}
