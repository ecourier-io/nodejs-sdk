import test from "node:test";
import assert from "node:assert/strict";
import { createRequire, syncBuiltinESMExports } from "node:module";
import crypto from "node:crypto";
import { inspect, format } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { once } from "node:events";
import { createServer } from "node:net";
import { errors as undiciErrors } from "undici";
import * as sdk from "../dist/index.js";
import { settings } from "../dist/transport.js";
import { sdkVersion } from "../dist/version.js";
import { localServer } from "./local.mjs";

const require = createRequire(import.meta.url);
const key = "test-api-key";
const secret = "test-webhook-secret";

test("the client uses the versioned endpoint and finite millisecond deadlines", () => {
  const defaults = settings({});
  assert.equal(defaults.base.href, "https://api.ecourier.io/v1");
  assert.equal(defaults.requestTimeout, 100_000);
  assert.equal(defaults.connectTimeout, 10_000);
  assert.deepEqual(
    settings({ baseUrl: "http://localhost/v2", connectTimeout: 125, requestTimeout: 350 }),
    { base: new URL("http://localhost/v2"), connectTimeout: 125, requestTimeout: 350 },
  );
});

for (const host of ["localhost", "app.localhost", "127.0.0.1", "127.255.255.255", "[::1]"]) {
  test("plain HTTP is accepted for the loopback host " + host, async () => {
    await new sdk.EcourierClient(key, { baseUrl: "http://" + host + "/v1" }).close();
  });
}

const notLoopback = [
  "example.com",
  "localhost.example.com",
  "127.0.0.1.example.com",
  "notlocalhost",
  "128.0.0.1",
  "0.0.0.0",
  "[::2]",
];
for (const host of notLoopback) {
  test("plain HTTP is refused for " + host + ", which is not loopback", () => {
    assert.throws(
      () => new sdk.EcourierClient(key, { baseUrl: "http://" + host + "/v1" }),
      sdk.InvalidArgumentError,
    );
  });
}

const notEndpoints = {
  "that is not a URL": "api.ecourier.io/v1",
  "with a port that is not a number": "https://localhost:port/v1",
  "that is not a string": 42,
  "with credentials": "https://user:password@localhost/v1",
  "with a query": "https://localhost/v1?mode=test",
  "with a fragment": "https://localhost/v1#top",
  "of another scheme": "ftp://localhost/v1",
};
for (const [kind, baseUrl] of Object.entries(notEndpoints)) {
  test("a client is not made from a base URL " + kind, () => {
    assert.throws(() => new sdk.EcourierClient(key, { baseUrl }), sdk.InvalidArgumentError);
  });
}

for (const apiKey of ["key\n", "key\r\nExample: injected", "key\u0000", "key \u{1F6B2}"]) {
  test("a client is not made from the key " + JSON.stringify(apiKey), () => {
    assert.throws(() => new sdk.EcourierClient(apiKey), {
      name: "InvalidArgumentError",
      message: "The API key has a character that cannot be sent in a header.",
    });
  });
}

for (const option of ["connectTimeout", "requestTimeout"]) {
  test("a client is not made from a " + option + " longer than a timer waits", async () => {
    assert.throws(() => new sdk.EcourierClient(key, { [option]: 2 ** 31 }), {
      name: "InvalidArgumentError",
      message: option + " cannot be more than 2147483647 milliseconds.",
    });
    await new sdk.EcourierClient(key, { [option]: 2 ** 31 - 1 }).close();
  });
}

test("a client is not made from an API key or a timeout it cannot use", () => {
  for (const apiKey of ["", undefined, null, 42]) {
    assert.throws(() => new sdk.EcourierClient(apiKey), sdk.InvalidArgumentError);
  }
  for (const option of ["connectTimeout", "requestTimeout"]) {
    for (const value of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, "5"]) {
      assert.throws(() => new sdk.EcourierClient(key, { [option]: value }), {
        name: "InvalidArgumentError",
        message: option + " must be a finite number above zero.",
      });
    }
  }
});

test("User-Agent identifies the runtime and pooled connections are reused", async (context) => {
  const connections = new Set();
  const agents = [];
  const baseUrl = await localServer(context, (request, response) => {
    connections.add(request.socket);
    agents.push(request.headers["user-agent"]);
    response.end("ready");
  });
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  const family =
    {
      linux: "Linux",
      win32: "Windows",
      darwin: "Darwin",
      netbsd: "BSD",
      freebsd: "BSD",
      openbsd: "BSD",
      sunos: "Solaris",
    }[process.platform] ?? "Unknown";
  const version = require("../package.json").version;
  const library = require("undici/package.json").version;
  assert.equal(sdkVersion, version);
  const token = `ecourier-nodejs-sdk/${version} (Node.js ${process.versions.node}; ${family})`;
  for (let index = 0; index < 5; index++) {
    const response = await client.request("GET", "/");
    assert.equal(await response.text(), "ready");
  }
  assert.deepEqual(agents, Array(5).fill(token + " undici/" + library));
  assert.ok(connections.size < 5);
});

