import type { Channel, Mode, IdentifierScheme } from "./enums.js";
import { model, string, bool, list, timestamp } from "../reading.js";
/** A company registered in this workspace. */
export interface CompanyData {
  /** Unique identifier assigned by eCourier. */
  id: string;
  /** Registered legal name. */
  name: string;
  /** Environment in which this company is registered. */
  mode: Mode;
  /** Registration number, kept in its original form. */
  companyNo: string;
  /** Instant when the company was created. */
  createdAt: Date;
  /** Instant when the registration was last updated. */
  updatedAt: Date;
  /** Country of registration. */
  country: string;
  /** The agreement, when one has been created. */
  authorisation: CompanyAuthorisationData | null;
  /** Participants registered for this company. */
  participants: CompanyParticipantData[];
  /** Opens the company in the eCourier portal. */
  webUrl: string;
}

/** Signing status of the company's authorisation agreement. */
export interface CompanyAuthorisationData {
  /** Signing completion has been recorded, including a signed PDF upload. */
  signed: boolean;
  /** Link to sign an outstanding agreement. */
  signUrl: string | null;
  /** Destination after signing, or null for the default confirmation page. */
  redirectUrl: string | null;
  /** Person designated to sign the agreement. */
  signer: CompanyAuthorisationSignerData;
}

/** Person who signs the company's authorisation agreement. */
export interface CompanyAuthorisationSignerData {
  /** Given name of the signer. At most 255 characters on submission. */
  firstName: string;
  /** Family name of the signer. At most 255 characters on submission. */
  lastName: string;
  /** Job title of the signer. At most 255 characters on submission. */
  title: string;
}

/** Network registration belonging to a company. */
export interface CompanyParticipantData {
  /** Participant identifier assigned by eCourier. */
  id: string;
  /** ICD-prefixed network address. */
  fullIdentifier: string;
  /** Scheme under which the identifier is registered. */
  scheme: IdentifierScheme;
  /** ICD code used in Peppol actor identifiers. */
  schemeIcd: string;
  /** Identifier within the selected scheme. */
  identifier: string;
  /** Networks on which this participant is registered. */
  channels: Channel[];
}

const readCompanyAuthorisationSignerData = model<CompanyAuthorisationSignerData>(
  "CompanyAuthorisationSignerData",
  (fields) => ({
    firstName: fields.get("first_name", string),
    lastName: fields.get("last_name", string),
    title: fields.get("title", string),
  }),
);
const readCompanyAuthorisationData = model<CompanyAuthorisationData>(
  "CompanyAuthorisationData",
  (fields) => ({
    signed: fields.get("signed", bool),
    signUrl: fields.optional("sign_url", string),
    redirectUrl: fields.optional("redirect_url", string),
    signer: fields.get("signer", readCompanyAuthorisationSignerData),
  }),
);
const readCompanyParticipantData = model<CompanyParticipantData>(
  "CompanyParticipantData",
  (fields) => ({
    id: fields.get("id", string),
    fullIdentifier: fields.get("full_identifier", string),
    scheme: fields.get("scheme", string),
    schemeIcd: fields.get("scheme_icd", string),
    identifier: fields.get("identifier", string),
    channels: fields.get("channels", list(string), []),
  }),
);
/** Decode the company details response. */
export const readCompanyData = model<CompanyData>("CompanyData", (fields) => ({
  id: fields.get("id", string),
  name: fields.get("name", string),
  mode: fields.get("mode", string),
  companyNo: fields.get("company_no", string),
  createdAt: fields.get("created_at", timestamp),
  updatedAt: fields.get("updated_at", timestamp),
  country: fields.get("country", string),
  authorisation: fields.optional("authorisation", readCompanyAuthorisationData),
  participants: fields.get("participants", list(readCompanyParticipantData), []),
  webUrl: fields.get("web_url", string),
}));

/** Registration details used to create a company. */
export interface CreateCompanyData {
  /** Registered legal name. At most 255 characters. */
  name: string;
  /** ISO 3166-1 alpha-2 country of registration. */
  country: string;
  /** Registration number. At most 255 characters. */
  companyNo: string;
  /** The company's signer. Required in the standard signing flow. Optional where the
   * custom signing flow or the intermediary flow is enabled for the team.
   */
  signer?: CompanyAuthorisationSignerData | null | undefined;
  /** HTTPS destination after signing. At most 2,048 characters. */
  redirectUrl?: string | null | undefined;
}
/** Changes to a registered company's legal name. */
export interface UpdateCompanyData {
  /** New legal name. At most 255 characters. */
  name: string;
}
/** An agreement signed outside the eCourier signing flow. */
export interface SubmitAuthorisationPdfData {
  /** Signed PDF as bytes or UTF-8 text, up to 1 MB. */
  pdf: Uint8Array | string;
  /** Person who signed the uploaded agreement. */
  signer: CompanyAuthorisationSignerData;
}
/** Company summary returned in a list. */
export interface CompanyListItemData {
  /** Identifier assigned by eCourier. */
  id: string;
  /** Registered legal name. */
  name: string;
  /** Country of registration. */
  country: string;
  /** Registration number as recorded by the company. */
  companyNo: string;
  /** Opens the company in the eCourier portal. */
  webUrl: string;
}
/** Read a company summary from one page. */
export const readCompanyListItemData = model<CompanyListItemData>(
  "CompanyListItemData",
  (fields) => ({
    id: fields.get("id", string),
    name: fields.get("name", string),
    country: fields.get("country", string),
    companyNo: fields.get("company_no", string),
    webUrl: fields.get("web_url", string),
  }),
);
