import { inspect, isDeepStrictEqual } from "node:util";

export class Mismatch extends Error {
  constructor(path, message) {
    super(path + (message ? " — " + message : ""));
    this.path = path;
  }
}

export function requireAt(condition, path, message) {
  if (!condition) throw new Mismatch(path, message);
}

export function keys(object, allowed, path = "") {
  for (const name of Object.keys(object)) {
    requireAt(allowed.includes(name), path ? path + "." + name : name, "unknown fixture field");
  }
}

export function camel(name) {
  return name.replace(/_([a-z])/gu, (_, letter) => letter.toUpperCase());
}

const clock = "(?:[01][0-9]|2[0-3]):[0-5][0-9]";
const timestamp = new RegExp(
  "^([0-9]{4}-[0-9]{2}-[0-9]{2})T" +
    clock +
    ":[0-5][0-9](?:\\.[0-9]{1,9})?(?:Z|[+-]" +
    clock +
    ")$",
  "u",
);

function instant(value) {
  if (typeof value !== "string") return undefined;
  const date = timestamp.exec(value)?.[1];
  if (!date || date.startsWith("0000")) return undefined;
  const localDay = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(localDay.getTime()) || localDay.toISOString().slice(0, 10) !== date) {
    return undefined;
  }
  return Date.parse(value);
}

export function fields(expected, actual, path, typed = false) {
  if (Array.isArray(expected)) {
    requireAt(Array.isArray(actual) && expected.length === actual.length, path);
    expected.forEach((value, index) =>
      fields(value, actual[index], path + "[" + index + "]", typed),
    );
  } else if (expected !== null && typeof expected === "object") {
    requireAt(actual !== null && typeof actual === "object" && !Array.isArray(actual), path);
    for (const [name, value] of Object.entries(expected)) {
      const key = typed ? camel(name) : name;
      fields(value, Object.hasOwn(actual, key) ? actual[key] : null, path + "." + name, typed);
    }
  } else if (actual instanceof Date) {
    requireAt(actual.getTime() === instant(expected), path);
  } else {
    const time = instant(expected);
    const matches =
      time !== undefined && typeof actual === "string"
        ? time === instant(actual)
        : isDeepStrictEqual(expected, actual ?? null);
    requireAt(matches, path, "unexpected value");
  }
}

export function safeError(error, secret) {
  const forms = [error.message, String(error), inspect(error), JSON.stringify(error)];
  for (const key of ["test-api-key", secret].filter(Boolean)) {
    requireAt(
      forms.every((form) => !form.includes(key)),
      "error",
      "a string form disclosed a key",
    );
  }
}