const apiErrors = [
  sdk.EcourierError,
  sdk.BadRequestError,
  sdk.AuthenticationError,
  sdk.PaymentRequiredError,
  sdk.ForbiddenError,
  sdk.NotFoundError,
  sdk.GoneError,
  sdk.ValidationError,
  sdk.FailedDependencyError,
  sdk.RateLimitExceededError,
];
for (const Type of apiErrors) {
  test("a caller can make a " + Type.name + " from a message and a response", () => {
    const response = new Response("reason", { status: 418 });
    const error = new Type("Unavailable", response, { errorCode: "billing" });
    assert.ok(error instanceof sdk.EcourierError);
    assert.equal(String(error), Type.name + ": Unavailable");
    assert.equal(error.status, 418);
    assert.equal(error.errorCode, "billing");
    assert.equal(error.response, response);
    assert.equal(new Type("Unavailable", response).errorCode, null);
  });
}

test("a ValidationError a caller makes has the field errors it was given, or none", () => {
  const response = new Response("reason", { status: 422 });
  const fields = { name: ["Required"] };
  assert.deepEqual(new sdk.ValidationError("Invalid", response, { errors: fields }).errors, fields);
  assert.deepEqual(new sdk.ValidationError("Invalid", response).errors, {});
});

test("a RateLimitExceededError a caller makes reads its members from the headers", () => {
  const headers = {
    "Retry-After": "42",
    "X-RateLimit-Limit": "300",
    "X-RateLimit-Remaining": "7",
    "X-RateLimit-Reset": "1796979642",
  };
  const error = new sdk.RateLimitExceededError("Slow down", new Response(null, { headers }));
  assert.equal(error.retryAfter, 42);
  assert.equal(error.limit, 300);
  assert.equal(error.remaining, 7);
  assert.deepEqual(error.resetsAt, new Date("2026-12-11T09:00:42Z"));
});

test("a RateLimitExceededError made from a response without the headers has empty members", () => {
  const error = new sdk.RateLimitExceededError("Slow down", new Response(null, { status: 429 }));
  assert.equal(error.retryAfter, null);
  assert.equal(error.limit, null);
  assert.equal(error.remaining, null);
  assert.equal(error.resetsAt, null);
});

test("rate limit bounds apply to each member independently", () => {
  const headers = {
    "Retry-After": "9007199254740991",
    "X-RateLimit-Limit": "9007199254740992",
    "X-RateLimit-Remaining": "9007199254740991",
    "X-RateLimit-Reset": "8640000000000",
  };
  const error = new sdk.RateLimitExceededError("Slow down", new Response(null, { headers }));
  assert.equal(error.retryAfter, Number.MAX_SAFE_INTEGER);
  assert.equal(error.limit, null);
  assert.equal(error.remaining, Number.MAX_SAFE_INTEGER);
  assert.equal(error.resetsAt.getTime(), 8640000000000000);
  assert.equal(error.response.headers.get("X-RateLimit-Limit"), headers["X-RateLimit-Limit"]);
});

test("a rate limit header with more digits than a number holds leaves its member empty", () => {
  const headers = { "Retry-After": "9007199254740993" };
  const error = new sdk.RateLimitExceededError("Slow down", new Response(null, { headers }));
  assert.equal(error.retryAfter, null);
});

test("a rate limit reset later than a Date holds leaves resetsAt empty", () => {
  const headers = { "X-RateLimit-Reset": "8640000000001" };
  const error = new sdk.RateLimitExceededError("Slow down", new Response(null, { headers }));
  assert.equal(error.resetsAt, null);
});

test("a caller can make an UnexpectedResponseError from a message, a response and a cause", () => {
  const response = new Response("<html>", { status: 200 });
  const cause = new SyntaxError("Invalid JSON.");
  const error = new sdk.UnexpectedResponseError("Unreadable", response, { cause });
  assert.equal(String(error), "UnexpectedResponseError: Unreadable");
  assert.equal(error.response, response);
  assert.equal(error.cause, cause);
  assert.ok(!(error instanceof sdk.EcourierError));
});

test("a caller can make a MissingResponseFieldError from a type, a field and a response", () => {
  const response = new Response("{}", { status: 200 });
  const error = new sdk.MissingResponseFieldError("CompanyData", "name", response);
  assert.equal(error.name, "MissingResponseFieldError");
  assert.equal(error.dataClass, "CompanyData");
  assert.equal(error.field, "name");
  assert.equal(error.response, response);
  assert.match(error.message, /CompanyData.*name/u);
  assert.ok(error instanceof sdk.UnexpectedResponseError);
  assert.ok(!(error instanceof sdk.EcourierError));
});

test("a caller can make an InvalidResponseFieldError from a type, a field and a response", () => {
  const response = new Response('{"name":5}', { status: 200 });
  const cause = new RangeError("Not a time.");
  const error = new sdk.InvalidResponseFieldError("CompanyData", "name", response, { cause });
  assert.equal(error.name, "InvalidResponseFieldError");
  assert.equal(error.dataClass, "CompanyData");
  assert.equal(error.field, "name");
  assert.equal(error.response, response);
  assert.equal(error.cause, cause);
  assert.match(error.message, /CompanyData.*name/u);
  assert.ok(error instanceof sdk.UnexpectedResponseError);
  assert.ok(!(error instanceof sdk.EcourierError));
});

