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
/** A successful response omitted a required field. */
export class MissingResponseFieldError extends Error {
  /** Name of the nearest public model containing the missing field. */
  readonly dataClass: string;
  /** Wire name of the missing field, including its location for page metadata. */
  readonly field: string;
  /** Identify the model and field that could not be read.
   * @param dataClass - Public type containing the missing field.
   * @param field - Wire name, including the location for page metadata.
   */
  constructor(dataClass: string, field: string) {
    super(`Missing ${dataClass} field ${field}.`);
    this.name = new.target.name;
    this.dataClass = dataClass;
    this.field = field;
  }
}
/** The complete successful response could not be read as its expected type. */
export class InvalidResponseError extends Error {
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
