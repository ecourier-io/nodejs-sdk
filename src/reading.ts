import { MissingResponseFieldError, InvalidResponseError, InvalidArgumentError } from "./errors.js";

/** Recognise an object before inspecting its individual JSON fields. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
/** Marks a webhook body as what is being read. The caller passed it, so no HTTP response exists. */
export const webhookBody: unique symbol = Symbol("webhook body");
/** What a value is read from: the HTTP response of a REST call, or a webhook body. */
export type Source = Response | typeof webhookBody;
type Decoder<T> = (value: unknown, field: string, source: Source) => T;
/** Report a decoding failure using the REST or webhook error contract. */
function invalid(field: string, source: Source): never {
  const message = `Cannot read ${field}.`;
  // A webhook body is the caller's argument. A REST error keeps the response for the caller.
  if (source === webhookBody) throw new InvalidArgumentError(message);
  throw new InvalidResponseError(message, source);
}
/** Read a wire string without changing its spelling. */
export const string: Decoder<string> = (value, field, source) =>
  typeof value === "string" ? value : invalid(field, source);
/** Read a JSON boolean. */
export const bool: Decoder<boolean> = (value, field, source) =>
  typeof value === "boolean" ? value : invalid(field, source);
/** Require a JSON number with no fractional part. */
export const integer: Decoder<number> = (value, field, source) =>
  typeof value === "number" && Number.isInteger(value) ? value : invalid(field, source);
const clock = String.raw`(?:[01]\d|2[0-3]):[0-5]\d`;
const timestampForm = new RegExp(
  String.raw`^(\d{4})-(\d{2})-(\d{2})T${clock}:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-]${clock})$`,
  "u",
);
/** Read an RFC 3339 timestamp to millisecond precision. */
export const timestamp: Decoder<Date> = (value, field, source) => {
  if (typeof value !== "string") return invalid(field, source);
  const match = timestampForm.exec(value);
  if (match?.[0] !== value || match[1] === "0000") return invalid(field, source);
  // Date normalizes impossible calendar dates; verify the local date before applying its offset.
  const datePart = value.slice(0, 10);
  const midnight = new Date(datePart + "T00:00:00Z");
  if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== datePart)
    return invalid(field, source);
  return new Date(value);
};
/** Decode each array item from the same source as its parent. */
export function list<T>(item: Decoder<T>): Decoder<T[]> {
  return (value, field, source) => {
    if (!Array.isArray(value)) return invalid(field, source);
    return value.map((entry: unknown) => item(entry, field, source));
  };
}
/** Decode fields of the current object under REST or webhook missing-field rules. */
export class Fields {
  readonly #data: Record<string, unknown>;
  /** Bind diagnostics to the nearest named model. */
  constructor(
    readonly model: string,
    value: unknown,
    readonly source: Source,
    location = model,
  ) {
    this.#data = isRecord(value) ? value : invalid(location, source);
  }
  /** Read a required field. In a webhook body a missing one is left empty. */
  get<T>(wire: string, decode: Decoder<T>, empty?: T, location = wire): T {
    const value = this.#data[wire];
    if (value != null) return decode(value, location, this.source);
    if (this.source !== webhookBody) throw new MissingResponseFieldError(this.model, location);
    // An event can be older than a field. Every eCourier SDK then keeps the field's type and
    // leaves it empty: a list with no items, and null for anything else. This cast is the one
    // place where a type and its value disagree, and the README tells callers to guard for it.
    if (empty === undefined) return null as T;
    return empty;
  }
  /** Map either null or an absent optional field to null. */
  optional<T>(wire: string, decode: Decoder<T>): T | null {
    const value = this.#data[wire];
    return value == null ? null : decode(value, wire, this.source);
  }
}
/** Bind a decoder to its public model name for missing-field diagnostics. */
export function model<T>(name: string, read: (fields: Fields) => T): Decoder<T> {
  return (value, field, source) => read(new Fields(name, value, source, field));
}
/** Parse untrusted JSON while keeping input excerpts out of parser diagnostics. */
export function jsonValue(text: string): unknown {
  try {
    // Parsed JSON enters the SDK as untrusted data.
    return JSON.parse(text) as unknown;
  } catch (cause) {
    // V8 quotes parts of the input in the parser message. Preserve its type and call sites.
    if (cause instanceof SyntaxError) cause.message = "Invalid JSON.";
    throw cause;
  }
}
/** Associate a JSON parsing failure with the complete readable HTTP response. */
export function readJson(body: string, response: Response): unknown {
  try {
    return jsonValue(body);
  } catch (cause) {
    throw new InvalidResponseError("Could not read the response as JSON.", response, { cause });
  }
}