for (const Type of [sdk.NetworkError, sdk.InvalidArgumentError]) {
  test("a caller can make a " + Type.name + " from a message and a cause", () => {
    const cause = new Error("underlying connection failed");
    const error = new Type("Failed", { cause });
    assert.equal(String(error), Type.name + ": Failed");
    assert.equal(error.cause, cause);
    assert.equal(new Type("Failed").cause, undefined);
    assert.ok(!(error instanceof sdk.EcourierError));
  });
}

test("an InvalidArgumentError is a TypeError", () => {
  assert.ok(new sdk.InvalidArgumentError("Bad input") instanceof TypeError);
});

test("the message of an invalid field error names its type and field alone", async (context) => {
  const baseUrl = await localServer(context, (_, response) => response.end('{"id":4815162342}'));
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  await assert.rejects(client.companies.find("id"), (error) => {
    assert.equal(error.constructor, sdk.InvalidResponseFieldError);
    assert.match(error.message, /CompanyData.*\bid\b/u);
    for (const form of [error.message, inspect(error), String(error), JSON.stringify(error)]) {
      assert.ok(!form.includes("4815162342"));
    }
    return true;
  });
});

test("malformed or absent field errors yield an empty map", async (context) => {
  const replies = [{}, { errors: ["not a field map"] }];
  const baseUrl = await localServer(context, (_, response) => {
    response.writeHead(422);
    response.end(JSON.stringify(replies.shift()));
  });
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  for (let index = 0; index < 2; index++) {
    await assert.rejects(client.companies.find("id"), (error) => {
      assert.ok(error instanceof sdk.ValidationError);
      assert.deepEqual(error.errors, {});
      return true;
    });
  }
});

test("a stalled TLS handshake reaches the connect deadline", async (context) => {
  const sockets = new Set();
  const peer = createServer((socket) => sockets.add(socket));
  peer.listen(0, "127.0.0.1");
  await once(peer, "listening");
  context.after(() => {
    for (const socket of sockets) socket.destroy();
    return new Promise((resolve) => peer.close(resolve));
  });
  const baseUrl = "https://127.0.0.1:" + peer.address().port;
  const client = new sdk.EcourierClient(key, { baseUrl, connectTimeout: 75, requestTimeout: 5000 });
  context.after(() => client.close());
  await assert.rejects(client.request("GET", "/"), (error) => {
    assert.ok(error instanceof sdk.NetworkError);
    assert.equal(error.cause.code, "UND_ERR_CONNECT_TIMEOUT");
    return true;
  });
});

for (const status of [null, 200, 404]) {
  const stage = status ? "reading a " + status + " body" : "waiting for headers";
  test(
    "a timeout while " + stage + " preserves the underlying network failure",
    async (context) => {
      const baseUrl = await localServer(context, (_, response) => {
        if (status) {
          response.writeHead(status, { "Content-Length": 10 });
          response.write("half");
        }
      });
      const client = new sdk.EcourierClient(key, { baseUrl, requestTimeout: 100 });
      context.after(() => client.close());
      await assert.rejects(client.companies.find("id"), (error) => {
        assert.ok(error instanceof sdk.NetworkError);
        assert.ok(error.cause instanceof Error);
        assert.match(error.message, /timed out/u);
        const log = format(error);
        assert.match(log, /NetworkError:/u);
        assert.match(log, /\n\s+at /u);
        assert.ok(log.includes(error.cause.name));
        return true;
      });
    },
  );
}

const unreadable = {
  "that is not HTTP": "this is not http\r\n\r\n",
  "with headers larger than undici takes":
    "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nX-Pad: " + "a".repeat(40_000) + "\r\n\r\n{}",
};
for (const [kind, reply] of Object.entries(unreadable)) {
  test("a reply " + kind + " is a network failure with its cause", async (context) => {
    const sockets = new Set();
    const peer = createServer((socket) => {
      sockets.add(socket);
      socket.once("data", () => socket.write(reply));
    });
    peer.listen(0, "127.0.0.1");
    await once(peer, "listening");
    context.after(() => {
      for (const socket of sockets) socket.destroy();
      return new Promise((resolve) => peer.close(resolve));
    });
    const baseUrl = "http://127.0.0.1:" + peer.address().port;
    const client = new sdk.EcourierClient(key, { baseUrl, requestTimeout: 2000 });
    context.after(() => client.close());
    for (const call of [client.companies.find("id"), client.companies.get("id")]) {
      await assert.rejects(call, (error) => {
        assert.ok(error instanceof sdk.NetworkError);
        assert.ok(error.cause instanceof Error);
        return true;
      });
    }
  });
}

