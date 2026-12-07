import { Blob } from "node:buffer";
import { Readable } from "node:stream";
import { ReadableStream } from "node:stream/web";
import library from "undici/package.json" with { type: "json" };
import { validateHeaderName, validateHeaderValue } from "node:http";
import { sdkVersion } from "./version.js";
import { wire, type JsonValue } from "./writing.js";
import { isIP } from "node:net";
import { Agent, errors as undiciErrors, FormData, type Dispatcher } from "undici";
import * as errors from "./errors.js";
import { isRecord, readJson } from "./reading.js";

const family: Partial<Record<NodeJS.Platform, string>> = {
  linux: "Linux",
  darwin: "Darwin",
  win32: "Windows",
  freebsd: "BSD",
  openbsd: "BSD",
  netbsd: "BSD",
  sunos: "Solaris",
};
const product = "ecourier-nodejs-sdk/" + sdkVersion;
const runtime = `Node.js ${process.versions.node}; ${family[process.platform] ?? "Unknown"}`;
const userAgent = `${product} (${runtime}) undici/${library.version}`;
/** Optional query, headers and body for a request outside the resource methods. */
export interface RequestOptions {
  /** Each array sends the same decoded query name once for every value. */
  query?: Record<string, string | string[]>;
  /** Extra HTTP headers. The client keeps its own Authorization, User-Agent and Host. */
  headers?: Record<string, string>;
  /** A JSON value. Undefined omits the body, while null sends JSON null. */
  json?: JsonValue | undefined;
  /** Raw upload bytes or UTF-8 text, mutually exclusive with json. */
  body?: Uint8Array | string;
}
/** Connection settings shared by all resources of this client. */
export interface EcourierClientOptions {
  /** Full API base URL, including its version path, without credentials, a query or a fragment.
   * Plain http is accepted for a loopback host alone. Defaults to https://api.ecourier.io/v1. */
  baseUrl?: string | undefined;
  /** Maximum time to connect in milliseconds, finite, above zero and at most 2,147,483,647.
   * Defaults to 10,000. */
  connectTimeout?: number | undefined;
  /** Request deadline in milliseconds, finite, above zero and at most 2,147,483,647. Defaults
   * to 100,000. Streams return at headers. */
  requestTimeout?: number | undefined;
}
/** Build the form from named file parts and bracketed signer fields. */
export function multipart(
  fields: Record<
    string,
    | string
    | {
        bytes: Uint8Array | string;
        filename: string;
        contentType: string;
      }
  >,
): FormData {
  const form = new FormData();
  for (const [name, part] of Object.entries(fields)) {
    if (typeof part === "string") form.set(name, part);
    else {
      const bytes = typeof part.bytes === "string" ? part.bytes : Buffer.from(part.bytes);
      form.set(name, new Blob([bytes], { type: part.contentType }), part.filename);
    }
  }
  return form;
}
/** Refuse a null where a method needs a value, before it is sent as a path or as a body. */
export function required<T>(value: T, parameter: string): NonNullable<T> {
  if (value == null) throw new errors.InvalidArgumentError(`${parameter} needs a value.`);
  return value;
}
/** Encode an identifier as one non-traversing path segment. The message names the parameter. */
export function segment(value: unknown, parameter: string): string {
  // The declared type rules this out, but a caller in JavaScript can still pass a null or a number.
  if (typeof value !== "string")
    throw new errors.InvalidArgumentError(`${parameter} must be a string.`);
  if (value === "" || value === "." || value === "..")
    throw new errors.InvalidArgumentError(`${parameter} cannot be empty, "." or "..".`);
  return encodeURIComponent(value);
}
/** Say whether a check of the runtime or the HTTP library lets a value through. */
function passes(check: () => void): boolean {
  try {
    check();
    return true;
  } catch {
    return false;
  }
}
/** Say whether a host is one of the loopback hosts that local testing uses. */
function loopback(host: string): boolean {
  if (host === "localhost" || host.endsWith(".localhost") || host === "[::1]") return true;
  return isIP(host) === 4 && host.startsWith("127.") && host !== "127.0.0.0";
}
/** Read the endpoint, and require TLS unless it is a loopback host. No message quotes the URL. */
function baseAddress(address: unknown): URL {
  // The parser's own error carries the whole URL, so the SDK asks first and raises its own.
  if (typeof address !== "string" || !URL.canParse(address))
    throw new errors.InvalidArgumentError("baseUrl must be an absolute URL.");
  const url = new URL(address);
  // The client would otherwise drop these unsaid: a request has the key and its own query.
  if (url.username || url.password || url.search || url.hash)
    throw new errors.InvalidArgumentError(
      "baseUrl cannot have credentials, a query or a fragment.",
    );
  if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback(url.hostname)))
    throw new errors.InvalidArgumentError("baseUrl requires HTTPS outside loopback.");
  return url;
}
/** Refuse a key that would be sent as an empty credential and come back as an unexplained 401. */
function usableKey(apiKey: unknown): string {
  // The declared type rules these out, but a caller in JavaScript can still pass them.
  if (typeof apiKey !== "string" || apiKey === "")
    throw new errors.InvalidArgumentError("The API key must be a non-empty string.");
  // A key read from a file often ends in a line break, which no header can hold.
  const sendable = passes(() => {
    validateHeaderValue("authorization", "Bearer " + apiKey);
  });
  if (!sendable)
    throw new errors.InvalidArgumentError(
      "The API key has a character that cannot be sent in a header.",
    );
  return apiKey;
}
// The timers of Node.js wait at most this long, and run a longer wait as one millisecond.
const longestTimeout = 2_147_483_647;
/** Take a deadline in milliseconds, which has to be one a timer can wait for. */
function deadline(name: string, value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
    throw new errors.InvalidArgumentError(`${name} must be a finite number above zero.`);
  if (value > longestTimeout)
    throw new errors.InvalidArgumentError(
      `${name} cannot be more than ${String(longestTimeout)} milliseconds.`,
    );
  return value;
}
/** Resolve the endpoint and millisecond deadlines for a new client. */
export function settings(options: EcourierClientOptions) {
  return {
    base: baseAddress(options.baseUrl ?? "https://api.ecourier.io/v1"),
    requestTimeout: deadline("requestTimeout", options.requestTimeout ?? 100_000),
    connectTimeout: deadline("connectTimeout", options.connectTimeout ?? 10_000),
  };
}
/** Resolve paths and repeated query parameters within the configured API prefix. */
function requestUrl(base: URL, path: unknown, query: RequestOptions["query"]): URL {
  if (typeof path !== "string") throw new errors.InvalidArgumentError("path must be a string.");
  const root = base.pathname.replace(/\/$/u, "");
  const url = new URL(root + "/" + path.replace(/^\/+/, ""), base.origin);
  if (url.origin !== base.origin || !(url.pathname + "/").startsWith(root + "/"))
    throw new errors.InvalidArgumentError("The path must stay within the configured API base URL.");
  for (const [name, values] of Object.entries(query ?? {})) {
    for (const value of typeof values === "string" ? [values] : values)
      url.searchParams.append(name, value);
  }
  return url;
}
/** Add one header of the caller's. A refusal names the header, and never its value. */
function addHeader(headers: Headers, name: string, value: unknown): void {
  const named = passes(() => {
    validateHeaderName(name);
  });
  if (!named) throw new errors.InvalidArgumentError("A header has a name that cannot be sent.");
  // A null would otherwise be sent as the word "null".
  const added =
    typeof value === "string" &&
    passes(() => {
      validateHeaderValue(name, value);
      headers.set(name, value);
    });
  if (!added)
    throw new errors.InvalidArgumentError(`The header ${name} has a value that cannot be sent.`);
}
/** Validate values before adding credentials and the SDK product tokens. */
function requestHeaders(key: string, values: RequestOptions["headers"]): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries<unknown>(values ?? {}))
    addHeader(headers, name, value);
  // The client's own headers win over a caller's, whatever the case of the name. Undici would
  // send a caller's Host in place of the one for the base URL, so that one is dropped.
  headers.delete("host");
  headers.set("authorization", "Bearer " + key);
  headers.set("user-agent", userAgent);
  return headers;
}
/** Issue one request and expose the incoming body with backpressure. */
async function sendOnce(
  agent: Agent,
  url: URL,
  method: string,
  headers: Headers,
  body: FormData | string | Uint8Array | null,
  signal: AbortSignal,
): Promise<Response> {
  // Use request() so a 421 or redirect is returned without Fetch replaying the request.
  const reply = await agent.request({
    origin: url.origin,
    path: url.pathname + url.search,
    // Undici accepts HTTP method tokens at runtime, beyond the standard verbs in its declaration.
    method: method.toUpperCase() as Dispatcher.HttpMethod,
    headers: Object.fromEntries(headers),
    body,
    signal,
    // Even a conventionally idempotent request must never be retried by the SDK.
    idempotent: false,
  });
  const received = new Headers();
  for (const [name, values] of Object.entries(reply.headers)) {
    if (values !== undefined)
      for (const value of typeof values === "string" ? [values] : values)
        received.append(name, value);
  }
  const empty = method.toUpperCase() === "HEAD" || [204, 205, 304].includes(reply.statusCode);
  if (empty) await reply.body.dump();
  // Measure backpressure at the HTTP source instead of queueing a second buffer of chunks.
  const stream = empty ? null : Readable.toWeb(reply.body, { strategy: { highWaterMark: 0 } });
  return new Response(stream, { status: reply.statusCode, headers: received });
}
/** Say whether a method is an HTTP token, which is all that a request line can carry. */
function token(method: unknown): method is string {
  return typeof method === "string" && /^[!#$%&'*+.^_`|~A-Za-z0-9-]+$/u.test(method);
}
/** A reply from the connection. `text` is its whole body where the SDK read it, else empty. */
interface Reply {
  response: Response;
  text: string;
}
/** Read the whole body from the connection, and keep a response whose body is still unread. */
async function buffered(response: Response): Promise<Reply> {
  // Read the network stream once, under the deadline. Errors give this copy to the caller unread.
  const bytes = response.body === null ? null : await response.arrayBuffer();
  return {
    text: bytes === null ? "" : new TextDecoder().decode(bytes),
    response: new Response(bytes, { status: response.status, headers: response.headers }),
  };
}
/** What a resource sends: a caller's options, or a request model for the JSON body. */
interface ResourceRequest extends RequestOptions {
  /** A request model in the SDK's casing. Its fields are sent under their wire names. */
  payload?: unknown;
  /** The method's parameter that the model is, where it is one. A refusal starts its path there. */
  argument?: string;
}
/** Give the JSON of a request. Every JSON body passes through wire() once: a model to rename its
 * fields, and a caller's own JSON to check that it holds JSON values alone. */
function jsonBody(options: ResourceRequest): JsonValue | undefined {
  if (options.payload !== undefined) return wire(options.payload, true, options.argument);
  return options.json === undefined ? undefined : wire(options.json, false, "json");
}
/** Say what kind of failure the connection had. Its own text can hold the name of a host. */
function failure(cause: unknown): string {
  if (!(cause instanceof Error)) return "The HTTP request failed.";
  // Node.js tells most of its errors apart by a code, and names them all "Error".
  const kind = "code" in cause && typeof cause.code === "string" ? cause.code : cause.name;
  const outcome = cause.name.endsWith("TimeoutError") ? "timed out" : "failed";
  return `The HTTP request ${outcome} (${kind}).`;
}

const statuses = new Map<number, typeof errors.EcourierError>([
  [400, errors.BadRequestError],
  [401, errors.AuthenticationError],
  [402, errors.PaymentRequiredError],
  [403, errors.ForbiddenError],
  [404, errors.NotFoundError],
  [410, errors.GoneError],
  [424, errors.FailedDependencyError],
]);
/** Read server diagnostics independently and redact credentials before exposing them. */
function statusError(response: Response, text: string, key: string): errors.EcourierError {
  let parsed: unknown;
  try {
    // Error payloads can have any JSON shape.
    parsed = JSON.parse(text) as unknown;
  } catch {
    /* Proxies can send an HTML body with an HTTP error. */
  }
  const data = isRecord(parsed) ? parsed : {};
  const redact = (value: string) => value.replaceAll(key, () => "[redacted]");
  const message =
    typeof data["message"] === "string"
      ? redact(data["message"])
      : `Request failed with status ${String(response.status)}.`;
  const errorCode = typeof data["code"] === "string" ? redact(data["code"]) : null;
  if (response.status === 422) {
    const fields = data["errors"];
    const entries: [string, string[]][] = [];
    if (isRecord(fields))
      for (const [name, messages] of Object.entries(fields)) {
        if (
          Array.isArray(messages) &&
          messages.every((value: unknown): value is string => typeof value === "string")
        )
          entries.push([redact(name), messages.map(redact)]);
      }
    return new errors.ValidationError(message, response, {
      errorCode,
      errors: Object.fromEntries(entries),
    });
  }
  const ErrorType = statuses.get(response.status) ?? errors.EcourierError;
  return new ErrorType(message, response, { errorCode });
}
/** Send authenticated requests through a single connection pool. */
export class Transport {
  readonly #key: string;
  readonly #base: URL;
  readonly #deadline: number;
  readonly #agent: Agent;
  #closed = false;
  /** Configure the endpoint and both deadlines once for the client. */
  constructor(apiKey: string, options: EcourierClientOptions) {
    this.#key = usableKey(apiKey);
    const config = settings(options);
    this.#base = config.base;
    this.#deadline = config.requestTimeout;
    // Configuration requires separate connect and stream-inactivity timeouts.
    this.#agent = new Agent({
      connect: { timeout: config.connectTimeout },
      headersTimeout: config.requestTimeout,
      bodyTimeout: config.requestTimeout,
    });
  }
  /** Terminate pooled connections, including ones with unread bodies. */
  close() {
    this.#closed = true;
    return this.#agent.destroy();
  }
  /** Talk to the connection: send one request, and read the body where the SDK needs it whole. */
  async #exchange(
    method: string,
    url: URL,
    headers: Headers,
    body: FormData | string | Uint8Array | null,
    whole: boolean,
  ): Promise<Reply> {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      // The reason reaches the caller as the cause, and says that the deadline ended the request.
      controller.abort(new DOMException("The request deadline passed.", "TimeoutError"));
    }, this.#deadline);
    try {
      const response = await sendOnce(this.#agent, url, method, headers, body, controller.signal);
      // The body of an error is read in every method, so that its message is the server's.
      if (whole || !response.ok) return await buffered(response);
      return { response, text: "" };
    } catch (cause) {
      // Undici checks request options that the SDK cannot check first, such as a Content-Length
      // header that does not match the body.
      if (
        cause instanceof undiciErrors.InvalidArgumentError ||
        cause instanceof undiciErrors.RequestContentLengthMismatchError
      ) {
        throw new errors.InvalidArgumentError(
          "The HTTP library cannot send these request options.",
        );
      }
      // Only the connection is used in this block. Whatever else fails here is the network:
      // a closed socket, a timeout, or a reply that undici cannot read. No list of codes decides.
      throw new errors.NetworkError(failure(cause), { cause });
    } finally {
      clearTimeout(timeout);
    }
  }
  /** Check what the caller passed, make the exchange, and raise the error for a status. */
  async #send(
    method: string,
    path: string,
    options: ResourceRequest,
    whole: boolean,
    form?: FormData,
  ): Promise<Reply> {
    // Undici reports a destroyed Agent from inside the request, where every other failure is the
    // network's. A call on a closed client can never work, so it is refused here, with undici's
    // own error for it, and a caller who retries on NetworkError does not retry it.
    if (this.#closed) throw new undiciErrors.ClientDestroyedError("The client is closed.");
    const url = requestUrl(this.#base, path, options.query);
    if (options.body !== undefined && options.json !== undefined)
      throw new errors.InvalidArgumentError("Supply either json or body.");
    if (!token(method)) throw new errors.InvalidArgumentError("method must be an HTTP token.");
    const headers = requestHeaders(this.#key, options.headers);
    let body: FormData | string | Uint8Array | null = form ?? options.body ?? null;
    const json = jsonBody(options);
    if (json !== undefined) {
      body = JSON.stringify(json);
      if (!headers.has("content-type")) headers.set("content-type", "application/json");
    }
    const reply = await this.#exchange(method, url, headers, body, whole);
    // From here on the body has arrived, so nothing below is a failure of the network.
    if (!reply.response.ok) throw statusError(reply.response, reply.text, this.#key);
    return reply;
  }
  /** Return the successful response with its body readable by the caller. */
  async raw(method: string, path: string, options: RequestOptions = {}): Promise<Response> {
    const reply = await this.#send(method, path, options, false);
    return reply.response;
  }
  /** Deliver the body at headers and release the whole-request deadline for streaming. */
  async stream(path: string, options: RequestOptions = {}): Promise<ReadableStream<Uint8Array>> {
    const reply = await this.#send("GET", path, options, false);
    return (
      // The global Fetch body emits bytes; Node 22 types leave its chunks unspecified.
      (reply.response.body as ReadableStream<Uint8Array> | null) ??
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.close();
        },
      })
    );
  }
  /** Consume an empty or unused DELETE response within the request deadline. */
  async remove(path: string): Promise<void> {
    await this.#send("DELETE", path, {}, true);
  }
  /** Read and decode a complete response under the request deadline. */
  async model<T>(
    method: string,
    path: string,
    options: ResourceRequest,
    decode: (value: unknown, field: string, response: Response) => T,
    form?: FormData,
  ): Promise<T> {
    const reply = await this.#send(method, path, options, true, form);
    return decode(readJson(reply.text, reply.response), "response", reply.response);
  }
}
