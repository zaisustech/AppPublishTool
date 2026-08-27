import { describe, it, expect } from "vitest";
import {
  buildStoreResource,
  validateIdentity,
  RemoteResourceChecker,
} from "../../src/discovery/storeResourceModel.js";

describe("store resource model", () => {
  it("blocks before any remote query when identity is invalid", async () => {
    let queried = false;
    const checker: RemoteResourceChecker<unknown> = async () => {
      queried = true;
      return { checked: true, exists: false };
    };

    const identity = validateIdentity(null, "resolved-expo-config");
    const resource = await buildStoreResource("ios-app", identity, { name: "App" }, checker);

    expect(resource.proposedAction).toBe("BLOCK");
    expect(queried).toBe(false);
  });

  it("proposes CREATE when the remote store has no matching resource", async () => {
    const identity = validateIdentity("com.example.app", "resolved-expo-config");
    const checker: RemoteResourceChecker<{ name: string }> = async () => ({
      checked: true,
      exists: false,
    });

    const resource = await buildStoreResource("ios-app", identity, { name: "App" }, checker);
    expect(resource.proposedAction).toBe("CREATE");
  });

  it("proposes REUSE when the remote resource already matches desired state", async () => {
    const identity = validateIdentity("com.example.app", "resolved-expo-config");
    const desiredState = { name: "App" };
    const checker: RemoteResourceChecker<{ name: string }> = async () => ({
      checked: true,
      exists: true,
      currentState: { name: "App" },
    });

    const resource = await buildStoreResource("ios-app", identity, desiredState, checker);
    expect(resource.proposedAction).toBe("REUSE");
  });

  it("proposes UPDATE when the remote resource exists but differs from desired state", async () => {
    const identity = validateIdentity("com.example.app", "resolved-expo-config");
    const checker: RemoteResourceChecker<{ name: string }> = async () => ({
      checked: true,
      exists: true,
      currentState: { name: "Old Name" },
    });

    const resource = await buildStoreResource("ios-app", identity, { name: "New Name" }, checker);
    expect(resource.proposedAction).toBe("UPDATE");
  });

  it("exposes current state, desired state, proposed action, and identity source", async () => {
    const identity = validateIdentity("com.example.app", "resolved-expo-config");
    const checker: RemoteResourceChecker<{ name: string }> = async () => ({
      checked: true,
      exists: false,
    });
    const resource = await buildStoreResource("ios-app", identity, { name: "App" }, checker);

    expect(resource.identity.source).toBe("resolved-expo-config");
    expect(resource.desiredState).toEqual({ name: "App" });
    expect(resource.currentState).toBeNull();
    expect(resource.proposedAction).toBe("CREATE");
  });

  it("the default (not-yet-implemented) remote checker never claims the store was queried", async () => {
    const identity = validateIdentity("com.example.app", "resolved-expo-config");
    const resource = await buildStoreResource("ios-app", identity, { name: "App" });

    expect(resource.remoteQuery.checked).toBe(false);
    expect(resource.proposedAction).toBe("BLOCK");
  });
});