test("invalid JSON keeps the parser error without printing response bytes", async (context) => {
  const text = "customer data " + key;
  const baseUrl = await localServer(context, (_, response) => response.end(text));
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  let response;
  await assert.rejects(client.companies.find("id"), (error) => {
    assert.equal(error.constructor, sdk.UnexpectedResponseError);
    assert.ok(error.cause instanceof SyntaxError);
    for (const form of [error.message, inspect(error), String(error), JSON.stringify(error)]) {
      assert.ok(!form.includes("customer data") && !form.includes(key));
    }
    response = error.response;
    return true;
  });
  assert.equal(response.bodyUsed, false);
  assert.equal(await response.text(), text);
});

test("a download yields bytes early and outlives the request deadline", async (context) => {
  let finish;
  const baseUrl = await localServer(context, (_, response) => {
    response.write("first");
    finish = async () => {
      for (let index = 0; index < 8; index++) {
        await delay(35);
        response.write(".");
      }
      response.end("last");
    };
  });
  const client = new sdk.EcourierClient(key, { baseUrl, requestTimeout: 150 });
  context.after(() => client.close());
  const reader = (await client.documents.contentAsXml("id")).getReader();
  assert.equal(Buffer.from((await reader.read()).value).toString(), "first");
  const sending = finish();
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  await sending;
  assert.equal(Buffer.concat(chunks).toString(), "........last");
});

for (const kind of ["raw", "stream"]) {
  test("closing a client interrupts an unread " + kind + " response", async (context) => {
    const baseUrl = await localServer(context, (_, response) => response.write("partial"));
    const client = new sdk.EcourierClient(key, { baseUrl });
    const stream =
      kind === "raw"
        ? (await client.companies.get("id")).body
        : await client.documents.contentAsXml("id");
    await client.close();
    await assert.rejects(new Response(stream).text());
  });
}

test("client string forms keep credentials private", async () => {
  const client = new sdk.EcourierClient(key);
  try {
    for (const form of [inspect(client), String(client), JSON.stringify(client)]) {
      assert.ok(!form.includes(key));
    }
  } finally {
    await client.close();
  }
});

test("document filters use UTC and preserve exact identifiers", async (context) => {
  const calls = [];
  const baseUrl = await localServer(context, (request, response) => {
    calls.push(new URL(request.url, baseUrl).searchParams);
    response.end(
      JSON.stringify({ data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 } }),
    );
  });
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  assert.throws(
    () => client.documents.list({ createdFrom: new Date(NaN) }),
    sdk.InvalidArgumentError,
  );
  await client.documents
    .list({
      ublId: ["0007,42", " 09 "],
      createdFrom: new Date("2026-03-05T13:00:00.100+02:00"),
      createdTo: new Date("2026-03-06T00:00:00Z"),
    })
    .page(1);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].getAll("filter[ubl_id][]"), ["0007,42", " 09 "]);
  assert.equal(calls[0].get("filter[created_from]"), "2026-03-05T11:00:00.1Z");
  assert.equal(calls[0].get("filter[created_to]"), "2026-03-06T00:00:00Z");
});

test("submission keys reject outer whitespace and preserve quoted spaces", async (context) => {
  const keys = [];
  const baseUrl = await localServer(context, (request, response) => {
    keys.push(request.headers["idempotency-key"]);
    response.end('{"id":"sent"}');
  });
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  const quoted = '" job,7 "';
  for (const send of [
    (options) => client.documents.sendJson("Peppol", {}, options),
    (options) => client.documents.sendXml("xml", "Peppol", "GLN", "1", "GLN", "2", options),
  ]) {
    for (const idempotencyKey of [" job", "job ", "\tjob", "job\t"]) {
      await assert.rejects(send({ idempotencyKey }), sdk.InvalidArgumentError);
    }
    await send({ idempotencyKey: quoted });
  }
  assert.deepEqual(keys, [quoted, quoted]);
});

test("invalid header values and non-JSON model fields fail before any request", async (context) => {
  let requests = 0;
  const baseUrl = await localServer(context, (_, response) => {
    requests++;
    response.end();
  });
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  await assert.rejects(
    client.companies.create({ name: "Example", companyNo: "42", country: new Date() }),
    sdk.InvalidArgumentError,
  );
  await assert.rejects(
    client.documents.sendXml("xml", "Peppol", "GLN", "1", "GLN", "2", {
      idempotencyKey: "bad\nkey",
    }),
    sdk.InvalidArgumentError,
  );
  await assert.rejects(
    client.request("GET", "/", { headers: { Example: "🚲" } }),
    sdk.InvalidArgumentError,
  );
  assert.equal(requests, 0);
});

test("verification compares in constant time and rejects array headers", (context) => {
  const compare = context.mock.method(crypto, "timingSafeEqual");
  syncBuiltinESMExports();
  try {
    const signature = crypto.createHmac("sha256", secret).update("bytes").digest("hex");
    assert.equal(sdk.WebhookSignature.verify("bytes", [signature], secret), false);
    assert.equal(sdk.WebhookSignature.verify("bytes", signature, secret), true);
    assert.equal(sdk.WebhookSignature.verify("other", signature, secret), false);
    assert.equal(compare.mock.callCount(), 2);
  } finally {
    compare.mock.restore();
    syncBuiltinESMExports();
  }
});

