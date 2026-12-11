import {
  InvalidArgumentError,
  InvalidResponseFieldError,
  MissingResponseFieldError,
  UnexpectedResponseError,
} from "./errors.js";

/** Recognise an object before inspecting its individual JSON fields. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
/** Marks a webhook body as what is being read. The caller passed it, so no HTTP response exists. */
export const webhookBody: unique symbol = Symbol("webhook body");
/** What a value is read from: the HTTP response of a REST call, or a webhook body. */
export type Source = Response | typeof webhookBody;
/** What a decoder gives for a value that its type cannot hold. The field that has the value
 * raises the error, so the error names that field and the type the field belongs to. */
export const unreadable: unique symbol = Symbol("unreadable");
/** Read a JSON value as one type, or say that the type cannot hold it. */
export type Decoder<T> = (value: unknown, source: Source) => T | typeof unreadable;
/** Read a wire string without changing its spelling. */
export const string: Decoder<string> = (value) => (typeof value === "string" ? value : unreadable);
/** Read a JSON boolean. */
export const bool: Decoder<boolean> = (value) => (typeof value === "boolean" ? value : unreadable);
/** Require a JSON number with no fractional part. */
export const integer: Decoder<number> = (value) =>
  typeof value === "number" && Number.isInteger(value) ? value : unreadable;
const clock = String.raw`(?:[01]\d|2[0-3]):[0-5]\d`;
const timestampForm = new RegExp(
  String.raw`^(\d{4})-(\d{2})-(\d{2})T${clock}:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-]${clock})$`,
  "u",
);
/** Read an RFC 3339 timestamp to millisecond precision. */
export const timestamp: Decoder<Date> = (value) => {
  if (typeof value !== "string") return unreadable;
  const match = timestampForm.exec(value);
  if (match?.[0] !== value || match[1] === "0000") return unreadable;
  // Date normalizes impossible calendar dates; verify the local date before applying its offset.
  const datePart = value.slice(0, 10);
  const midnight = new Date(datePart + "T00:00:00Z");
  if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== datePart)
    return unreadable;
  return new Date(value);
};
/** Decode each array item from the same source as its parent. */
export function list<T>(item: Decoder<T>): Decoder<T[]> {
  return (value, source) => {
    if (!Array.isArray(value)) return unreadable;
    const items: T[] = [];
    for (const entry of value) {
      const read = item(entry, source);
      // An item of the wrong type is the list's: the error then names the field with the list.
      if (read === unreadable) return unreadable;
      items.push(read);
    }
    return items;
  };
}
/** Decode fields of the current object under REST or webhook missing-field rules. */
export class Fields {
  readonly #data: Record<string, unknown>;
  /** Bind diagnostics to the nearest named model. */
  constructor(
    readonly model: string,
    data: Record<string, unknown>,
    readonly source: Source,
  ) {
    this.#data = data;
  }
  /** Read a required field. In a webhook body a missing one is left empty. */
  get<T>(wire: string, decode: Decoder<T>, empty?: T, location = wire): T {
    const value = this.#data[wire];
    if (value != null) return this.#decode(value, decode, location);
    if (this.source !== webhookBody)
      throw new MissingResponseFieldError(this.model, location, this.source);
    // An event can be older than a field. Every eCourier SDK then keeps the field's type and
    // leaves it empty: a list with no items, and null for anything else. This cast is the one
    // place where a type and its value disagree, and the README tells callers to guard for it.
    if (empty === undefined) return null as T;
    return empty;
  }
  /** Map either null or an absent optional field to null. */
  optional<T>(wire: string, decode: Decoder<T>): T | null {
    const value = this.#data[wire];
    return value == null ? null : this.#decode(value, decode, wire);
  }
  /** Decode a value that is there, and raise the error for one that its field cannot hold. */
  #decode<T>(value: unknown, decode: Decoder<T>, location: string): T {
    const read = decode(value, this.source);
    if (read !== unreadable) return read;
    // A webhook body is the caller's argument. A REST error keeps the response for the caller.
    if (this.source === webhookBody) throw new InvalidArgumentError(`Cannot read ${location}.`);
    throw new InvalidResponseFieldError(this.model, location, this.source);
  }
}
/** Bind a decoder to its public model name, which an error for one of its fields names. */
export function model<T>(name: string, read: (fields: Fields) => T): Decoder<T> {
  return (value, source) => (isRecord(value) ? read(new Fields(name, value, source)) : unreadable);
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
/** Read the body of a successful response as the type its method returns. */
export function readResponse<T>(body: string, response: Response, decode: Decoder<T>): T {
  let value: unknown;
  try {
    value = jsonValue(body);
  } catch (cause) {
    throw new UnexpectedResponseError("Could not read the response as JSON.", response, { cause });
  }
  const result = decode(value, response);
  if (result === unreadable)
    throw new UnexpectedResponseError("The response is not a JSON object.", response);
  return result;
}
