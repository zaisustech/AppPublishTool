/**
 * The `asc` CLI wraps every JSON response — list, get, create, and update —
 * in a `{ "data": [...] }` envelope, even for a single resource (confirmed
 * against tddworks/asc-cli's docs/features/*.md JSON examples for
 * apps/version-localizations/app-info-localizations/age-rating/the REST
 * API root). A bare array/object without that envelope is never what `asc`
 * actually returns, but these helpers fall back to treating the parsed
 * value itself as the payload if `.data` is absent, rather than throwing,
 * in case some command's output ever deviates from the documented shape.
 */

export function unwrapAscList<T>(parsed: unknown): T[] {
  if (parsed && typeof parsed === "object" && Array.isArray((parsed as { data?: unknown }).data)) {
    return (parsed as { data: T[] }).data;
  }
  if (Array.isArray(parsed)) {
    return parsed as T[];
  }
  return [];
}

export function unwrapAscSingle<T>(parsed: unknown): T | undefined {
  if (parsed && typeof parsed === "object" && "data" in (parsed as object)) {
    const data = (parsed as { data?: unknown }).data;
    if (Array.isArray(data)) {
      return data[0] as T | undefined;
    }
    if (data && typeof data === "object") {
      return data as T;
    }
    return undefined;
  }
  const list = unwrapAscList<T>(parsed);
  if (list.length > 0) return list[0];
  if (parsed && typeof parsed === "object" && !("data" in (parsed as object))) {
    return parsed as T;
  }
  return undefined;
}

type AscResource<T extends Record<string, unknown>> = {
  id?: string;
  type?: string;
  attributes?: T;
} & Record<string, unknown>;

function flattenAscAttributesItem<T extends Record<string, unknown>>(
  item: AscResource<T>
): ({ id?: string; type?: string } & T) {
  const attributes = item.attributes && typeof item.attributes === "object"
    ? item.attributes
    : {} as T;

  return {
    ...(item.id !== undefined ? { id: item.id } : {}),
    ...(item.type !== undefined ? { type: item.type } : {}),
    ...attributes,
  };
}

export function unwrapAscFlatList<T extends Record<string, unknown>>(
  parsed: unknown
): Array<{ id?: string; type?: string } & T> {
  return unwrapAscList<AscResource<T>>(parsed).map((item) => flattenAscAttributesItem(item));
}

export function unwrapAscFlatSingle<T extends Record<string, unknown>>(
  parsed: unknown
): ({ id?: string; type?: string } & T) | undefined {
  const item = unwrapAscSingle<AscResource<T>>(parsed);
  if (!item || typeof item !== "object") {
    return undefined;
  }
  return flattenAscAttributesItem(item);
}
