import { EvidenceSource } from "../shared/types.js";

export type ProposedAction = "REUSE" | "CREATE" | "UPDATE" | "BLOCK";

export interface ResourceIdentity {
  value: string | null;
  source: EvidenceSource | null;
  valid: boolean;
  reason?: string;
}

export interface RemoteQueryResult {
  /** Whether the remote store has already been queried for this resource. */
  checked: boolean;
  /** The matching remote resource, if the store was queried and one was found. */
  exists: boolean | null;
  /** Present when the remote query itself has not been implemented yet (see stub below). */
  note?: string;
}

export interface StoreResource<TState> {
  resourceType: string;
  identity: ResourceIdentity;
  desiredState: TState;
  currentState: TState | null;
  remoteQuery: RemoteQueryResult;
  proposedAction: ProposedAction;
}

/**
 * Remote-query extension point. This change (add-project-discovery) only models
 * resources from local evidence; it never calls a real store API. Later iOS/Android
 * publishing changes replace this stub with real ASC/GPC clients.
 */
export type RemoteResourceChecker<TState> = (
  identity: ResourceIdentity
) => Promise<RemoteQueryResult & { currentState?: TState }>;

export const notYetImplementedRemoteChecker: RemoteResourceChecker<unknown> = async () => ({
  checked: false,
  exists: null,
  note: "remote store query not yet implemented — populated by a later platform-specific change",
});

/**
 * Builds a store-resource model entry following CHECK -> REUSE | CREATE | UPDATE | BLOCK.
 * Resolves identity, validates it, and only then (if valid) queries the remote store via
 * the injected checker. An invalid identity blocks before any remote call is attempted.
 */
export async function buildStoreResource<TState>(
  resourceType: string,
  identity: ResourceIdentity,
  desiredState: TState,
  checker: RemoteResourceChecker<TState> = notYetImplementedRemoteChecker as RemoteResourceChecker<TState>
): Promise<StoreResource<TState>> {
  if (!identity.valid) {
    return {
      resourceType,
      identity,
      desiredState,
      currentState: null,
      remoteQuery: { checked: false, exists: null, note: "not queried: identity invalid" },
      proposedAction: "BLOCK",
    };
  }

  const remoteQuery = await checker(identity);
  const currentState = remoteQuery.currentState ?? null;

  let proposedAction: ProposedAction;
  if (!remoteQuery.checked) {
    // Remote existence unknown (stubbed checker) — do not assume CREATE or REUSE.
    proposedAction = "BLOCK";
  } else if (remoteQuery.exists) {
    proposedAction = "UPDATE";
    // A resource whose observed state already matches desired state is a pure reuse,
    // not an update; callers with a full remote state comparator can refine this.
    if (JSON.stringify(currentState) === JSON.stringify(desiredState)) {
      proposedAction = "REUSE";
    }
  } else {
    proposedAction = "CREATE";
  }

  return {
    resourceType,
    identity,
    desiredState,
    currentState,
    remoteQuery,
    proposedAction,
  };
}

/** Validates a resource identity: must be a non-empty string from a known evidence source. */
export function validateIdentity(
  value: string | null | undefined,
  source: EvidenceSource | null
): ResourceIdentity {
  if (!value || value.trim().length === 0) {
    return { value: null, source, valid: false, reason: "missing identifier" };
  }
  if (!source) {
    return { value, source: null, valid: false, reason: "no evidence source for identifier" };
  }
  return { value, source, valid: true };
}
