/** A database that takes longer than this to name a page is taken for down. */
export const READ_LIMIT_MS = 5_000;

/**
 * The read, or a rejection once the limit passes, for the reads every address
 * waits for. The database client gives up on each request after the same time
 * (`DATABASE_REQUEST_TIMEOUT_MS`), but not on one still waiting for its turn.
 */
export async function withinReadLimit<T>(read: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`No answer within ${READ_LIMIT_MS} ms`)),
      READ_LIMIT_MS,
    );
  });
  try {
    return await Promise.race([read, limit]);
  } finally {
    clearTimeout(timer);
  }
}
