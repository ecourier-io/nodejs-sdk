import type { Channel, Mode, IdentifierScheme } from "./enums.js";
import { model, string, list, timestamp } from "../reading.js";
/** Network registration to create for an existing company. */
export interface CreateParticipantData {
  /** Identifier of the company that owns this participant. */
  companyId: string;
  /** Scheme of the participant's network address. */
  scheme: IdentifierScheme;
  /** Network identifier, up to 50 characters. Optional for an assigned GLN. */
  identifier?: string | null | undefined;
  /** Networks to register on. At least one channel. */
  channels: Channel[];
  /** Selected capability set, or null for the default. */
  capabilitySetId?: string | null | undefined;
}

/** Changes to a participant's configured registration. */
export interface UpdateParticipantData {
  /** Replacement networks, at least one. Omit to retain existing channels. */
  channels?: Channel[] | undefined;
  /** Omit to keep the current set, or pass null to restore the default. */
  capabilitySetId?: string | null | undefined;
}

/** Company to which the participant belongs. */
export interface ParticipantCompanyData {
  /** Company identifier assigned by eCourier. */
  id: string;
  /** Registered legal name. */
  name: string;
}
/** Read ParticipantCompanyData from the response. */
const readParticipantCompanyData = model<ParticipantCompanyData>(
  "ParticipantCompanyData",
  (fields) => ({
    id: fields.get("id", string),
    name: fields.get("name", string),
  }),
);

/** Capability set selected for a network registration. */
export interface ParticipantCapabilitySetData {
  /** Identifier of the selected set. */
  id: string;
  /** Name shown for the capability set. */
  name: string;
}
/** Read ParticipantCapabilitySetData from the response. */
const readParticipantCapabilitySetData = model<ParticipantCapabilitySetData>(
  "ParticipantCapabilitySetData",
  (fields) => ({
    id: fields.get("id", string),
    name: fields.get("name", string),
  }),
);

/** Participant registration and its configured channels. */
export interface ParticipantData {
  /** Participant identifier assigned by eCourier. */
  id: string;
  /** Company that owns this registration. */
  company: ParticipantCompanyData;
  /** Selected capability set, or null for the default. */
  capabilitySet: ParticipantCapabilitySetData | null;
  /** Environment in which this participant is registered. */
  mode: Mode;
  /** Scheme of the participant's network address. */
  scheme: IdentifierScheme;
  /** ICD code used in Peppol actor identifiers. */
  schemeIcd: string;
  /** Network identifier without a scheme prefix. */
  identifier: string;
  /** ICD-prefixed network address. */
  fullIdentifier: string;
  /** Configured channels. Network activation is asynchronous. */
  channels: Channel[];
  /** Instant when the participant was registered. */
  createdAt: Date;
  /** Instant when the registration was last updated. */
  updatedAt: Date;
  /** Opens the company's participants tab in the portal. */
  webUrl: string;
}
/** Read ParticipantData from the response. */
export const readParticipantData = model<ParticipantData>("ParticipantData", (fields) => ({
  id: fields.get("id", string),
  company: fields.get("company", readParticipantCompanyData),
  capabilitySet: fields.optional("capability_set", readParticipantCapabilitySetData),
  mode: fields.get("mode", string),
  scheme: fields.get("scheme", string),
  schemeIcd: fields.get("scheme_icd", string),
  identifier: fields.get("identifier", string),
  fullIdentifier: fields.get("full_identifier", string),
  channels: fields.get("channels", list(string), []),
  createdAt: fields.get("created_at", timestamp),
  updatedAt: fields.get("updated_at", timestamp),
  webUrl: fields.get("web_url", string),
}));
