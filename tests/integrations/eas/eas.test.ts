import { describe, it, expect, vi } from "vitest";
import { checkEasAuth } from "../../../src/integrations/eas/auth.js";

describe("EAS auth check", () => {
  it("reports authenticated with account when eas whoami succeeds", async () => {
    const executor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })  // eas --version
      .mockResolvedValueOnce({ stdout: "user@example.com\n" });  // eas whoami
    const result = await checkEasAuth(executor);
    expect(result.authenticated).toBe(true);
    expect(result.cliAvailable).toBe(true);
    expect(result.account).toBe("user@example.com");
  });

  it("extracts only the username from real multi-line eas whoami output (username, email, then an Accounts: listing)", async () => {
    const executor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" }) // eas --version
      .mockResolvedValueOnce({
        stdout: "zaisustechnologies\nadmin@zaisustechnologies.com\n\nAccounts:\n• zaisustechnologies (Role: Owner)\n• zaisustechnologiess-organization (Role: Owner)\n",
      });
    const result = await checkEasAuth(executor);
    expect(result.authenticated).toBe(true);
    expect(result.account).toBe("zaisustechnologies");
    expect(result.detail).toBe("authenticated as zaisustechnologies");
  });

  it("reports not authenticated when eas whoami returns empty", async () => {
    const executor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })
      .mockResolvedValueOnce({ stdout: "\n" });
    const result = await checkEasAuth(executor);
    expect(result.authenticated).toBe(false);
    expect(result.cliAvailable).toBe(true);
    expect(result.detail).toContain("not logged in");
  });

  it("reports cli not available when eas is missing", async () => {
    const err = new Error("not found") as NodeJS.ErrnoException;
    err.code = "ENOENT";
    const executor = vi.fn().mockRejectedValue(err);
    const result = await checkEasAuth(executor);
    expect(result.authenticated).toBe(false);
    expect(result.cliAvailable).toBe(false);
    expect(result.detail).toContain("not installed");
  });

  it("reports not authenticated when eas whoami fails with not-logged-in error", async () => {
    const executor = vi.fn()
      .mockResolvedValueOnce({ stdout: "" })  // eas --version succeeds
      .mockRejectedValueOnce(new Error("not logged in"));  // eas whoami fails
    const result = await checkEasAuth(executor);
    expect(result.authenticated).toBe(false);
    expect(result.cliAvailable).toBe(true);
  });
});
