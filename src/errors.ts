/** Machine-readable details returned with an API error. */
export interface EcourierErrorOptions {
  /** The service's code, for example Billing.InsufficientBalance. */
  errorCode?: string | null;
}
/** Field diagnostics returned for a rejected payload. */
export interface ValidationErrorOptions extends EcourierErrorOptions {
  /** Messages keyed by the wire name of the offending field. */
  errors?: Record<string, string[]>;
}
/** An HTTP response outside the successful 2xx range. */
export class EcourierError extends Error {
  readonly #response: Response;
  /** The exact status sent by the server. */
  readonly status: number;
  /** The service's machine-readable code, if supplied. */
  readonly errorCode: string | null;
  /** The original HTTP response with its body available to read once. */
  get response(): Response {
    return this.#response;
  }
  /** Create an API error from a message, response and optional service code.
   * @param message - Human-readable error message.
   * @param response - HTTP response that caused the error.
   * @param options - Optional machine-readable service code.
   */
  constructor(message: string, response: Response, options: EcourierErrorOptions = {}) {
    super(message);
    this.name = new.target.name;
    this.#response = response;
    this.status = response.status;
    this.errorCode = options.errorCode ?? null;
  }
}
/** 400 — the API rejected the request. */
export class BadRequestError extends EcourierError {}
/** 401 — the API key could not be authenticated. */
export class AuthenticationError extends EcourierError {}
/** 402 — payment is required for this operation. */
export class PaymentRequiredError extends EcourierError {}
/** 403 — the key lacks permission. */
export class ForbiddenError extends EcourierError {}
/** 404 — the requested resource could not be found. */
export class NotFoundError extends EcourierError {}
/** 410 — the resource is no longer available. */
export class GoneError extends EcourierError {}
/** 424 — an upstream dependency failed. */
export class FailedDependencyError extends EcourierError {}
/** A 422 response describing validation failures. */
export class ValidationError extends EcourierError {
  /** Messages for each field, using the field names sent on the wire. */
  readonly errors: Record<string, string[]>;
  /** Create a validation error with the server's field diagnostics.
   * @param message - Human-readable validation message.
   * @param response - HTTP response that rejected the submitted values.
   * @param options - Service code and messages keyed by field name.
   */
  constructor(message: string, response: Response, options: ValidationErrorOptions = {}) {
    super(message, response, options);
    this.errors = options.errors ?? {};
  }
}
/** Read a header as a whole number written in digits alone. Null for any other value. */
function wholeNumber(response: Response, header: string): number | null {
  const value = response.headers.get(header);
  if (value === null || !/^[0-9]+$/u.test(value)) return null;
  const number = Number(value);
  // More digits than a JavaScript number holds exactly would come out as another number.
  return Number.isSafeInteger(number) ? number : null;
}
/** Read a header as the point in time it gives in whole seconds since 1970. */
function pointInTime(response: Response, header: string): Date | null {
  const seconds = wholeNumber(response, header);
  if (seconds === null) return null;
  const time = new Date(seconds * 1000);
  // A Date holds no time past the year 275760, and gives an invalid one for it.
  return Number.isFinite(time.getTime()) ? time : null;
}
/** A 429 response: the team sent more requests in a minute than its limit. The SDK does not
 * send the request again. Wait `retryAfter` seconds before the next one. */
export class RateLimitExceededError extends EcourierError {
  /** Seconds until the API takes a request from the team again, from the Retry-After header.
   * Null when the response has no such header, or one that is not a whole number. */
  readonly retryAfter: number | null;
  /** Requests the team can make in a minute, from the X-RateLimit-Limit header. Null when the
   * response has no such header, or one that is not a whole number. */
  readonly limit: number | null;
  /** Requests the team has left in the current minute, from the X-RateLimit-Remaining header.
   * Null when the response has no such header, or one that is not a whole number. */
  readonly remaining: number | null;
  /** When the limit resets, from the X-RateLimit-Reset header. Null when the response has no
   * such header, or one that is not a whole number of seconds since 1970. */
  readonly resetsAt: Date | null;
  /** Create a rate limit error. Its four members are read from the headers of the response.
   * @param message - Human-readable error message.
   * @param response - HTTP response that caused the error, with its rate limit headers.
   * @param options - Optional machine-readable service code.
   */
  constructor(message: string, response: Response, options: EcourierErrorOptions = {}) {
    super(message, response, options);
    this.retryAfter = wholeNumber(response, "Retry-After");
    this.limit = wholeNumber(response, "X-RateLimit-Limit");
    this.remaining = wholeNumber(response, "X-RateLimit-Remaining");
    this.resetsAt = pointInTime(response, "X-RateLimit-Reset");
  }
}
/** A successful response that the SDK could not read as the type its method returns: a body
 * that is not JSON, or not a JSON object. The two errors for one field extend it. */
export class UnexpectedResponseError extends Error {
  readonly #response: Response;
  /** The successful HTTP response with the body available to read once. */
  get response(): Response {
    return this.#response;
  }
  /** Create a decoding error, retaining the response and optional parser cause.
   * @param message - Description of what could not be read.
   * @param response - Completed successful HTTP response.
   * @param options - Optional error details.
   * @param options.cause - Underlying parser error, if present.
   */
  constructor(message: string, response: Response, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
    this.#response = response;
  }
}
/** A successful response omitted a required field. */
export class MissingResponseFieldError extends UnexpectedResponseError {
  /** Name of the nearest public model containing the missing field. Page, for a page of a list. */
  readonly dataClass: string;
  /** Wire name of the missing field, including its location for page metadata. */
  readonly field: string;
  /** Identify the model and field that could not be read.
   * @param dataClass - Public type containing the missing field.
   * @param field - Wire name, including the location for page metadata.
   * @param response - Completed successful HTTP response.
   */
  constructor(dataClass: string, field: string, response: Response) {
    super(`Missing ${dataClass} field ${field}.`, response);
    this.dataClass = dataClass;
    this.field = field;
  }
}
/** A successful response has a value that its field's type cannot hold, such as a number where
 * a string belongs, or a timestamp that cannot be read. */
export class InvalidResponseFieldError extends UnexpectedResponseError {
  /** Name of the nearest public model containing the field. Page, for a page of a list. */
  readonly dataClass: string;
  /** Wire name of the field, including its location for page metadata. For an item of the
   * wrong type in a list, the list. */
  readonly field: string;
  /** Identify the model and field whose value could not be read.
   * @param dataClass - Public type containing the field.
   * @param field - Wire name, including the location for page metadata.
   * @param response - Completed successful HTTP response.
   * @param options - Optional error details.
   * @param options.cause - Underlying parser error, if present.
   */
  constructor(dataClass: string, field: string, response: Response, options?: { cause?: unknown }) {
    super(`Cannot read ${dataClass} field ${field}.`, response, options);
    this.dataClass = dataClass;
    this.field = field;
  }
}
/** A connection or timeout failure, with the underlying error as its cause. */
export class NetworkError extends Error {
  /** Create a network failure with an optional underlying cause.
   * @param message - Description of the network failure.
   * @param options - Optional error details.
   * @param options.cause - Underlying connection or timeout error.
   */
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}
/** The supplied argument cannot be used to make a request or read a webhook. */
export class InvalidArgumentError extends TypeError {
  /** Create an argument error with an optional underlying cause.
   * @param message - Description of the invalid argument.
   * @param options - Optional error details.
   * @param options.cause - Underlying parser or argument error.
   */
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}
