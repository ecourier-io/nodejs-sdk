import type {
  Channel,
  Direction,
  DocumentAttemptStatus,
  DocumentStatus,
  DocumentType,
  Mode,
  SubmissionFormat,
  IdentifierScheme,
} from "./enums.js";
import { model, string, timestamp, list } from "../reading.js";
/** Company associated with the document. */
export interface DocumentCompanyData {
  /** Company identifier assigned by eCourier. */
  id: string;
  /** Registered legal name. */
  name: string;
}
/** Read DocumentCompanyData from the response. */
const readDocumentCompanyData = model<DocumentCompanyData>("DocumentCompanyData", (fields) => ({
  id: fields.get("id", string),
  name: fields.get("name", string),
}));

/** Network address used to route the document. */
export interface DocumentParticipantData {
  /** Scheme and identifier in ICD-prefixed form. */
  fullIdentifier: string;
  /** Scheme under which the participant is addressed. */
  scheme: IdentifierScheme;
  /** ICD code used in Peppol actor identifiers. */
  schemeIcd: string;
  /** Network identifier without the scheme prefix. */
  identifier: string;
}
/** Read DocumentParticipantData from the response. */
const readDocumentParticipantData = model<DocumentParticipantData>(
  "DocumentParticipantData",
  (fields) => ({
    fullIdentifier: fields.get("full_identifier", string),
    scheme: fields.get("scheme", string),
    schemeIcd: fields.get("scheme_icd", string),
    identifier: fields.get("identifier", string),
  }),
);

/** A recorded attempt to deliver an outgoing document. */
export interface DocumentAttemptData {
  /** Outcome reported for this attempt. */
  status: DocumentAttemptStatus;
  /** Human-readable failure reason, when available. */
  errorMessage: string | null;
  /** End-to-end message UUID used for this attempt. */
  e2eMessageUuid: string;
  /** Network transmission identifier when the attempt succeeded. */
  e2eTransmissionId: string | null;
  /** Instant when the attempt started. */
  createdAt: Date;
}
/** Read DocumentAttemptData from the response. */
const readDocumentAttemptData = model<DocumentAttemptData>("DocumentAttemptData", (fields) => ({
  status: fields.get("status", string),
  errorMessage: fields.optional("error_message", string),
  e2eMessageUuid: fields.get("e2e_message_uuid", string),
  e2eTransmissionId: fields.optional("e2e_transmission_id", string),
  createdAt: fields.get("created_at", timestamp),
}));

/** Identifiers and profiles extracted from the document XML. */
export interface DocumentUblData {
  /** Business document number when extracted. */
  id: string | null;
  /** UBL instance UUID when extracted. */
  uuid: string | null;
  /** UBL ProfileID when present. */
  profileId: string | null;
  /** UBL CustomizationID when present. */
  customizationId: string | null;
}
/** Read DocumentUblData from the response. */
const readDocumentUblData = model<DocumentUblData>("DocumentUblData", (fields) => ({
  id: fields.optional("id", string),
  uuid: fields.optional("uuid", string),
  profileId: fields.optional("profile_id", string),
  customizationId: fields.optional("customization_id", string),
}));

/** One issue reported while validating the business document. */
export interface DocumentValidationIssueData {
  /** Machine-readable validation rule identifier. */
  code: string | null;
  /** Description of the issue. */
  message: string;
  /** XPath or line number locating the problem in the document. */
  location: string | null;
}
/** Read DocumentValidationIssueData from the response. */
const readDocumentValidationIssueData = model<DocumentValidationIssueData>(
  "DocumentValidationIssueData",
  (fields) => ({
    code: fields.optional("code", string),
    message: fields.get("message", string),
    location: fields.optional("location", string),
  }),
);

/** Issues found during document validation. */
export interface DocumentValidationData {
  /** Critical issues that failed validation. */
  errors: DocumentValidationIssueData[];
  /** Non-critical issues found during validation. */
  warnings: DocumentValidationIssueData[];
}
/** Read DocumentValidationData from the response. */
const readDocumentValidationData = model<DocumentValidationData>(
  "DocumentValidationData",
  (fields) => ({
    errors: fields.get("errors", list(readDocumentValidationIssueData), []),
    warnings: fields.get("warnings", list(readDocumentValidationIssueData), []),
  }),
);

