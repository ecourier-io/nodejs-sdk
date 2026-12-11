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

export async function connect(apiKey: string) {
  const client = new EcourierClient(apiKey, { connectTimeout: 10_000, requestTimeout: 100_000 });
  try {
    const company = await client.companies.find("company-id");
    console.log(company.name, company.webUrl);
  } finally {
    await client.close();
  }
}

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

export async function uploadAgreement(client: EcourierClient, companyId: string) {
  const signed = await client.companies.submitAuthorisationPdf(companyId, {
    pdf: await readFile("signed-agreement.pdf"),
    signer: { firstName: "Ada", lastName: "Jensen", title: "Director" },
  });
  return signed.authorisation?.signed;
}

export async function pageThroughCompanies(client: EcourierClient) {
  const companies = client.companies.list({ country: ["DK", "SE"], signed: true, perPage: 50 });
  for await (const company of companies.items()) console.log(company.name);
  const page = await companies.page(2);
  console.log(page.items, page.currentPage, page.lastPage, page.perPage, page.total);
}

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

export async function removeRegistration(
  client: EcourierClient,
  participantId: string,
  companyId: string,
) {
  await client.participants.delete(participantId);
  await client.companies.delete(companyId);
}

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

export async function receiveDocuments(client: EcourierClient) {
  for await (const item of client.documents.list({ direction: Direction.Receive })) {
    const document = await client.documents.find(item.id);
    const raw: Response = await client.documents.get(item.id);
    console.log(document.createdAt, await raw.json());
  }
}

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

export function readStoredEvent(verifiedBody: Uint8Array) {
  const event = WebhookEventFactory.fromRequestBody(verifiedBody);
  if (event.event === WebhookEventType.Unknown)
    return { name: event.eventName, payload: event.payload };
  return event.document;
}
