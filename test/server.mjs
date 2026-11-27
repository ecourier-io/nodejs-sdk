import { createServer } from "node:http";
import { once } from "node:events";
import { isDeepStrictEqual } from "node:util";
import { keys, requireAt } from "./compare.mjs";

async function checkBody(wanted, bytes, headers, file, path) {
  if ("json" in wanted) {
    let value;
    try {
      value = JSON.parse(bytes.toString());
    } catch {
      requireAt(false, path + ".json", "body is not JSON");
    }
    requireAt(isDeepStrictEqual(wanted.json, value), path + ".json");
  } else if ("form" in wanted) {
    const form = await new Response(bytes, { headers }).formData();
    requireAt([...form.keys()].length === Object.keys(wanted.form).length, path + ".form");
    for (const [name, expected] of Object.entries(wanted.form)) {
      const part = form.get(name);
      if (typeof expected === "string") requireAt(part === expected, path + ".form");
      else {
        requireAt(part instanceof File, path + ".form");
        requireAt(
          expected.filename === "*" ? !!part.name : expected.filename === part.name,
          path + ".form",
        );
        requireAt(
          Buffer.from(await part.arrayBuffer()).equals(file(expected.file)),
          path + ".form",
        );
      }
    }
  } else {
    const expected = wanted.body ? file(wanted.body.file) : Buffer.alloc(0);
    const json = !wanted.body && headers["content-type"]?.split(";")[0] === "application/json";
    requireAt(bytes.equals(expected), path + (json ? ".json" : ".body"));
  }
}

async function checkRequest(wanted, request, bytes, file, path) {
  const url = new URL(request.url, "http://127.0.0.1");
  requireAt(request.method === wanted.method, path + ".method");
  const segments = (value) => value.split("/").map(decodeURIComponent);
  requireAt(
    isDeepStrictEqual(segments(url.pathname), segments("/v1" + wanted.path)),
    path + ".path",
  );
  const query = Object.fromEntries(
    [...url.searchParams.keys()].map((key) => [key, url.searchParams.getAll(key)]),
  );
  const expected = Object.fromEntries(
    Object.entries(wanted.query ?? {}).map(([key, value]) => [key, [].concat(value).map(String)]),
  );
  requireAt(isDeepStrictEqual(query, expected), path + ".query");
  const headers = { ...wanted.headers, Authorization: "Bearer test-api-key" };
  for (const [name, value] of Object.entries(headers)) {
    const actual = request.headers[name.toLowerCase()];
    const match =
      typeof value === "string"
        ? actual === value
        : typeof actual === "string" && new RegExp("^(?:" + value.matches + ")$").test(actual);
    requireAt(match, path + ".headers");
  }
  await checkBody(wanted, bytes, request.headers, file, path);
}

function reply(response, data, file) {
  if (data.disconnect) return response.destroy();
  const headers = new Headers(data.headers);
  let bytes = Buffer.alloc(0);
  if ("json" in data) {
    bytes = Buffer.from(JSON.stringify(data.json));
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
  } else if (data.body) bytes = file(data.body.file);
  headers.set("content-length", String(bytes.length));
  response.writeHead(data.status, Object.fromEntries(headers));
  if (data.cut_off) {
    response.write(bytes.subarray(0, Math.floor(bytes.length / 2)), () => response.destroy());
  } else response.end(bytes);
}

export async function serve(exchanges, file) {
  let count = 0;
  let failure;
  for (const [index, exchange] of exchanges.entries()) {
    const path = "exchanges[" + index + "]";
    keys(exchange, ["request", "response"], path);
    keys(
      exchange.request,
      ["method", "path", "query", "headers", "json", "body", "form"],
      path + ".request",
    );
    keys(
      exchange.response,
      ["status", "headers", "json", "body", "cut_off", "disconnect"],
      path + ".response",
    );
    for (const side of ["request", "response"]) {
      const body = exchange[side].body;
      if (body) keys(body, ["file"], path + "." + side + ".body");
    }
    for (const [name, rule] of Object.entries(exchange.request.headers ?? {})) {
      if (typeof rule === "object") keys(rule, ["matches"], path + ".request.headers." + name);
    }
    for (const [name, part] of Object.entries(exchange.request.form ?? {})) {
      if (typeof part === "object")
        keys(part, ["file", "filename"], path + ".request.form." + name);
    }
  }
  const server = createServer(async (request, response) => {
    const index = count++;
    const path = "exchanges[" + index + "]";
    try {
      const exchange = exchanges[index];
      requireAt(exchange, path, "unexpected request");
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      await checkRequest(exchange.request, request, Buffer.concat(chunks), file, path + ".request");
      reply(response, exchange.response, file);
    } catch (error) {
      failure ??= error;
      response.destroy();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    baseUrl: "http://127.0.0.1:" + server.address().port + "/v1",
    verify() {
      if (failure) throw failure;
      requireAt(count === exchanges.length, "exchanges[" + count + "]", "missing request");
    },
    close() {
      return new Promise((resolve) => server.close(resolve));
    },
  };
}