/** Document details, including routing and delivery history. */
export interface DocumentData {
  /** Document identifier assigned by eCourier. */
  id: string;
  /** Latest delivery status. */
  status: DocumentStatus;
  /** Network used for delivery. */
  channel: Channel;
  /** Live or test environment of the document. */
  mode: Mode;
  /** Whether the workspace sent or received the document. */
  direction: Direction;
  /** Business document type. */
  type: DocumentType;
  /** Format originally submitted. */
  submissionFormat: SubmissionFormat;
  /** Network address of the sending party. */
  sender: DocumentParticipantData;
  /** Network address of the receiving party. */
  recipient: DocumentParticipantData;
  /** End-to-end UUID for the latest successful delivery. */
  latestE2eMessageUuid: string | null;
  /** Network transmission identifier for the latest successful delivery. */
  latestE2eTransmissionId: string | null;
  /** Associated company in this workspace. */
  company: DocumentCompanyData | null;
  /** Opens the document in the eCourier portal. */
  webUrl: string;
  /** Instant when the document was created. */
  createdAt: Date;
  /** Instant of transmission between access points. */
  transmittedAt: Date | null;
  /** Identifiers extracted from the UBL document. */
  ubl: DocumentUblData;
  /** Validation errors and warnings. */
  validation: DocumentValidationData;
  /** Delivery attempts, oldest first. Empty for received documents. */
  attempts: DocumentAttemptData[];
}
/** Read DocumentData from the response. */
export const readDocumentData = model<DocumentData>("DocumentData", (fields) => ({
  id: fields.get("id", string),
  status: fields.get("status", string),
  channel: fields.get("channel", string),
  mode: fields.get("mode", string),
  direction: fields.get("direction", string),
  type: fields.get("type", string),
  submissionFormat: fields.get("submission_format", string),
  sender: fields.get("sender", readDocumentParticipantData),
  recipient: fields.get("recipient", readDocumentParticipantData),
  latestE2eMessageUuid: fields.optional("latest_e2e_message_uuid", string),
  latestE2eTransmissionId: fields.optional("latest_e2e_transmission_id", string),
  company: fields.optional("company", readDocumentCompanyData),
  webUrl: fields.get("web_url", string),
  createdAt: fields.get("created_at", timestamp),
  transmittedAt: fields.optional("transmitted_at", timestamp),
  ubl: fields.get("ubl", readDocumentUblData),
  validation: fields.get("validation", readDocumentValidationData),
  attempts: fields.get("attempts", list(readDocumentAttemptData), []),
}));

/** Identifiers extracted from a listed document. */
export interface DocumentListUblData {
  /** Business document number, if present. */
  id: string | null;
  /** Business document UUID, if present. */
  uuid: string | null;
}

const readDocumentListUblData = model<DocumentListUblData>("DocumentListUblData", (fields) => ({
  id: fields.optional("id", string),
  uuid: fields.optional("uuid", string),
}));

/** Document summary returned by a list. */
export interface DocumentListItemData {
  /** Document identifier assigned by eCourier. */
  id: string;
  /** Latest delivery status. */
  status: DocumentStatus;
  /** Network used for delivery. */
  channel: Channel;
  /** Whether the workspace sent or received the document. */
  direction: Direction;
  /** Business document classification. */
  type: DocumentType;
  /** Instant when the document was created. */
  createdAt: Date;
  /** Associated company in this workspace. */
  company: DocumentCompanyData | null;
  /** Identifiers in the business document. */
  ubl: DocumentListUblData;
  /** Opens the document in the eCourier portal. */
  webUrl: string;
}
/** Read DocumentListItemData from the response. */
export const readDocumentListItemData = model<DocumentListItemData>(
  "DocumentListItemData",
  (fields) => ({
    id: fields.get("id", string),
    status: fields.get("status", string),
    channel: fields.get("channel", string),
    direction: fields.get("direction", string),
    type: fields.get("type", string),
    createdAt: fields.get("created_at", timestamp),
    company: fields.optional("company", readDocumentCompanyData),
    ubl: fields.get("ubl", readDocumentListUblData),
    webUrl: fields.get("web_url", string),
  }),
);

/** Receipt for a submitted document. */
export interface SendDocumentData {
  /** Identifier used to retrieve the submitted document. */
  id: string;
}
/** Read SendDocumentData from the response. */
export const readSendDocumentData = model<SendDocumentData>("SendDocumentData", (fields) => ({
  id: fields.get("id", string),
}));