test("older webhook documents expose null scalars and empty arrays", () => {
  const event = sdk.WebhookEventFactory.fromRequestBody(
    JSON.stringify({
      event_id: "old",
      event: sdk.WebhookEventType.DocumentSendDelivered,
      payload: { document: {} },
    }),
  );
  assert.equal(event.occurredAt, null);
  assert.equal(event.document.webUrl, null);
  assert.equal(event.document.validation, null);
  assert.deepEqual(event.document.attempts, []);
});

test("a Host header from the caller does not replace the client's", async (context) => {
  const hosts = [];
  const baseUrl = await localServer(context, (request, response) => {
    hosts.push(request.headers.host);
    response.end();
  });
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  for (const name of ["Host", "hOsT"]) {
    await client.request("GET", "/", { headers: { [name]: "other.example" } });
  }
  assert.deepEqual(hosts, [new URL(baseUrl).host, new URL(baseUrl).host]);
});

test("a raw path must stay inside the version prefix", async (context) => {
  let requests = 0;
  const baseUrl = await localServer(context, (_, response) => {
    requests++;
    response.end();
  });
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  await assert.rejects(client.request("GET", "../other"), sdk.InvalidArgumentError);
  assert.equal(requests, 0);
});

test("a network failure says whether it was a timeout or a refused connection", async (context) => {
  const silent = await localServer(context, () => {});
  const closed = createServer();
  closed.listen(0, "127.0.0.1");
  await once(closed, "listening");
  const refusing = "http://127.0.0.1:" + closed.address().port + "/v1";
  await new Promise((resolve) => closed.close(resolve));
  const messages = [];
  for (const baseUrl of [silent, refusing]) {
    const client = new sdk.EcourierClient(key, { baseUrl, requestTimeout: 100 });
    context.after(() => client.close());
    await assert.rejects(client.companies.find("id"), (error) => {
      assert.ok(error instanceof sdk.NetworkError);
      assert.ok(!error.message.includes("127.0.0.1"));
      messages.push(error.message);
      return true;
    });
  }
  assert.match(messages[0], /timed out/u);
  assert.doesNotMatch(messages[1], /timed out/u);
  assert.match(messages[1], /ECONNREFUSED/u);
});

test("a download that sends nothing ends with an error of the stream", async (context) => {
  const baseUrl = await localServer(context, (_, response) => response.flushHeaders());
  const client = new sdk.EcourierClient(key, { baseUrl, requestTimeout: 100 });
  context.after(() => client.close());
  const stream = await client.documents.contentAsXml("id");
  await assert.rejects(new Response(stream).text(), (error) => {
    assert.ok(!(error instanceof sdk.NetworkError));
    return true;
  });
});

const closedCalls = {
  "a public method": (client) => client.companies.find("id"),
  "a raw method": (client) => client.companies.get("id"),
  "a stream method": (client) => client.documents.contentAsXml("id"),
  "the items of an existing list": (_, list) => list.items().next(),
  "a page of an existing list": (_, list) => list.page(1),
  "a company lookup with an empty ID": (client) => client.companies.find(""),
  "a participant create with missing data": (client) => client.participants.create(null),
  "a registry lookup with an empty ID": (client) => client.lookup.get("Peppol", "GLN", ""),
  "a document rendering with unread options": (client) =>
    client.documents.renderAsPdf("id", {
      get locale() {
        throw new Error("read the render options after close");
      },
    }),
  "a PDF upload with unread data": (client) =>
    client.companies.submitAuthorisationPdf("id", {
      get pdf() {
        throw new Error("read the PDF after close");
      },
    }),
  "a request outside the public methods": (client) => client.request("GET", "/companies"),
};
for (const [kind, call] of Object.entries(closedCalls)) {
  test(kind + " on a closed client is refused at once, and not as the network", async (context) => {
    let requests = 0;
    const baseUrl = await localServer(context, (_, response) => {
      requests++;
      response.end("{}");
    });
    const client = new sdk.EcourierClient(key, { baseUrl });
    const list = client.companies.list();
    await client.close();
    await assert.rejects(call(client, list), (error) => {
      assert.ok(error instanceof undiciErrors.ClientDestroyedError);
      assert.equal(error.code, "UND_ERR_DESTROYED");
      return true;
    });
    assert.equal(requests, 0);
  });
}

test("listing on a closed client refuses before reading the filters", async () => {
  const client = new sdk.EcourierClient(key);
  await client.close();
  const options = {
    get perPage() {
      throw new Error("read the list options after close");
    },
  };
  for (const resource of [client.companies, client.documents, client.participants]) {
    assert.throws(() => resource.list(options), undiciErrors.ClientDestroyedError);
  }
});

