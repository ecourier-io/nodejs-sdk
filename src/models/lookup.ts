import type { Channel, Mode } from "./enums.js";
import { model, string } from "../reading.js";
/** Registration returned by a lookup in the selected network. */
export interface ParticipantLookupData {
  /** Network on which the participant was looked up. */
  channel: Channel;
  /** Live or test registry used for the lookup. */
  mode: Mode;
  /** Registered legal name of the participant. */
  entityName: string;
  /** Country of registration when known. */
  country: string | null;
  /** Registration date in YYYY-MM-DD form. */
  registrationDate: string;
  /** Organisation registration number. */
  orgNo: string;
  /** Link to the registration in the network registry. */
  registryUrl: string;
}
/** Read ParticipantLookupData from the response. */
export const readParticipantLookupData = model<ParticipantLookupData>(
  "ParticipantLookupData",
  (fields) => ({
    channel: fields.get("channel", string),
    mode: fields.get("mode", string),
    entityName: fields.get("entityName", string),
    country: fields.optional("country", string),
    registrationDate: fields.get("registrationDate", string),
    orgNo: fields.get("orgNo", string),
    registryUrl: fields.get("registryUrl", string),
  }),
);
