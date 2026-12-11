import type { Channel, IdentifierScheme } from "../models/enums.js";
import { readParticipantLookupData, type ParticipantLookupData } from "../models/lookup.js";
import { segment, type Transport } from "../transport.js";
/** Search a network registry using a participant's network address. */
export interface LookupResource {
  /** Look up a participant and return its business card from the network's directory, with the
   * document types and profiles it can receive. A participant can be registered without a
   * business card, and the fields of the card are then null.
   * @param channel - Network on which to look up the participant.
   * @param scheme - Scheme of the participant's network address.
   * @param participantId - Identifier within the selected scheme.
   */
  findParticipant(
    channel: Channel,
    scheme: IdentifierScheme,
    participantId: string,
  ): Promise<ParticipantLookupData>;
  /** Return the HTTP response for the corresponding participant lookup.
   * @param channel - Network on which to look up the participant.
   * @param scheme - Scheme of the participant's network address.
   * @param participantId - Identifier within the selected scheme.
   */
  get(channel: Channel, scheme: IdentifierScheme, participantId: string): Promise<Response>;
}
/** Bind registry lookup to the client’s connection pool. */
export function lookup(transport: Transport): LookupResource {
  const path = (channel: string, scheme: string, id: string) => {
    const address = [
      segment(channel, "channel"),
      segment(scheme, "scheme"),
      segment(id, "participantId"),
    ];
    return "/lookup/participants/" + address.join("/");
  };
  return {
    async findParticipant(channel, scheme, participantId) {
      transport.assertOpen();
      return transport.model(
        "GET",
        path(channel, scheme, participantId),
        {},
        readParticipantLookupData,
      );
    },
    async get(channel, scheme, participantId) {
      transport.assertOpen();
      return transport.raw("GET", path(channel, scheme, participantId));
    },
  };
}
