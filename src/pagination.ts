import { Fields, integer, list, model, type Source } from "./reading.js";
import type { Transport } from "./transport.js";
/** One requested page with its server-reported totals. */
export interface Page<T> {
  /** Items in order on this page. */
  items: T[];
  /** One-based page number returned by the API. */
  currentPage: number;
  /** Last available page number. */
  lastPage: number;
  /** Number of items requested per page. */
  perPage: number;
  /** Total items across all pages. */
  total: number;
}

/** Lazily reads pages in order or fetches one page by number. */
export interface EcourierPaginator<T> extends AsyncIterable<T> {
  /** Iterate through every item, fetching a page only when iteration reaches it. */
  items(): AsyncIterableIterator<T>;
  /** Return one page with its totals.
   * @param number - Page number, starting at 1.
   */
  page(number: number): Promise<Page<T>>;
}
/** Build a lazy paginator using the response decoder for one item. */
export function paginate<T>(
  transport: Transport,
  path: string,
  filters: Record<string, string | string[]>,
  decode: (value: unknown, field: string, source: Source) => T,
): EcourierPaginator<T> {
  const readItemList = list(decode);
  /** Read one requested page and let the caller select the metadata it needs. */
  async function fetchPage<R>(number: number, read: (items: T[], meta: Fields) => R): Promise<R> {
    transport.assertOpen();
    return transport.model(
      "GET",
      path,
      { query: { ...filters, page: String(number) } },
      model("Page", (fields) => {
        const items = fields.get("data", readItemList);
        const meta = fields.get("meta", (value) => new Fields("Page", value, fields.source));
        return read(items, meta);
      }),
    );
  }
  /** Fetch the next page only after yielding the current page completely. */
  async function* items() {
    let number = 1;
    for (;;) {
      const page = await fetchPage(number, (items, meta) => ({
        items,
        last: meta.get("last_page", integer, undefined, "meta.last_page"),
      }));
      yield* page.items;
      if (number >= page.last) return;
      number++;
    }
  }
  return {
    items,
    [Symbol.asyncIterator]: items,
    page(number) {
      return fetchPage(number, (items, meta) => ({
        items,
        currentPage: meta.get("current_page", integer, undefined, "meta.current_page"),
        lastPage: meta.get("last_page", integer, undefined, "meta.last_page"),
        perPage: meta.get("per_page", integer, undefined, "meta.per_page"),
        total: meta.get("total", integer, undefined, "meta.total"),
      }));
    },
  };
}
/** Translate optional filters and the default page size into query parameters. */
export function filters(
  perPage: number | undefined,
  values: Record<string, string | string[] | boolean | undefined>,
) {
  const query: Record<string, string | string[]> = { per_page: String(perPage ?? 25) };
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) query[key] = typeof value === "boolean" ? String(value) : value;
  }
  return query;
}