const signer = { firstName: "Ada", lastName: "Jensen", title: "Director" };
const nullCalls = {
  "a path parameter": (client) => client.companies.find(null),
  "a path parameter that is left out": (client) => client.documents.find(),
  "a part of a lookup's path": (client) => client.lookup.findParticipant("Peppol", null, "1"),
  "the data of a create": (client) => client.companies.create(null),
  "the data of an update": (client) => client.participants.update("id", undefined),
  "the data of an upload": (client) => client.companies.submitAuthorisationPdf("id", null),
  "the file of an upload": (client) =>
    client.companies.submitAuthorisationPdf("id", { pdf: null, signer }),
  "the signer of an upload": (client) =>
    client.companies.submitAuthorisationPdf("id", { pdf: "%PDF", signer: null }),
  "the channel of a document": (client) => client.documents.sendJson(null, {}),
  "the document": (client) => client.documents.sendJson("Peppol", null),
  "the XML of a document": (client) =>
    client.documents.sendXml(null, "Peppol", "GLN", "1", "GLN", "2"),
  "an identifier that goes in a header": (client) =>
    client.documents.sendXml("<Invoice/>", "Peppol", "GLN", null, "GLN", "2"),
  "the path of a request": (client) => client.request("GET", null),
  "the method of a request": (client) => client.request(null, "/companies"),
};
for (const [kind, call] of Object.entries(nullCalls)) {
  test("a null for " + kind + " is refused before any request", async (context) => {
    let requests = 0;
    const baseUrl = await localServer(context, (_, response) => {
      requests++;
      response.end("{}");
    });
    const client = new sdk.EcourierClient(key, { baseUrl });
    context.after(() => client.close());
    await assert.rejects(call(client), (error) => {
      assert.ok(error instanceof sdk.InvalidArgumentError);
      assert.ok(error instanceof TypeError);
      return true;
    });
    assert.equal(requests, 0);
  });
}

const notJson = {
  "document.lines[0].quantity": [
    (client) =>
      client.documents.sendJson("Peppol", { lines: [{ quantity: new Date(86_400_000) }] }),
    "a Date",
    "1970",
  ],
  "company.signer.firstName": [
    (client) => client.companies.create({ signer: { firstName: 12_345_678_901n } }),
    "a bigint",
    "12345678901",
  ],
  "data.channels[1]": [
    (client) =>
      client.participants.update("id", { channels: ["Peppol", new URL("https://a.test")] }),
    "a URL",
    "a.test",
  ],
  "json.totals.amounts[2]": [
    (client) => client.request("POST", "/x", { json: { totals: { amounts: [1, 2, Number.NaN] } } }),
    "a number that is not finite",
    "NaN",
  ],
};
test("a JSON argument error does not read a class instance's custom tag", async (context) => {
  const baseUrl = await localServer(context, (_, response) => response.end("{}"));
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  class Amount {
    get [Symbol.toStringTag]() {
      throw new Error("read the custom tag");
    }
  }
  await assert.rejects(client.request("POST", "/example", { json: { amount: new Amount() } }), {
    name: "InvalidArgumentError",
    message: "json.amount holds an instance of a class, which JSON cannot.",
  });
});

for (const [path, [call, held, value]] of Object.entries(notJson)) {
  test("a value that is not JSON is refused by its path " + path, async (context) => {
    let requests = 0;
    const baseUrl = await localServer(context, (_, response) => {
      requests++;
      response.end("{}");
    });
    const client = new sdk.EcourierClient(key, { baseUrl });
    context.after(() => client.close());
    await assert.rejects(call(client), (error) => {
      assert.ok(error instanceof sdk.InvalidArgumentError);
      assert.equal(error.message, `${path} holds ${held}, which JSON cannot.`);
      assert.ok(!error.message.includes(value));
      return true;
    });
    assert.equal(requests, 0);
  });
}

const signerText = { firstName: "Zo\u00eb \u{1F600}", lastName: "\ufffd", title: "\u{10348}" };
const signerTextOnTheWire = {
  first_name: signerText.firstName,
  last_name: signerText.lastName,
  title: signerText.title,
};
test("text of a model reaches the server unchanged in JSON", async (context) => {
  const bodies = [];
  const baseUrl = await localServer(context, async (request, response) => {
    bodies.push(JSON.parse(Buffer.concat(await request.toArray()).toString()));
    response.end("{}");
  });
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  const company = { name: "Example", country: "DK", companyNo: "1", signer: signerText };
  await assert.rejects(client.companies.create(company), sdk.MissingResponseFieldError);
  assert.deepEqual(bodies[0].signer, signerTextOnTheWire);
});

test("text of a model reaches the server unchanged in a form", async (context) => {
  const forms = [];
  const baseUrl = await localServer(context, async (request, response) => {
    const body = Buffer.concat(await request.toArray());
    const form = await new Response(body, { headers: request.headers }).formData();
    forms.push(Object.fromEntries([...form].filter(([, part]) => typeof part === "string")));
    response.end("{}");
  });
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  const upload = client.companies.submitAuthorisationPdf("id", { pdf: "%PDF", signer: signerText });
  await assert.rejects(upload, sdk.MissingResponseFieldError);
  assert.deepEqual(forms, [
    {
      "signer[first_name]": signerText.firstName,
      "signer[last_name]": signerText.lastName,
      "signer[title]": signerText.title,
    },
  ]);
});

