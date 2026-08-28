import { describe, it, expect } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMAS_ROOT = path.join(__dirname, "..", "..", "schemas");
const FIXTURES_ROOT = path.join(__dirname, "..", "fixtures", "metadata");

async function loadJson(filePath: string) {
  const raw = await fs.readFile(filePath, "utf8");
  return JSON.parse(raw);
}

async function loadSchema(name: string) {
  return loadJson(path.join(SCHEMAS_ROOT, name));
}

async function loadFixture(relativePath: string) {
  return loadJson(path.join(FIXTURES_ROOT, relativePath));
}

describe("metadata JSON schemas", () => {
  it("validates app-info fixture against app-info.schema.json", async () => {
    const ajv = new Ajv({ strict: false });
    const schema = await loadSchema("app-info.schema.json");
    const validate = ajv.compile(schema);
    const fixture = await loadFixture("en-US/app-info.json");

    const valid = validate(fixture);
    expect(validate.errors).toBeNull();
    expect(valid).toBe(true);
  });

  it("validates version-info fixture against version-info.schema.json", async () => {
    const ajv = new Ajv({ strict: false });
    const schema = await loadSchema("version-info.schema.json");
    const validate = ajv.compile(schema);
    const fixture = await loadFixture("en-US/version-info.json");

    const valid = validate(fixture);
    expect(validate.errors).toBeNull();
    expect(valid).toBe(true);
  });

  it("validates categories fixture against categories.schema.json", async () => {
    const ajv = new Ajv({ strict: false });
    const schema = await loadSchema("categories.schema.json");
    const validate = ajv.compile(schema);
    const fixture = await loadFixture("categories.json");

    const valid = validate(fixture);
    expect(validate.errors).toBeNull();
    expect(valid).toBe(true);
  });

  it("validates age-rating fixture against age-rating.schema.json", async () => {
    const ajv = new Ajv({ strict: false });
    const schema = await loadSchema("age-rating.schema.json");
    const validate = ajv.compile(schema);
    const fixture = await loadFixture("age-rating.json");

    const valid = validate(fixture);
    expect(validate.errors).toBeNull();
    expect(valid).toBe(true);
  });

  it("rejects invalid enum value in age-rating", async () => {
    const ajv = new Ajv({ strict: false });
    const schema = await loadSchema("age-rating.schema.json");
    const validate = ajv.compile(schema);

    const invalid = { contests: "ALWAYS" };
    expect(validate(invalid)).toBe(false);
  });

  it("rejects unknown property in app-info", async () => {
    const ajv = new Ajv({ strict: false });
    const schema = await loadSchema("app-info.schema.json");
    const validate = ajv.compile(schema);

    const invalid = { name: "Test", unknownField: true };
    expect(validate(invalid)).toBe(false);
  });

  it("allows empty object for all optional schemas", async () => {
    const ajv = new Ajv({ strict: false });

    const schemas = [
      "app-info.schema.json",
      "version-info.schema.json",
      "categories.schema.json",
      "age-rating.schema.json",
    ];

    for (const name of schemas) {
      const schema = await loadSchema(name);
      const validate = ajv.compile(schema);
      expect(validate({})).toBe(true);
    }
  });
});
