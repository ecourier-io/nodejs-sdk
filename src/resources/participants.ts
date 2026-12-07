import { paginate, filters, type EcourierPaginator } from "../pagination.js";
import { required, segment, type Transport } from "../transport.js";
import type { Channel, IdentifierScheme } from "../models/enums.js";
import {
  readParticipantData,
  type ParticipantData,
  type CreateParticipantData,
  type UpdateParticipantData,
} from "../models/participants.js";
/** Filters and page size for participant registrations. */
export interface ParticipantsListOptions {
  /** Match any owning company identifier. */
  companyId?: string | string[] | undefined;
  /** Match any network identifier scheme. */
  scheme?: IdentifierScheme | IdentifierScheme[] | undefined;
  /** Match any configured network. */
  channel?: Channel | Channel[] | undefined;
  /** Results per page, from 1 to 100. Defaults to 25. */
  perPage?: number | undefined;
}

/** Manage the workspace's network participants. */
export interface ParticipantsResource {
  /** Return a lazy paginator of participant registrations.
   * @param options - Participant filters and page size.
   */
  list(options?: ParticipantsListOptions): EcourierPaginator<ParticipantData>;
  /** Return the registered participant and its associated company.
   * @param participant - Participant identifier assigned by eCourier.
   */
  find(participant: string): Promise<ParticipantData>;
  /** Return the HTTP response for the corresponding participant details request.
   * @param participant - Participant identifier assigned by eCourier.
   */
  get(participant: string): Promise<Response>;
  /** Create a participant for a company with signed authorisation and return its details.
   * Network registration is queued. Check channel activation in the portal.
   * @param participant - Company, network address and channels to register.
   */
  create(participant: CreateParticipantData): Promise<ParticipantData>;
  /** Update a registration and return its resulting details.
   * @param participant - Participant identifier assigned by eCourier.
   * @param data - Changes to configured channels or capability set.
   */
  update(participant: string, data: UpdateParticipantData): Promise<ParticipantData>;
  /** Remove a participant and resolve when the request completes.
   * @param participant - Participant identifier assigned by eCourier.
   */
  delete(participant: string): Promise<void>;
}
/** Bind participant operations to the client’s connection pool. */
export function participants(transport: Transport): ParticipantsResource {
  const path = (id: string) => "/participants/" + segment(id, "participant");
  return {
    list(options = {}) {
      transport.assertOpen();
      return paginate(
        transport,
        "/participants",
        filters(options.perPage, {
          "filter[company_id][]": options.companyId,
          "filter[scheme][]": options.scheme,
          "filter[channel][]": options.channel,
        }),
        readParticipantData,
      );
    },
    async find(participant) {
      transport.assertOpen();
      return transport.model("GET", path(participant), {}, readParticipantData);
    },
    async get(participant) {
      transport.assertOpen();
      return transport.raw("GET", path(participant));
    },
    async create(participant) {
      transport.assertOpen();
      return transport.model(
        "POST",
        "/participants",
        { payload: required(participant, "participant"), argument: "participant" },
        readParticipantData,
      );
    },
    async update(participant, data) {
      transport.assertOpen();
      return transport.model(
        "PATCH",
        path(participant),
        { payload: required(data, "data"), argument: "data" },
        readParticipantData,
      );
    },
    async delete(participant) {
      transport.assertOpen();
      return transport.remove(path(participant));
    },
  };
}
