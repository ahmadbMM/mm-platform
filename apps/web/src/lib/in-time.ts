/** The longest Home waits for a part of it that it can do without: as long as for one answer of the database
 *  (lib/account.ts rpcServer), which it may already be waiting for beside it. */
const WAIT_MS = 4000;

/** What a read answers, or null when it fails or has not answered in time: the part is then left out, and never holds the page. */
export async function inTime<T>(read: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((r) => { timer = setTimeout(() => r(null), WAIT_MS); });
  try {
    return await Promise.race([read.catch(() => null), late]);
  } finally {
    clearTimeout(timer);
  }
}
