import { isDate } from "node:util/types";
import { InvalidArgumentError } from "./errors.js";
import { isRecord } from "./reading.js";

/** A JSON value, including a top-level null. */
export type JsonValue =
  null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/** Say what kind of value JSON cannot hold. The value itself can be a secret, and is not shown. */
function kind(value: unknown): string {
  if (typeof value === "number") return "a number that is not finite";
  if (typeof value === "undefined") return "undefined";
  if (typeof value !== "object") return "a " + typeof value;
  // An object's Symbol.toStringTag can run application code or contain private data.
  if (isDate(value)) return "a Date";
  if (value instanceof URL) return "a URL";
  return "an instance of a class";
}
/** Refuse a value by its path from the caller's argument, in the names the caller wrote. */
function refusal(path: string, held: string): InvalidArgumentError {
  return new InvalidArgumentError(`${path || "The payload"} holds ${held}, which JSON cannot.`);
}
/** Give a value back as it is, and refuse text with a lone surrogate. Neither JSON, a form, nor
 * an upload given as text carries one unchanged: it reaches the API as another character. The
 * refusal names the field by its path, and never shows the text. */
export function wellFormed<T>(value: T, path: string): T {
  if (typeof value === "string" && !value.isWellFormed())
    throw new InvalidArgumentError(`${path} holds text that is not well-formed Unicode.`);
  return value;
}
/** Say whether an object is a plain one, whose own fields are all that it holds. */
function isPlain(value: object): value is Record<string, unknown> {
  const prototype: unknown = Object.getPrototypeOf(value);
  return isRecord(value) && (prototype === Object.prototype || prototype === null);
}
/** Copy the fields of a plain object, under their wire names where it is an SDK model. */
function fields(
  value: Record<string, unknown>,
  modelKeys: boolean,
  path: string,
  ancestors: Set<object>,
): JsonValue {
  const entries: [string, JsonValue][] = [];
  for (const [name, entry] of Object.entries(value)) {
    if (modelKeys && entry === undefined) continue;
    const key = modelKeys ? name.replace(/[A-Z]/gu, (letter) => "_" + letter.toLowerCase()) : name;
    entries.push([key, wire(entry, modelKeys, path ? `${path}.${name}` : name, ancestors)]);
  }
  return Object.fromEntries(entries);
}
/** Copy a list or a plain object, refusing one that holds itself. */
function container(
  value: object,
  modelKeys: boolean,
  path: string,
  ancestors: Set<object>,
): JsonValue {
  if (ancestors.has(value)) throw refusal(path, "an object that contains itself");
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return Array.from(value, (entry: unknown, index) =>
        wire(entry, modelKeys, `${path}[${String(index)}]`, ancestors),
      );
    }
    if (isPlain(value)) return fields(value, modelKeys, path, ancestors);
    throw refusal(path, kind(value));
  } finally {
    ancestors.delete(value);
  }
}
/** Copy a JSON payload, translating only SDK model field names to the wire casing. */
export function wire(
  value: unknown,
  modelKeys = true,
  path = "",
  ancestors = new Set<object>(),
): JsonValue {
  // Text of a request model is checked. A caller's own JSON is sent as JSON.stringify writes it.
  if (typeof value === "string") return modelKeys ? wellFormed(value, path) : value;
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "object") throw refusal(path, kind(value));
  return container(value, modelKeys, path, ancestors);
}
