import { webhookFixture } from "./webhook.mjs";
import * as sdk from "../dist/index.js";
import { camel, fields, keys, requireAt, safeError } from "./compare.mjs";
import { serve } from "./server.mjs";

const errors = new Map([
  ["api", sdk.EcourierError],
  ["bad_request", sdk.BadRequestError],
  ["authentication", sdk.AuthenticationError],
  ["payment_required", sdk.PaymentRequiredError],
  ["forbidden", sdk.ForbiddenError],
  ["not_found", sdk.NotFoundError],
  ["gone", sdk.GoneError],
  ["validation", sdk.ValidationError],
  ["failed_dependency", sdk.FailedDependencyError],
  ["rate_limit_exceeded", sdk.RateLimitExceededError],
  ["unexpected_response", sdk.UnexpectedResponseError],
  ["missing_response_field", sdk.MissingResponseFieldError],
  ["invalid_response_field", sdk.InvalidResponseFieldError],
  ["network", sdk.NetworkError],
  ["invalid_argument", sdk.InvalidArgumentError],
]);

function modelInput(value, file) {
  if (Array.isArray(value)) return value.map((item) => modelInput(item, file));
  if (value === null || typeof value !== "object") return value;
  if (Object.keys(value).length === 1 && Object.hasOwn(value, "file")) return file(value.file);
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [camel(key), modelInput(item, file)]),
  );
}

function prepare(fixture, operations, file) {
  if (fixture.request) {
    keys(fixture.request, ["method", "path", "query", "headers", "json", "body"], "request");
    const { method, path, body, ...options } = fixture.request;
    if (body) {
      keys(body, ["file"], "request.body");
      options.body = file(body.file);
    }
    return (client) => client.request(method, path, options);
  }
  const operation = operations[fixture.operation];
  requireAt(Object.hasOwn(operations, fixture.operation) && !operation.excluded, "operation");
  const call = fixture.call;
  keys(call, ["args", "raw", "page", "take"], "call");
  keys(call.args, Object.keys(operation.params), "call.args");
  if (call.raw) requireAt(operation.raw, "call.raw");
  if ("page" in call || "take" in call) requireAt(operation.returns === "paginated", "call");
  const positional = [];
  const options = {};
  for (const [name, param] of Object.entries(operation.params)) {
    const value = modelInput(call.args[name], file);
    if (param.required || param.in === "path") {
      requireAt(value !== undefined, "call.args." + name);
      positional.push(value);
    } else if (value !== undefined)
      options[name] = name === "createdFrom" || name === "createdTo" ? new Date(value) : value;
  }
  if (Object.keys(options).length) positional.push(options);
  return async (client) => {
    const method = call.raw ? operation.raw : operation.method;
    const result = await client[operation.resource][method](...positional);
    if (operation.returns !== "paginated") return result;
    if ("page" in call) return result.page(call.page);
    const items = [];
    if (call.take !== 0) {
      for await (const item of result.items()) {
        items.push(item);
        if (items.length === call.take) break;
      }
    }
    return items;
  };
}

async function responseFields(expected, response, path) {
  keys(expected, ["status", "json"], path);
  requireAt(response instanceof Response, path);
  for (const [key, value] of Object.entries(expected)) {
    if (key === "status") fields(value, response.status, path + ".status");
    else {
      let json;
      try {
        json = await response.json();
      } catch {
        requireAt(false, path + ".json", "unreadable response");
      }
      fields(value, json, path + ".json");
    }
  }
}

async function checkError(expected, error) {
  keys(
    expected,
    [
      "type",
      "status",
      "code",
      "message",
      "fields",
      "response",
      "field",
      "dataClass",
      "retryAfter",
      "limit",
      "remaining",
      "resetsAt",
    ],
    "expect.error",
  );
  requireAt(error.constructor === errors.get(expected.type), "expect.error.type", error.name);
  for (const [key, value] of Object.entries(expected)) {
    const path = "expect.error." + key;
    if (key === "type") continue;
    if (key === "response") await responseFields(value, error.response, path);
    else {
      const member = { code: "errorCode", fields: "errors" }[key] ?? key;
      requireAt(member in error, path);
      fields(value, error[member], path);
    }
  }
}

async function checkOutcome(expected, result, error, file) {
  const [kind] = Object.keys(expected);
  if (error) safeError(error);
  if (kind === "error") {
    requireAt(error, "expect.error", "call succeeded");
    return checkError(expected.error, error);
  }
  const path = kind ? "expect." + kind : "expect";
  requireAt(!error, path, error?.message);
  if (!kind) requireAt(result === undefined, path);
  else if (kind === "response") await responseFields(expected.response, result, path);
  else if (kind === "stream") {
    requireAt(result instanceof ReadableStream, path);
    const bytes = Buffer.from(await new Response(result).arrayBuffer());
    requireAt(bytes.equals(file(expected.stream.file)), path);
  } else fields(expected[kind], result, path, true);
}

export async function runFixture(fixture, operations, file) {
  if (fixture.webhook) return webhookFixture(fixture, file);
  keys(fixture, [
    "operation",
    "description",
    "call",
    "exchanges",
    "expect",
    "outside_spec",
    "request",
  ]);
  keys(fixture.expect, ["result", "items", "page", "response", "stream", "error"], "expect");
  requireAt(Object.keys(fixture.expect).length <= 1, "expect");
  if (fixture.expect.page) {
    keys(
      fixture.expect.page,
      ["items", "total", "currentPage", "lastPage", "perPage"],
      "expect.page",
    );
  }
  if (fixture.expect.stream) keys(fixture.expect.stream, ["file"], "expect.stream");
  const invoke = prepare(fixture, operations, file);
  const server = await serve(fixture.exchanges, file);
  const client = new sdk.EcourierClient("test-api-key", { baseUrl: server.baseUrl });
  try {
    let result;
    let error;
    try {
      result = await invoke(client);
    } catch (caught) {
      error = caught;
    }
    server.verify();
    await checkOutcome(fixture.expect, result, error, file);
  } finally {
    await client.close();
    await server.close();
  }
}
