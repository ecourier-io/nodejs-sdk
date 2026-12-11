import { type Transport, required, segment, multipart } from "../transport.js";
import { wellFormed } from "../writing.js";
import { readCompanyData, type CompanyData } from "../models/companies.js";
import { filters, paginate, type EcourierPaginator } from "../pagination.js";
import type { Channel } from "../models/enums.js";
import {
  readCompanyListItemData,
  type CreateCompanyData,
  type UpdateCompanyData,
  type SubmitAuthorisationPdfData,
  type CompanyListItemData,
} from "../models/companies.js";
/** Filters and page size for the company list. */
export interface CompaniesListOptions {
  /** Match a participant registered on any selected channel. */
  channel?: Channel | Channel[] | undefined;
  /** Match any registration number exactly. */
  companyNo?: string | string[] | undefined;
  /** Match any country of registration. */
  country?: string | string[] | undefined;
  /** Match part of a legal name. */
  name?: string | string[] | undefined;
  /** Select companies with or without a signed authorisation. */
  signed?: boolean | undefined;
  /** Results per page, from 1 to 100. Defaults to 25. */
  perPage?: number | undefined;
}

/** Companies registered in the workspace selected by the API key. */
export interface CompaniesResource {
  /** Return a lazy paginator of this team's companies in name order (A–Z).
   * @param options - Filters and number of results per page.
   */
  list(options?: CompaniesListOptions): EcourierPaginator<CompanyListItemData>;
  /** Return company details, including participants and authorisation.
   * @param company - Unique company identifier.
   */
  find(company: string): Promise<CompanyData>;
  /** Return the HTTP response for the same company details request.
   * @param company - Unique company identifier.
   */
  get(company: string): Promise<Response>;
  /** Register a company and return its details. In the standard signing flow, give a signer,
   * direct the customer to the signing URL, and wait for signed authorisation before creating
   * participants. In the custom signing flow, no agreement is created: upload the signed PDF
   * separately. In the intermediary flow, no agreement is created, and participants can be
   * created as soon as the company exists.
   * @param company - Registration details and optional signing information.
   */
  create(company: CreateCompanyData): Promise<CompanyData>;
  /** Update a company's registration and return its details.
   * @param company - Unique company identifier.
   * @param data - Revised legal name.
   */
  update(company: string, data: UpdateCompanyData): Promise<CompanyData>;
  /** Upload a signed agreement and return the updated company. For the custom signing flow,
   * where you collect each customer's signed authorisation yourself. Requires a Custom Signing
   * Agreement and a PDF up to 1 MB. Existing authorisations cannot be replaced.
   * A successful upload records signing completion while staff review is pending.
   * @param company - Unique company identifier.
   * @param data - PDF and signer details.
   */
  submitAuthorisationPdf(company: string, data: SubmitAuthorisationPdfData): Promise<CompanyData>;
  /** Soft-delete this company and its child companies. Resolves after deletion.
   * The API refuses deletion if any company in the tree still has participants.
   * @param company - Unique company identifier.
   */
  delete(company: string): Promise<void>;
}
/** Bind company operations to the client’s connection pool. */
export function companies(transport: Transport): CompaniesResource {
  const path = (id: string) => "/companies/" + segment(id, "company");
  return {
    list(options = {}) {
      transport.assertOpen();
      return paginate(
        transport,
        "/companies",
        filters(options.perPage, {
          "filter[channel][]": options.channel,
          "filter[company_no][]": options.companyNo,
          "filter[country][]": options.country,
          "filter[name][]": options.name,
          "filter[signed]": options.signed,
        }),
        readCompanyListItemData,
      );
    },
    async find(company) {
      transport.assertOpen();
      return transport.model("GET", path(company), {}, readCompanyData);
    },
    async get(company) {
      transport.assertOpen();
      return transport.raw("GET", path(company));
    },
    async create(company) {
      transport.assertOpen();
      return transport.model(
        "POST",
        "/companies",
        { payload: required(company, "company"), argument: "company" },
        readCompanyData,
      );
    },
    async update(company, data) {
      transport.assertOpen();
      return transport.model(
        "PATCH",
        path(company),
        { payload: required(data, "data"), argument: "data" },
        readCompanyData,
      );
    },
    async submitAuthorisationPdf(company, data) {
      transport.assertOpen();
      const target = path(company) + "/authorisation/pdf";
      // A form has no null, so the two members it is made of are needed before it is.
      const { pdf, signer } = required(data, "data");
      const file = wellFormed(required(pdf, "data.pdf"), "data.pdf");
      const { firstName, lastName, title } = required(signer, "data.signer");
      const form = multipart({
        pdf: { bytes: file, filename: "authorisation.pdf", contentType: "application/pdf" },
        "signer[first_name]": wellFormed(firstName, "data.signer.firstName"),
        "signer[last_name]": wellFormed(lastName, "data.signer.lastName"),
        "signer[title]": wellFormed(title, "data.signer.title"),
      });
      return transport.model("POST", target, {}, readCompanyData, form);
    },
    async delete(company) {
      transport.assertOpen();
      return transport.remove(path(company));
    },
  };
}
