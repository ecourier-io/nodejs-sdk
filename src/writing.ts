import { InvalidArgumentError } from "./errors.js";
import { isRecord } from "./reading.js";

/** A JSON value, including a top-level null. */
export type JsonValue =
  null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/** Copy a JSON payload, translating only SDK model field names to the wire casing. */
export function wire(value: unknown, modelKeys = true, ancestors = new Set<object>()): JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "object") {
    throw new InvalidArgumentError("The payload must contain JSON values.");
  }
  if (ancestors.has(value)) {
    throw new InvalidArgumentError("The payload must not contain itself.");
  }
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return Array.from(value, (entry: unknown) => wire(entry, modelKeys, ancestors));
    }
    if (
      isRecord(value) &&
      (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
    ) {
      const fields: [string, JsonValue][] = [];
      for (const [name, entry] of Object.entries(value)) {
        if (modelKeys && entry === undefined) continue;
        const key = modelKeys
          ? name.replace(/[A-Z]/gu, (letter) => "_" + letter.toLowerCase())
          : name;
        fields.push([key, wire(entry, modelKeys, ancestors)]);
      }
      return Object.fromEntries(fields);
    }
    throw new InvalidArgumentError("The payload must contain plain JSON objects.");
  } finally {
    ancestors.delete(value);
  }
}
