import type { ReadableStream } from "node:stream/web";
import { paginate, filters, type EcourierPaginator } from "../pagination.js";
import { required, segment, type Transport } from "../transport.js";
import { wellFormed } from "../writing.js";
import type {
  Channel,
  IdentifierScheme,
  Direction,
  DocumentStatus,
  Locale,
} from "../models/enums.js";
import type { InvoiceDocumentData } from "../models/invoices.js";
import {
  readDocumentListItemData,
  readDocumentData,
  readSendDocumentData,
  type DocumentData,
  type SendDocumentData,
  type DocumentListItemData,
} from "../models/documents.js";
/** Filters and page size for listing documents. */
export interface DocumentsListOptions {
  /** Match any selected delivery status. */
  status?: DocumentStatus | DocumentStatus[] | undefined;
  /** Match any selected network. */
  channel?: Channel | Channel[] | undefined;
  /** Match an associated company identifier exactly. */
  companyId?: string | string[] | undefined;
  /** Select outgoing or incoming documents. */
  direction?: Direction | Direction[] | undefined;
  /** Results per page, from 1 to 100. Defaults to 25. */
  perPage?: number | undefined;
}

/** Select labels for the HTML rendering. */
export interface DocumentsRenderAsHtmlOptions {
  /** Language of rendered labels. The API defaults to English. */
  locale?: Locale | undefined;
}
/** Select labels for the PDF rendering. */
export interface DocumentsRenderAsPdfOptions {
  /** Language of rendered labels. The API defaults to English. */
  locale?: Locale | undefined;
}

/** Set the delivery state of a received document. */
export interface DocumentsMarkDeliveredOptions {
  /** Defaults to true. False moves the document back to Ready. */
  delivered?: boolean | undefined;
}

/** Send, track and retrieve documents handled by the workspace. */
export interface DocumentsResource {
  /** Return a lazy paginator of sent and received document summaries, newest first.
   * @param options - Document filters and page size.
   */
  list(options?: DocumentsListOptions): EcourierPaginator<DocumentListItemData>;
  /** Return the document details, routing and delivery attempts.
   * @param document - Unique document identifier.
   */
  find(document: string): Promise<DocumentData>;
  /** Return the HTTP response for the corresponding document details request.
   * @param document - Unique document identifier.
   */
  get(document: string): Promise<Response>;
  /** Submit an invoice or credit note for conversion to the channel's XML schema.
   * Returns its document identifier.
   * @param channel - Network on which to send the document.
   * @param document - Invoice or credit note to submit.
   */
  sendJson(channel: Channel, document: InvoiceDocumentData): Promise<SendDocumentData>;
  /** Submit XML unchanged and return its document identifier. Validation runs asynchronously.
   * Read the document details or receive a webhook for the outcome.
   * @param xml - Original document bytes or UTF-8 text.
   * @param channel - Network on which to send the document.
   * @param senderScheme - Scheme of the sender's network address.
   * @param senderId - Sender identifier within that scheme.
   * @param recipientScheme - Scheme of the recipient's network address.
   * @param recipientId - Recipient identifier within that scheme.
   */
  sendXml(
    xml: Uint8Array | string,
    channel: Channel,
    senderScheme: IdentifierScheme,
    senderId: string,
    recipientScheme: IdentifierScheme,
    recipientId: string,
  ): Promise<SendDocumentData>;
  /** Return the XML content as a stream. The caller closes or cancels the stream.
   * @param document - Unique document identifier.
   */
  contentAsXml(document: string): Promise<ReadableStream<Uint8Array>>;
  /** Return an experimental HTML rendering as a stream. The caller closes the stream.
   * Applies to invoices and credit notes, except XRechnung Extension documents. Expired XML
   * raises GoneError.
   * @param document - Unique document identifier.
   * @param options - Language of labels in the rendering.
   */
  renderAsHtml(
    document: string,
    options?: DocumentsRenderAsHtmlOptions,
  ): Promise<ReadableStream<Uint8Array>>;
  /** Return an experimental PDF rendering as a stream. The caller closes the stream.
   * Applies to invoices and credit notes, except XRechnung Extension documents. Expired XML
   * raises GoneError.
   * @param document - Unique document identifier.
   * @param options - Language of labels in the rendering.
   */
  renderAsPdf(
    document: string,
    options?: DocumentsRenderAsPdfOptions,
  ): Promise<ReadableStream<Uint8Array>>;
  /** Update a received document in Ready or Delivered and return its details.
   * @param document - Unique document identifier.
   * @param options - Delivery flag to set.
   */
  markDelivered(document: string, options?: DocumentsMarkDeliveredOptions): Promise<DocumentData>;
}
/** Bind document operations to the client’s connection pool. */
export function documents(transport: Transport): DocumentsResource {
  const path = (id: string) => "/documents/" + segment(id, "document");
  return {
    list(options = {}) {
      transport.assertOpen();
      return paginate(
        transport,
        "/documents",
        filters(options.perPage, {
          "filter[status][]": options.status,
          "filter[channel][]": options.channel,
          "filter[company_id][]": options.companyId,
          "filter[direction][]": options.direction,
        }),
        readDocumentListItemData,
      );
    },
    async find(document) {
      transport.assertOpen();
      return transport.model("GET", path(document), {}, readDocumentData);
    },
    async get(document) {
      transport.assertOpen();
      return transport.raw("GET", path(document));
    },
    async sendJson(channel, document) {
      transport.assertOpen();
      return transport.model(
        "POST",
        "/documents/json",
        {
          payload: {
            channel: required(channel, "channel"),
            document: required(document, "document"),
          },
        },
        readSendDocumentData,
      );
    },
    async sendXml(xml, channel, senderScheme, senderId, recipientScheme, recipientId) {
      transport.assertOpen();
      return transport.model(
        "POST",
        "/documents/xml",
        {
          body: wellFormed(required(xml, "xml"), "xml"),
          headers: {
            "Content-Type": "application/xml",
            "Ecourier-Channel": channel,
            "Ecourier-Sender-Scheme": senderScheme,
            "Ecourier-Sender-Id": senderId,
            "Ecourier-Recipient-Scheme": recipientScheme,
            "Ecourier-Recipient-Id": recipientId,
          },
        },
        readSendDocumentData,
      );
    },
    async contentAsXml(document) {
      transport.assertOpen();
      return transport.stream(path(document) + "/xml");
    },
    async renderAsHtml(document, options = {}) {
      transport.assertOpen();
      const { locale } = options;
      return transport.stream(path(document) + "/html", {
        query: locale === undefined ? {} : { locale },
      });
    },
    async renderAsPdf(document, options = {}) {
      transport.assertOpen();
      const { locale } = options;
      return transport.stream(path(document) + "/pdf", {
        query: locale === undefined ? {} : { locale },
      });
    },
    async markDelivered(document, options = {}) {
      transport.assertOpen();
      const { delivered = true } = options;
      return transport.model(
        "PATCH",
        path(document) + "/delivered",
        { payload: { delivered } },
        readDocumentData,
      );
    },
  };
}
