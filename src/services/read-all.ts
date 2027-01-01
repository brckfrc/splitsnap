/**
 * The API answers with at most 1000 rows (`max_rows` in `supabase/config.toml`,
 * `PGRST_DB_MAX_ROWS` on the server) and does not say that there were more. A
 * list that is cut off there gives wrong balances without any error, so
 * everything a balance is computed from is read page by page.
 */
export const PAGE_SIZE = 1000;

/** Ids go into the URL, about 37 characters each; proxies refuse very long ones. */
export const IDS_PER_REQUEST = 100;

type Answer = { data: unknown; error: { message: string } | null };

/**
 * Reads every row. `page` must apply `.range(from, to)` to a query with a fixed
 * order, or rows can repeat or go missing between two pages.
 */
export async function readAll<Row>(page: (from: number, to: number) => PromiseLike<Answer>): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const batch = (data ?? []) as Row[];
    for (const row of batch) rows.push(row);
    if (batch.length < PAGE_SIZE) return rows;
  }
}

/** `readAll` for the rows that belong to `ids`, a hundred ids per request. */
export async function readAllByIds<Row>(
  ids: string[],
  page: (ids: string[], from: number, to: number) => PromiseLike<Answer>,
): Promise<Row[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += IDS_PER_REQUEST) chunks.push(ids.slice(i, i + IDS_PER_REQUEST));
  const parts = await Promise.all(chunks.map((chunk) => readAll<Row>((from, to) => page(chunk, from, to))));
  return parts.flat();
}
