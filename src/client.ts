import { lookup, type LookupResource } from "./resources/lookup.js";
import { participants, type ParticipantsResource } from "./resources/participants.js";
import { documents, type DocumentsResource } from "./resources/documents.js";
import { Transport, type EcourierClientOptions, type RequestOptions } from "./transport.js";
import { companies, type CompaniesResource } from "./resources/companies.js";
/** An eCourier REST client sharing connections across the workspace's resources. */
export class EcourierClient {
  readonly #transport: Transport;
  /** Manage the companies registered in this workspace. */
  readonly companies: CompaniesResource;
  /** Send, receive and inspect business documents. */
  readonly documents: DocumentsResource;
  /** Manage network registrations and capability sets. */
  readonly participants: ParticipantsResource;
  /** Find participant registrations in the network registry. */
  readonly lookup: LookupResource;
  /** Open a client for the workspace and mode selected by the key. A key that is empty or cannot
   * be sent in a header, a timeout that is not a finite number above zero or is longer than a
   * timer waits, or a base URL the client cannot use raises InvalidArgumentError.
   * @param apiKey - Workspace API key for test or live mode.
   * @param options - Override the base URL or the deadlines in milliseconds.
   */
  constructor(apiKey: string, options: EcourierClientOptions = {}) {
    this.#transport = new Transport(apiKey, options);
    this.companies = companies(this.#transport);
    this.documents = documents(this.#transport);
    this.participants = participants(this.#transport);
    this.lookup = lookup(this.#transport);
  }
  /** Send an authenticated request and return its HTTP response.
   * @param method - HTTP method to send.
   * @param path - Endpoint relative to the configured API base path.
   * @param options - Query, headers and request body.
   */
  request(method: string, path: string, options?: RequestOptions): Promise<Response> {
    return this.#transport.raw(method, path, options);
  }
  /** Close pooled connections, interrupting pending requests and unread bodies. A later call is
   * refused before any request, with undici's ClientDestroyedError and not a NetworkError. */
  close(): Promise<void> {
    return this.#transport.close();
  }
}
