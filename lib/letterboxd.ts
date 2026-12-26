import { list, put } from "@vercel/blob";
import Parser from "rss-parser";

export type WatchEntry = {
  filmTitle: string;
  filmYear: string;
  link: string;
  memberRating: null | number;
  posterUrl: null | string;
  review: null | string;
  watchedDate: string;
};

const BLOB_PATHNAME = "letterboxd/watches.json";

/**
 * Returns the saved watch history, or an empty list if nothing has been saved yet.
 *
 * Throws if the history exists but can't be read. Callers write the merged
 * result back, so treating a failed read as "no history" would erase it.
 */
export async function readBlob(): Promise<WatchEntry[]> {
  const { blobs } = await list({ limit: 1, prefix: BLOB_PATHNAME });
  if (blobs.length === 0) return [];

  const response = await fetch(blobs[0].url);
  if (!response.ok) {
    throw new Error(
      `Failed to read Letterboxd data from blob: ${response.status}`,
    );
  }

  const entries: unknown = await response.json();
  if (!Array.isArray(entries)) {
    throw new Error("Failed to read Letterboxd data from blob: not a list");
  }
  return entries as WatchEntry[];
}

export async function writeBlob(entries: WatchEntry[]): Promise<void> {
  await put(BLOB_PATHNAME, JSON.stringify(entries), {
    access: "public",
    allowOverwrite: true,
    contentType: "application/json",
  });
}

export async function parseRssFeed(): Promise<WatchEntry[]> {
  const parser = new Parser({
    customFields: {
      item: [
        ["letterboxd:filmTitle", "filmTitle"],
        ["letterboxd:filmYear", "filmYear"],
        ["letterboxd:memberRating", "memberRating"],
        ["letterboxd:watchedDate", "watchedDate"],
      ],
    },
  });

  try {
    const feed = await parser.parseURL("https://letterboxd.com/seba1342/rss/");

    return feed.items
      .map((item) => {
        const fields = item as unknown as Record<string, string>;
        const description = item.content ?? fields["content:encoded"] ?? "";

        const posterMatch = description.match(/<img\s+src="([^"]+)"/);
        const posterUrl = posterMatch?.[1] ?? null;

        const paragraphs = description.match(/<p>(?!<img)([\s\S]*?)<\/p>/g) ?? [];
        const reviewParts = paragraphs
          .map((p) => p.replace(/<[^>]*>/g, "").trim())
          .filter((t) => t && !t.startsWith("Watched on"));
        const review = reviewParts.length > 0 ? reviewParts.join(" ") : null;

        const rating = parseFloat(fields.memberRating);

        return {
          filmTitle: fields.filmTitle ?? "",
          filmYear: fields.filmYear ?? "",
          link: item.link ?? "",
          memberRating: isNaN(rating) ? null : rating,
          posterUrl,
          review,
          watchedDate: fields.watchedDate ?? "",
        };
      })
      .filter((entry) => entry.filmTitle);
  } catch (error) {
    console.error("Failed to fetch Letterboxd RSS feed:", error);
    return [];
  }
}

export function mergeEntries(
  existing: WatchEntry[],
  incoming: WatchEntry[],
): WatchEntry[] {
  const key = (e: WatchEntry) => `${e.filmTitle}::${e.watchedDate}`;
  const map = new Map<string, WatchEntry>();
  for (const entry of existing) map.set(key(entry), entry);
  for (const entry of incoming) map.set(key(entry), entry);
  return Array.from(map.values()).sort((a, b) => {
    const ta = new Date(a.watchedDate).getTime() || 0;
    const tb = new Date(b.watchedDate).getTime() || 0;
    return tb - ta;
  });
}
