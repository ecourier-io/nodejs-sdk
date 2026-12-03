import test from "node:test";
import assert from "node:assert/strict";
import { createRequire, syncBuiltinESMExports } from "node:module";
import crypto from "node:crypto";
import { inspect, format } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { once } from "node:events";
import { createServer } from "node:net";
import * as sdk from "../dist/index.js";
import { settings } from "../dist/transport.js";
import { sdkVersion } from "../dist/version.js";
import { localServer } from "./local.mjs";

const require = createRequire(import.meta.url);
const key = "test-api-key";
const secret = "test-webhook-secret";

test("the client uses the versioned endpoint and finite millisecond deadlines", async () => {
  const defaults = settings({});
  assert.equal(defaults.base.href, "https://api.ecourier.io/v1");
  assert.equal(defaults.requestTimeout, 100_000);
  assert.equal(defaults.connectTimeout, 10_000);
  assert.deepEqual(
    settings({ baseUrl: "http://localhost/v2", connectTimeout: 125, requestTimeout: 350 }),
    { base: new URL("http://localhost/v2"), connectTimeout: 125, requestTimeout: 350 },
  );
  assert.throws(
    () => new sdk.EcourierClient(key, { baseUrl: "http://example.com" }),
    sdk.InvalidArgumentError,
  );
  for (const host of ["localhost", "app.localhost", "127.0.0.1", "127.255.255.255", "[::1]"]) {
    await new sdk.EcourierClient(key, { baseUrl: "http://" + host }).close();
  }
});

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

test("applications can construct each public error and read its supplied members", () => {
  const response = new Response("reason", { status: 429 });
  for (const Type of [
    sdk.EcourierError,
    sdk.BadRequestError,
    sdk.AuthenticationError,
    sdk.PaymentRequiredError,
    sdk.ForbiddenError,
    sdk.NotFoundError,
    sdk.GoneError,
    sdk.FailedDependencyError,
    sdk.ValidationError,
  ]) {
    const error = new Type("Unavailable", response, { errorCode: "billing" });
    assert.ok(error instanceof sdk.EcourierError);
    assert.equal(String(error), Type.name + ": Unavailable");
    assert.equal(error.status, 429);
    assert.equal(error.errorCode, "billing");
    assert.equal(error.response, response);
    assert.equal(new Type("Unavailable", response).errorCode, null);
  }
  const fields = { name: ["Required"] };
  assert.deepEqual(new sdk.ValidationError("Invalid", response, { errors: fields }).errors, fields);
  const cause = new Error("underlying connection failed");
  const invalid = new sdk.InvalidResponseError("Unreadable", response, { cause });
  assert.equal(invalid.response, response);
  const argument = new sdk.InvalidArgumentError("Bad input", { cause });
  assert.ok(argument instanceof TypeError);
  for (const error of [invalid, argument, new sdk.NetworkError("Network failed", { cause })]) {
    assert.equal(error.name, error.constructor.name);
    assert.equal(error.cause, cause);
    assert.ok(!(error instanceof sdk.EcourierError));
  }
  const missing = new sdk.MissingResponseFieldError("CompanyData", "name");
  assert.equal(missing.dataClass, "CompanyData");
  assert.equal(missing.field, "name");
  assert.equal(missing.name, "MissingResponseFieldError");
  assert.ok(!(missing instanceof sdk.EcourierError));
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
  await assert.rejects(client.companies.find("id"), (error) => {
    assert.ok(error instanceof sdk.InvalidResponseError);
    assert.ok(error.cause instanceof SyntaxError);
    for (const form of [error.message, inspect(error), String(error), JSON.stringify(error)]) {
      assert.ok(!form.includes("customer data") && !form.includes(key));
    }
    assert.equal(error.response.bodyUsed, false);
    return true;
  });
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
