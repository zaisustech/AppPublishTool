import { describe, it, expect } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMAS_ROOT = path.join(__dirname, "..", "..", "schemas");

async function loadSchema(name: string) {
  const raw = await fs.readFile(path.join(SCHEMAS_ROOT, name), "utf8");
  return JSON.parse(raw);
}

describe("app-facts.schema.json / evidence.schema.json", () => {
  it("validates a sample fully-verified app-facts document", async () => {
    const ajv = new Ajv({ strict: false });
    const schema = await loadSchema("app-facts.schema.json");
    const validate = ajv.compile(schema);

    const sample = {
      schemaVersion: 1,
      project: { type: "expo", name: "Sample App" },
      platforms: {
        ios: {
          enabled: true,
          bundleIdentifier: {
            value: "com.example.app",
            status: "VERIFIED",
            evidence: [{ source: "resolved-expo-config", detail: "resolved via expo config" }],
          },
        },
        android: {
          enabled: true,
          packageName: {
            value: "com.example.app",
            status: "VERIFIED",
            evidence: [{ source: "resolved-expo-config", detail: "resolved via expo config" }],
          },
        },
      },
      capabilities: [
        {
          id: "camera",
          label: "Camera",
          installed: true,
          imported: true,
          configured: true,
          used: true,
          evidence: [{ source: "source-code", detail: "call-site matched in src/camera.ts" }],
        },
      ],
      privacy: {},
      analysis: { understandingScore: 87 },
      blockers: [],
      conflicts: [],
      storeResources: [
        {
          resourceType: "ios-app",
          identity: { value: "com.example.app", source: "resolved-expo-config", valid: true },
          desiredState: { bundleIdentifier: "com.example.app" },
          currentState: null,
          remoteQuery: { checked: false, exists: null, note: "not yet implemented" },
          proposedAction: "BLOCK",
        },
      ],
    };

    const valid = validate(sample);
    expect(validate.errors).toBeNull();
    expect(valid).toBe(true);
  });

  it("rejects a document with an invalid fact status", async () => {
    const ajv = new Ajv({ strict: false });
    const schema = await loadSchema("app-facts.schema.json");
    const validate = ajv.compile(schema);

    const invalid = {
      schemaVersion: 1,
      project: { type: "expo", name: "Sample App" },
      platforms: {
        ios: {
          enabled: true,
          bundleIdentifier: { value: "com.example.app", status: "MAYBE", evidence: [] },
        },
      },
      capabilities: [],
      privacy: {},
      analysis: { understandingScore: 0 },
    };

    expect(validate(invalid)).toBe(false);
  });

  it("evidence.schema.json validates a single evidence entry", async () => {
    const ajv = new Ajv({ strict: false });
    const schema = await loadSchema("evidence.schema.json");
    const validate = ajv.compile(schema);

    expect(validate({ source: "readme", detail: "README claims X" })).toBe(true);
    expect(validate({ source: "not-a-real-source", detail: "x" })).toBe(false);
  });
});
