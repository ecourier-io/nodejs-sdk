import type { Channel, DocumentType, Mode } from "./enums.js";
import { model, string, bool, list } from "../reading.js";
/** A participant as found on a network: its business card, when it has one in the network's
 * directory, and the document types and profiles it has registered. */
export interface ParticipantLookupData {
  /** Network on which the participant was looked up. */
  channel: Channel;
  /** Live or test registry used for the lookup. */
  mode: Mode;
  /** Registered legal name of the participant. Null when it has no business card in the
   * network's directory. */
  entityName: string | null;
  /** Country of registration when known. */
  country: string | null;
  /** Registration date in YYYY-MM-DD form. Null when the participant has no business card in
   * the network's directory. */
  registrationDate: string | null;
  /** Organisation registration number. Null when the business card has none, as Peppol
   * business cards usually do not, or when the participant has no business card. */
  orgNo: string | null;
  /** Link to details of the participant: the network's directory or registry, or, for a Peppol
   * participant with no business card, its SML and SMP registration. */
  registryUrl: string;
  /** Free-text geographic information, when given. */
  geoInfo: string | null;
  /** Free-text additional information, when given. */
  additionalInfo: string | null;
  /** Websites listed on the business card. */
  websites: string[];
  /** Contacts listed on the business card. */
  contacts: ParticipantLookupContactData[];
  /** Document types the participant has registered, each with the profiles it accepts them
   * with. */
  documentTypes: ParticipantLookupDocumentTypeData[];
}

/** A contact on the business card of a participant that was looked up. */
export interface ParticipantLookupContactData {
  /** Kind of contact, as the business card gives it. */
  type: string | null;
  /** Name of the person or department. */
  name: string | null;
  /** Telephone number of the contact. */
  phoneNumber: string | null;
  /** Email address of the contact. */
  email: string | null;
}

/** A document type that a participant has registered on a network. */
export interface ParticipantLookupDocumentTypeData {
  /** Document type identifier the participant has registered, such as
   * busdox-docid-qns::urn:oasis:names:specification:ubl:schema:xsd:Invoice-2::Invoice##...::2.1. */
  id: string;
  /** Kind of document, or Other when eCourier does not know it. */
  type: DocumentType;
  /** Readable name for the document type, such as Peppol BIS 3.0, when one can be worked out. */
  name: string | null;
  /** Profiles, also called processes, the participant accepts this document type with. */
  profiles: ParticipantLookupProfileData[];
}

/** A profile that a participant accepts a document type with. */
export interface ParticipantLookupProfileData {
  /** Process identifier the participant has registered, such as
   * urn:fdc:peppol.eu:2017:poacc:billing:01:1.0. */
  id: string;
  /** Name of the profile, when eCourier recognises it. */
  name: string | null;
  /** Whether eCourier can send and receive documents with this profile. */
  supported: boolean;
}

const readParticipantLookupContactData = model<ParticipantLookupContactData>(
  "ParticipantLookupContactData",
  (fields) => ({
    type: fields.optional("type", string),
    name: fields.optional("name", string),
    phoneNumber: fields.optional("phoneNumber", string),
    email: fields.optional("email", string),
  }),
);
const readParticipantLookupProfileData = model<ParticipantLookupProfileData>(
  "ParticipantLookupProfileData",
  (fields) => ({
    id: fields.get("id", string),
    name: fields.optional("name", string),
    supported: fields.get("supported", bool),
  }),
);
const readParticipantLookupDocumentTypeData = model<ParticipantLookupDocumentTypeData>(
  "ParticipantLookupDocumentTypeData",
  (fields) => ({
    id: fields.get("id", string),
    type: fields.get("type", string),
    name: fields.optional("name", string),
    profiles: fields.get("profiles", list(readParticipantLookupProfileData), []),
  }),
);
/** Read ParticipantLookupData from the response. */
export const readParticipantLookupData = model<ParticipantLookupData>(
  "ParticipantLookupData",
  (fields) => ({
    channel: fields.get("channel", string),
    mode: fields.get("mode", string),
    entityName: fields.optional("entityName", string),
    country: fields.optional("country", string),
    registrationDate: fields.optional("registrationDate", string),
    orgNo: fields.optional("orgNo", string),
    registryUrl: fields.get("registryUrl", string),
    geoInfo: fields.optional("geoInfo", string),
    additionalInfo: fields.optional("additionalInfo", string),
    websites: fields.get("websites", list(string), []),
    contacts: fields.get("contacts", list(readParticipantLookupContactData), []),
    documentTypes: fields.get("documentTypes", list(readParticipantLookupDocumentTypeData), []),
  }),
);