const loneSurrogate = "Zo\ud83d";
test("custom JSON preserves Unicode and rejects malformed keys", async (context) => {
  const bodies = [];
  const baseUrl = await localServer(context, async (request, response) => {
    bodies.push(JSON.parse(Buffer.concat(await request.toArray()).toString()));
    response.end();
  });
  const client = new sdk.EcourierClient(key, { baseUrl });
  context.after(() => client.close());
  await assert.rejects(
    client.request("POST", "/x", { json: { rows: [{ [loneSurrogate]: true }] } }),
    {
      name: "InvalidArgumentError",
      message: "Invalid Unicode in a key of json.rows[0].",
    },
  );
  const text = "\ud83d\ude00\ufffd";
  const json = { [text]: text };
  const response = await client.request("POST", "/x", { json });
  await response.text();
  assert.deepEqual(bodies, [json]);
});

const illFormed = {
  json: (client) => client.request("POST", "/x", { json: loneSurrogate }),
  "json.items[0]": (client) => client.request("POST", "/x", { json: { items: [loneSurrogate] } }),
  "company.signer.lastName": (client) =>
    client.companies.create({ signer: { firstName: "Ada", lastName: loneSurrogate } }),
  "document.lines[0].name": (client) =>
    client.documents.sendJson("Peppol", { lines: [{ name: loneSurrogate }] }),
  "data.signer.title": (client) =>
    client.companies.submitAuthorisationPdf("id", {
      pdf: "%PDF",
      signer: { firstName: "Ada", lastName: "Jensen", title: loneSurrogate },
    }),
  "data.pdf": (client) =>
    client.companies.submitAuthorisationPdf("id", { pdf: loneSurrogate, signer }),
  xml: (client) => client.documents.sendXml(loneSurrogate, "Peppol", "GLN", "1", "GLN", "2"),
};
for (const [path, call] of Object.entries(illFormed)) {
  test("text that is not well-formed Unicode is refused by its path " + path, async (context) => {
    let requests = 0;
    const baseUrl = await localServer(context, (_, response) => {
      requests++;
      response.end("{}");
    });
    const client = new sdk.EcourierClient(key, { baseUrl });
    context.after(() => client.close());
    await assert.rejects(call(client), (error) => {
      assert.ok(error instanceof sdk.InvalidArgumentError);
      assert.equal(error.message, path + " holds text that is not well-formed Unicode.");
      return true;
    });
    assert.equal(requests, 0);
  });
}

const refusedValues = {
  "an API key": () => new sdk.EcourierClient("hidden-value\n"),
  "a base URL": () => new sdk.EcourierClient(key, { baseUrl: "http://hidden-value.example/v1" }),
  "a base URL that cannot be read": () =>
    new sdk.EcourierClient(key, { baseUrl: "http://hidden-value:port/v1" }),
  "a path": (client) => client.request("GET", "../hidden-value"),
  "a method": (client) => client.request("hidden value", "/companies"),
  "the value of a header": (client) =>
    client.request("GET", "/companies", { headers: { Example: "hidden-value\n" } }),
  "an identifier that goes in a header": (client) =>
    client.documents.sendXml("<Invoice/>", "Peppol", "GLN", "hidden-value\n", "GLN", "2"),
};
for (const [kind, call] of Object.entries(refusedValues)) {
  test("the argument error for " + kind + " does not quote it", async () => {
    const client = new sdk.EcourierClient(key);
    try {
      await assert.rejects(
        async () => call(client),
        (error) => {
          assert.ok(error instanceof sdk.InvalidArgumentError);
          for (const form of [error.message, inspect(error), String(error)]) {
            assert.ok(!form.includes("hidden"));
          }
          return true;
        },
      );
    } finally {
      await client.close();
    }
  });
}

const named = {
  company: (client) => client.companies.find(""),
  participantId: (client) => client.lookup.findParticipant("Peppol", "GLN", ".."),
  "Ecourier-Sender-Id": (client) =>
    client.documents.sendXml("<Invoice/>", "Peppol", "GLN", "1\n", "GLN", "2"),
  Example: (client) => client.request("GET", "/companies", { headers: { Example: "\u{1F6B2}" } }),
};
for (const [name, call] of Object.entries(named)) {
  test("the argument error for " + name + " names it", async () => {
    const client = new sdk.EcourierClient(key);
    try {
      await assert.rejects(call(client), (error) => {
        assert.ok(error instanceof sdk.InvalidArgumentError);
        assert.ok(error.message.includes(name));
        return true;
      });
    } finally {
      await client.close();
    }
  });
}

