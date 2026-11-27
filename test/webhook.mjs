import {
  WebhookSignature,
  WebhookEventFactory,
  WebhookEventType,
  InvalidArgumentError,
} from "../dist/index.js";
import { fields, keys, requireAt, safeError } from "./compare.mjs";

export function webhookFixture(fixture, file) {
  keys(fixture, ["event", "description", "outside_spec", "webhook", "expect"]);
  keys(fixture.expect, ["verify", "parse"], "expect");
  keys(fixture.webhook, ["signature", "secret", "body"], "webhook");
  keys(fixture.webhook.body, ["file"], "webhook.body");
  const { signature, secret } = fixture.webhook;
  const body = file(fixture.webhook.body.file);
  for (const header of signature === null ? [null, undefined] : [signature]) {
    fields(fixture.expect.verify, WebhookSignature.verify(body, header, secret), "expect.verify");
  }
  const expected = fixture.expect.parse;
  if (!expected) return;
  keys(expected, ["class", "event", "fields", "error"], "expect.parse");
  let event;
  try {
    event = WebhookEventFactory.fromRequestBody(body);
  } catch (error) {
    safeError(error, secret);
    requireAt(
      expected.error === "invalid_argument" && error.constructor === InvalidArgumentError,
      "expect.parse.error",
    );
    return;
  }
  requireAt(!("error" in expected), "expect.parse.error");
  const unknown = event.event === WebhookEventType.Unknown;
  const kind = unknown ? "UnknownWebhook" : "DocumentWebhook";
  requireAt(expected.class === kind, "expect.parse.class");
  requireAt(
    Object.hasOwn(WebhookEventType, expected.event) &&
      event.event === WebhookEventType[expected.event],
    "expect.parse.event",
  );
  for (const [name, value] of Object.entries(expected.fields)) {
    if (name === "payload") {
      const payload = unknown ? event.payload : { document: event.document };
      fields(value, payload, "expect.parse.fields.payload", !unknown);
    } else if (name === "event") {
      fields(value, unknown ? event.eventName : event.event, "expect.parse.fields.event");
    } else fields({ [name]: value }, event, "expect.parse.fields", true);
  }
}
