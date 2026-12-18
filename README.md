# eCourier Node.js SDK

Send and receive business documents over Peppol and NemHandel, onboard companies, and look up participant registrations. The SDK uses the eCourier REST API v1. [eCourier documentation](https://docs.ecourier.io/)

## Installation

```sh
npm install @ecourier/sdk
```

Use Node.js 22 or later. Import public names from `@ecourier/sdk`. CommonJS applications can also use `require("@ecourier/sdk")` on Node.js 22.12 and later. The TypeScript examples below use these imports.

```ts
import {
  Channel,
  Currency,
  Direction,
  EcourierClient,
  EcourierError,
  IdentifierScheme,
  InvoiceDocumentType,
  Locale,
  RateLimitExceededError,
  TaxCategoryCode,
  ValidationError,
  WebhookEventFactory,
  WebhookEventType,
  WebhookSignature,
  type InvoiceDocumentData,
} from "@ecourier/sdk";
import { readFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
```

## Connect to a workspace

Reuse a client across requests. The API key selects the workspace and test or live mode. Pass the key from your application's secret store. Both timeouts are in milliseconds, finite and above zero. Their defaults are shown below. An unusable key, timeout, or base URL raises `InvalidArgumentError` when the client is created. The default base URL is `https://api.ecourier.io/v1`. Set `baseUrl` to override the endpoint, including its version path. Closing the client releases its connections and interrupts unread responses. After closing the client, request methods reject with undici's `ClientDestroyedError` before reading their arguments. Calling `list()` on a closed client throws that error synchronously. A paginator created earlier rejects with the same error when it next tries to fetch a page.

```ts
export async function connect(apiKey: string) {
  const client = new EcourierClient(apiKey, { connectTimeout: 10_000, requestTimeout: 100_000 });
  try {
    const company = await client.companies.find("company-id");
    console.log(company.name, company.webUrl);
  } finally {
    await client.close();
  }
}
```

## Companies

Register the legal entity that owns the participant addresses. In the standard signing flow, supply a signer and direct them to the returned signing URL. A company's `find` method returns typed details. Its `get` method returns the global Fetch `Response`.

Request and response models are mutable plain objects with camelCase properties. Omit an optional property or set it to `undefined` to leave it off the wire. Setting a nullable property to `null` sends JSON null.

```ts
export async function registerCompany(client: EcourierClient) {
  const company = await client.companies.create({
    name: "Example ApS",
    country: "DK",
    companyNo: "12345678",
    signer: { firstName: "Ada", lastName: "Jensen", title: "Director" },
  });
  const renamed = await client.companies.update(company.id, { name: "Example Denmark ApS" });
  const raw: Response = await client.companies.get(company.id);
  console.log(renamed.name, await raw.json());
  return company.authorisation?.signUrl;
}
```

In the custom signing flow, for a team with a Custom Signing Agreement, create the company without a signer and upload the agreement already signed by the customer. The API accepts a PDF up to 1 MB. In the intermediary flow, a signer is optional too, no agreement is created, and participants can be created as soon as the company exists.

```ts
export async function uploadAgreement(client: EcourierClient, companyId: string) {
  const signed = await client.companies.submitAuthorisationPdf(companyId, {
    pdf: await readFile("signed-agreement.pdf"),
    signer: { firstName: "Ada", lastName: "Jensen", title: "Director" },
  });
  return signed.authorisation?.signed;
}
```

### Pagination

Creating a paginator makes no request. Iterate with `items()` or directly with `for await`. Pages are fetched as you reach them. Use `page(number)` for one page with totals. The default page size is 25. A repeated filter accepts one value or an array.

```ts
export async function pageThroughCompanies(client: EcourierClient) {
  const companies = client.companies.list({ country: ["DK", "SE"], signed: true, perPage: 50 });
  for await (const company of companies.items()) console.log(company.name);
  const page = await companies.page(2);
  console.log(page.items, page.currentPage, page.lastPage, page.perPage, page.total);
}
```

## Participants and lookup

A participant has a workspace registration ID and a network address. Use the registration ID to inspect or update the local registration. Use the channel, scheme, and identifier to query the network registry. Setting `capabilitySetId` to null restores the default capability set.

A lookup returns the participant's business card from the network's directory, and the document types it has registered, each with the profiles it accepts them with. A participant can be registered without a business card. `entityName`, `country`, `registrationDate`, and `orgNo` are then `null`.

```ts
export async function registerParticipant(client: EcourierClient, companyId: string) {
  const participant = await client.participants.create({
    companyId,
    scheme: IdentifierScheme.GLN,
    channels: [Channel.Peppol],
  });
  for await (const entry of client.participants.list({ companyId })) console.log(entry.identifier);
  const details = await client.participants.find(participant.id);
  const raw: Response = await client.participants.get(participant.id);
  console.log(await raw.json());
  await client.participants.update(participant.id, { capabilitySetId: null });
  const registration = await client.lookup.findParticipant(
    Channel.Peppol,
    details.scheme,
    details.identifier,
  );
  const registryResponse: Response = await client.lookup.get(
    Channel.Peppol,
    details.scheme,
    details.identifier,
  );
  console.log(registration.entityName ?? "No business card", await registryResponse.json());
  for (const type of registration.documentTypes) {
    console.log(type.type, type.name, type.profiles.filter((profile) => profile.supported).length);
  }
  return participant.id;
}
```

Remove participants before deleting their company. Company deletion also affects its child companies.

```ts
export async function removeRegistration(
  client: EcourierClient,
  participantId: string,
  companyId: string,
) {
  await client.participants.delete(participantId);
  await client.companies.delete(companyId);
}
```

## Documents

Filter the list by `type`, `ublId` or `ublUuid`. Each accepts multiple values.
Spaces, commas and leading zeroes are part of an identifier. Each list item exposes
`ubl.id` and `ubl.uuid` when available. The creation window includes `createdFrom`
and excludes `createdTo`. Use `Date` values for both bounds.
The SDK converts the bounds to UTC. The API accepts up to six fractional digits.

For JSON and XML sends, set `idempotencyKey` to identify one submission.
If the outcome is uncertain, repeat the same request with the same key in the same team
and mode before expiry to get the original document ID. A different request with that
key returns HTTP 422 (`Api.IdempotencyConflict`). Quote keys containing commas.
The SDK rejects leading or trailing spaces and tabs. Spaces inside quotes are preserved.
The default lifetime is 24 hours. Set `idempotencyKeyTtl` in seconds (86400 to 2592000).
The SDK does not retry automatically. A send without a key or after expiry can create a duplicate.

Send an invoice or credit note as structured JSON. Use decimal strings for quantities and monetary amounts so the submitted precision is preserved. Calendar dates use `YYYY-MM-DD` strings. Replace the example addresses and identifiers with the supplier and buyer's own.

```ts
export async function sendInvoice(client: EcourierClient) {
  const supplier = {
    participant: { scheme: IdentifierScheme.DK_CVR, id: "12345678" },
    name: "Example ApS",
    simplifiedAddress: {
      streetName: "Vestergade 1",
      city: "Aarhus",
      postalCode: "8000",
      country: "DK",
    },
  };
  const customer = {
    participant: { scheme: IdentifierScheme.GLN, id: "5790000000001" },
    name: "Example Buyer",
    simplifiedAddress: {
      streetName: "Nygade 3",
      city: "Aalborg",
      postalCode: "9000",
      country: "DK",
    },
  };
  const invoice: InvoiceDocumentData = {
    type: InvoiceDocumentType.Invoice,
    id: "INV-300",
    issueDate: "2026-11-26",
    currency: Currency.DKK,
    supplier,
    customer,
    lines: [
      {
        id: "1",
        name: "Consulting",
        quantity: "1",
        unitPrice: "100.00",
        taxCategory: { code: TaxCategoryCode.S, percent: "25.00", taxAmount: "25.00" },
      },
    ],
    totals: { subtotalAmount: "100.00", taxAmount: "25.00", totalAmount: "125.00" },
  };
  return client.documents.sendJson(Channel.Peppol, invoice);
}
```

To send an existing XML document, supply its bytes or UTF-8 text together with the addressing headers. Sending returns the new document identifier. The API validates the submitted document asynchronously.

```ts
export async function sendXmlFile(client: EcourierClient) {
  return client.documents.sendXml(
    await readFile("invoice.xml"),
    Channel.Peppol,
    IdentifierScheme.DK_CVR,
    "12345678",
    IdentifierScheme.GLN,
    "5790000000001",
  );
}
```

List received documents, inspect their typed details, or read the original response. Timestamps are JavaScript `Date` objects with millisecond precision. Enums expose their known cases as constants. If the API returns a new enum value, the field holds its original string.

```ts
export async function receiveDocuments(client: EcourierClient) {
  for await (const item of client.documents.list({ direction: Direction.Receive })) {
    const document = await client.documents.find(item.id);
    const raw: Response = await client.documents.get(item.id);
    console.log(document.createdAt, await raw.json());
  }
}
```

XML, HTML and PDF downloads return byte streams. Consume each stream to completion or cancel it if you stop early. The request deadline covers the wait for response headers. After processing a received document, mark it delivered. Pass `{ delivered: false }` to move it back to Ready.

```ts
export async function downloadDocument(client: EcourierClient, id: string) {
  await pipeline(await client.documents.contentAsXml(id), createWriteStream("document.xml"));
  await pipeline(
    await client.documents.renderAsHtml(id, { locale: Locale.DA }),
    createWriteStream("document.html"),
  );
  await pipeline(
    await client.documents.renderAsPdf(id, { locale: Locale.EN }),
    createWriteStream("document.pdf"),
  );
  await client.documents.markDelivered(id);
}
```

## Raw requests and errors

Use `client.request` for an endpoint beyond the resource methods. Paths are relative to the configured base. Supply repeated query values as an array and headers as strings. A query in the path is sent first, followed by the values in `query`. The client keeps its own `Authorization`, `User-Agent`, and `Host` headers over ones you supply. Supply JSON, including a top-level null, through `json` or bytes through `body`. A raw success or HTTP error carries the global `Response`, whose body can be read once. All HTTP errors extend `EcourierError`.

| Status                                           | Error                    |
| ------------------------------------------------ | ------------------------ |
| 400                                              | `BadRequestError`        |
| 401                                              | `AuthenticationError`    |
| 402                                              | `PaymentRequiredError`   |
| 403                                              | `ForbiddenError`         |
| 404                                              | `NotFoundError`          |
| 410                                              | `GoneError`              |
| 422                                              | `ValidationError`        |
| 424                                              | `FailedDependencyError`  |
| 429                                              | `RateLimitExceededError` |
| Other unsuccessful statuses, including redirects | `EcourierError`          |

Read the server's text from `message`, its machine-readable code from `errorCode`, and validation messages from `errors` under their wire field names.

The API answers 429 to a team that sends more requests in a minute than its limit. The SDK never sends a request again by itself. A `RateLimitExceededError` says when to try again: `retryAfter` is the number of seconds to wait, and `resetsAt` is the `Date` at which the limit resets. `limit` is the number of requests the team can make in a minute, and `remaining` is how many are left in the current minute. Each of the four is `null` when the response lacks its header.

`NetworkError` retains the underlying connection or timeout error as its cause, and its message says which kind of failure it was. It is not an `EcourierError`, since no response arrived.

A successful response that the SDK cannot read raises `UnexpectedResponseError`: a body that is not JSON, or not a JSON object. Two errors extend it, and name the type and the field in `dataClass` and `field`. `MissingResponseFieldError` is for a required field that is missing. `InvalidResponseFieldError` is for a value that its field cannot hold, such as a number where a string belongs. Catch `UnexpectedResponseError` to handle all three. Each has the readable `response`, and none is an `EcourierError`.

An unusable argument raises `InvalidArgumentError`, a subclass of `TypeError`, with a message that names the argument. So does text that is not well-formed Unicode, such as half of a surrogate pair, in a request model, a custom JSON key or value, or an upload given as a string, since it cannot be sent unchanged. The message names the field by its path.

```ts
export async function requestCompanies(client: EcourierClient) {
  try {
    const response: Response = await client.request("GET", "/companies", {
      query: { "filter[country][]": ["DK", "SE"], per_page: "10" },
    });
    console.log(await response.json());
  } catch (error) {
    if (error instanceof ValidationError) console.log(error.errors);
    else if (error instanceof RateLimitExceededError) console.log(error.retryAfter, error.resetsAt);
    else if (error instanceof EcourierError) console.log(error.status, error.errorCode);
    else throw error;
  }
}
```

## Webhooks

Verify the signature against the exact raw bytes **before parsing**. Deduplicate repeated deliveries by `eventId`. Here `insertOnce` is your durable inbox operation with a unique constraint on that ID. Return **2xx promptly** after accepting the event and process it asynchronously.

```ts
export async function receiveWebhook(
  body: Uint8Array,
  signature: string | string[] | undefined,
  secret: string,
  insertOnce: (eventId: string, bytes: Uint8Array) => Promise<void>,
) {
  if (!WebhookSignature.verify(body, signature, secret)) return 401;
  const event = WebhookEventFactory.fromRequestBody(body);
  await insertOnce(event.eventId, body);
  return 204;
}
```

Narrow the result by `event`. An unknown event preserves its wire name and original JSON payload. In an older document event, a missing list is `[]` and another missing field is `null`, even where the REST declaration requires a value. Handle those historical fields before using them.

```ts
export function readStoredEvent(verifiedBody: Uint8Array) {
  const event = WebhookEventFactory.fromRequestBody(verifiedBody);
  if (event.event === WebhookEventType.Unknown)
    return { name: event.eventName, payload: event.payload };
  return event.document;
}
```

## Licence

[MIT](LICENSE)
