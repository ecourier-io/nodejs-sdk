import { createHmac, timingSafeEqual } from "node:crypto";
import { InvalidArgumentError } from "./errors.js";
import {
  Fields,
  string,
  integer,
  timestamp,
  isRecord,
  jsonValue,
  unreadable,
  webhookBody,
} from "./reading.js";
import type { Mode } from "./models/enums.js";
import { readDocumentData, type DocumentData } from "./models/documents.js";
/** Event kinds recognised by this version of the SDK. */
export const WebhookEventType = {
  /** Outgoing document created. */
  DocumentSendCreated: "Document.Send.Created",
  /** Outgoing document delivered. */
  DocumentSendDelivered: "Document.Send.Delivered",
  /** Outgoing document failed. */
  DocumentSendFailed: "Document.Send.Failed",
  /** Incoming document created. */
  DocumentReceiveCreated: "Document.Receive.Created",
  /** Incoming document ready. */
  DocumentReceiveReady: "Document.Receive.Ready",
  /** Incoming document delivered. */
  DocumentReceiveDelivered: "Document.Receive.Delivered",
  /** A newer event kind. Its original name is preserved on UnknownWebhook. */
  Unknown: "Unknown",
} as const;
/** Event discriminator used by WebhookEvent. */
export type WebhookEventType = (typeof WebhookEventType)[keyof typeof WebhookEventType];
/** A document snapshot. Older events can have empty fields, even required REST fields. */
export interface DocumentWebhook {
  /** Stable event identifier for deduplicating repeated deliveries. */
  eventId: string;
  /** Discriminator for narrowing the event type. */
  event: Exclude<WebhookEventType, "Unknown">;
  /** Instant at which the event occurred. */
  occurredAt: Date;
  /** Version of the delivered event envelope. */
  version: number;
  /** Workspace identifier associated with the event. */
  teamId: string;
  /** Environment in which the event occurred. */
  mode: Mode;
  /** Associated company when present. */
  companyId: string | null;
  /** Snapshot at event time. Older snapshots can have null scalars and empty lists. */
  document: DocumentData;
}

/** An unrecognised event with its original name and JSON payload. */
export interface UnknownWebhook {
  /** Stable event identifier for deduplicating repeated deliveries. */
  eventId: string;
  /** Discriminator for narrowing the event type. */
  event: typeof WebhookEventType.Unknown;
  /** Instant at which the event occurred. */
  occurredAt: Date;
  /** Version of the delivered event envelope. */
  version: number;
  /** Workspace identifier associated with the event. */
  teamId: string;
  /** Environment in which the event occurred. */
  mode: Mode;
  /** Associated company when present. */
  companyId: string | null;
  /** Original event name as received. */
  eventName: string;
  /** Unmodified JSON payload from the event. */
  payload: unknown;
}

/** Narrow by event to access the document snapshot or unknown payload. */
export type WebhookEvent = DocumentWebhook | UnknownWebhook;
/** Verify the Signature header against the exact request body bytes. */
export const WebhookSignature = {
  /** Return true when the HMAC-SHA256 signature matches in constant time.
   * @param body - Original bytes or UTF-8 text received from eCourier.
   * @param signature - Signature header as supplied by the HTTP framework.
   * @param secret - Webhook signing secret for this endpoint.
   */
  verify(
    body: Uint8Array | string,
    signature: string | string[] | null | undefined,
    secret: string,
  ): boolean {
    if (!secret || typeof signature !== "string" || signature.length !== 64) return false;
    const digest = createHmac("sha256", secret).update(body).digest("hex");
    const supplied = Buffer.from(signature);
    const expected = Buffer.from(digest);
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  },
};
/** Decode webhook bytes strictly before examining envelope fields. */
function decodeBody(body: string | Uint8Array): Record<string, unknown> {
  let value: unknown;
  try {
    const text =
      typeof body === "string" ? body : new TextDecoder("utf-8", { fatal: true }).decode(body);
    value = jsonValue(text);
  } catch (cause) {
    throw new InvalidArgumentError("Could not read the webhook body as JSON.", { cause });
  }
  if (!isRecord(value)) throw new InvalidArgumentError("Expected a webhook envelope.");
  return value;
}
/** Parse a verified request body into its typed event. */
export const WebhookEventFactory = {
  /** Return a document event or an unknown event retaining its original payload.
   * @param body - Verified request body as bytes or UTF-8 text.
   */
  fromRequestBody(body: Uint8Array | string): WebhookEvent {
    const value = decodeBody(body);
    const name = value["event"];
    if (typeof name !== "string") throw new InvalidArgumentError("Expected a webhook event name.");
    const eventId = value["event_id"];
    if (typeof eventId !== "string") throw new InvalidArgumentError("Expected a webhook event ID.");
    const fields = new Fields("WebhookEvent", value, webhookBody);
    const shared = {
      eventId,
      occurredAt: fields.get("occurred_at", timestamp),
      version: fields.get("version", integer),
      teamId: fields.get("team_id", string),
      mode: fields.get("mode", string),
      companyId: fields.optional("company_id", string),
    };
    const event = Object.values(WebhookEventType).find((kind) => kind === name);
    const payload = value["payload"];
    if (event === undefined || event === WebhookEventType.Unknown)
      return {
        ...shared,
        event: WebhookEventType.Unknown,
        eventName: name,
        payload: payload ?? null,
      };
    const document = isRecord(payload)
      ? readDocumentData(payload["document"], webhookBody)
      : unreadable;
    if (document === unreadable)
      throw new InvalidArgumentError("Expected a document in the webhook payload.");
    return { ...shared, event, document };
  },
};