const party = {
  participant: { scheme: "GLN", id: "5790000000001" },
  name: "Example Buyer",
  simplifiedAddress: { streetName: "Nygade 3", city: "Aalborg", postalCode: "9000", country: "DK" },
  registrationNumber: "12345678",
  vatId: "DK12345678",
  contact: { name: "Ada Jensen", email: "ada@example.com", phone: "+45 12 34 56 78" },
};
const partyOnTheWire = {
  participant: { scheme: "GLN", id: "5790000000001" },
  name: "Example Buyer",
  simplified_address: {
    street_name: "Nygade 3",
    city: "Aalborg",
    postal_code: "9000",
    country: "DK",
  },
  registration_number: "12345678",
  vat_id: "DK12345678",
  contact: { name: "Ada Jensen", email: "ada@example.com", phone: "+45 12 34 56 78" },
};
const invoice = {
  type: "Invoice",
  id: "INV-300",
  uuid: "0b0f3a5e-6d0a-4a55-9d0c-6f1c2b3a4d5e",
  issueDate: "2026-11-26",
  dueDate: "2026-12-26",
  invoiceDocumentReferences: [{ id: "INV-299", issueDate: "2026-10-26" }],
  orderReference: "PO-17",
  currency: "DKK",
  supplier: party,
  customer: party,
  lines: [
    {
      id: "1",
      name: "Consulting",
      description: "Advice in November",
      quantity: "1",
      unitCode: "HUR",
      unitPrice: "100.00",
      lineTotal: "100.00",
      taxCategory: { code: "S", percent: "25.00", exemptionReason: "None", taxAmount: "25.00" },
      itemId: "05790000000013",
      sellersItemId: "CONSULT",
      buyersItemId: "ADVICE",
    },
  ],
  payment: {
    paymentMeans: [
      {
        id: 1,
        code: "42",
        account: { id: "1234567890", scheme: "DK:BBAN", bankId: "1234", bankName: "Example Bank" },
        remittanceText: "INV-300",
      },
    ],
    paymentTermsNote: "30 days net",
  },
  totals: { subtotalAmount: "100.00", taxAmount: "25.00", totalAmount: "125.00" },
};
const invoiceOnTheWire = {
  type: "Invoice",
  id: "INV-300",
  uuid: "0b0f3a5e-6d0a-4a55-9d0c-6f1c2b3a4d5e",
  issue_date: "2026-11-26",
  due_date: "2026-12-26",
  invoice_document_references: [{ id: "INV-299", issue_date: "2026-10-26" }],
  order_reference: "PO-17",
  currency: "DKK",
  supplier: partyOnTheWire,
  customer: partyOnTheWire,
  lines: [
    {
      id: "1",
      name: "Consulting",
      description: "Advice in November",
      quantity: "1",
      unit_code: "HUR",
      unit_price: "100.00",
      line_total: "100.00",
      tax_category: { code: "S", percent: "25.00", exemption_reason: "None", tax_amount: "25.00" },
      item_id: "05790000000013",
      sellers_item_id: "CONSULT",
      buyers_item_id: "ADVICE",
    },
  ],
  payment: {
    payment_means: [
      {
        id: 1,
        code: "42",
        account: {
          id: "1234567890",
          scheme: "DK:BBAN",
          bank_id: "1234",
          bank_name: "Example Bank",
        },
        remittance_text: "INV-300",
      },
    ],
    payment_terms_note: "30 days net",
  },
  totals: { subtotal_amount: "100.00", tax_amount: "25.00", total_amount: "125.00" },
};
const everyField = {
  CreateCompanyData: [
    (client) =>
      client.companies.create({
        name: "Example ApS",
        country: "DK",
        companyNo: "12345678",
        signer,
        redirectUrl: "https://example.com/signed",
      }),
    {
      name: "Example ApS",
      country: "DK",
      company_no: "12345678",
      signer: { first_name: "Ada", last_name: "Jensen", title: "Director" },
      redirect_url: "https://example.com/signed",
    },
  ],
  UpdateCompanyData: [
    (client) => client.companies.update("id", { name: "Example Denmark ApS" }),
    { name: "Example Denmark ApS" },
  ],
  CreateParticipantData: [
    (client) =>
      client.participants.create({
        companyId: "company",
        scheme: "GLN",
        identifier: "5790000000001",
        channels: ["Peppol", "NemHandel"],
        capabilitySetId: "set",
      }),
    {
      company_id: "company",
      scheme: "GLN",
      identifier: "5790000000001",
      channels: ["Peppol", "NemHandel"],
      capability_set_id: "set",
    },
  ],
  UpdateParticipantData: [
    (client) => client.participants.update("id", { channels: ["Peppol"], capabilitySetId: null }),
    { channels: ["Peppol"], capability_set_id: null },
  ],
  InvoiceDocumentData: [
    (client) => client.documents.sendJson("Peppol", invoice),
    { channel: "Peppol", document: invoiceOnTheWire },
  ],
};
for (const [model, [call, body]] of Object.entries(everyField)) {
  test("every field a caller sets on " + model + " reaches the server", async (context) => {
    const bodies = [];
    const baseUrl = await localServer(context, async (request, response) => {
      bodies.push(JSON.parse(Buffer.concat(await request.toArray()).toString()));
      response.end("{}");
    });
    const client = new sdk.EcourierClient(key, { baseUrl });
    context.after(() => client.close());
    // The reply has none of the fields of a result, so the call ends in an error once it is sent.
    await assert.rejects(call(client), sdk.MissingResponseFieldError);
    assert.deepEqual(bodies, [body]);
  });
}
