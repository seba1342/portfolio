import assert from "node:assert/strict";
import { createServer } from "node:http";
import test, { after, before, beforeEach } from "node:test";
import { type WatchEntry, readBlob } from "./letterboxd";
import type { AddressInfo } from "node:net";

const entry: WatchEntry = {
  filmTitle: "Perfect Days",
  filmYear: "2023",
  link: "https://letterboxd.com/seba1342/film/perfect-days-2023/",
  memberRating: 5,
  posterUrl: null,
  review: null,
  watchedDate: "2024-05-01",
};

// Stands in for both the Vercel Blob API and the stored file.
let hasBlob = true;
let file = { body: "", status: 200 };
let origin = "";

const server = createServer((request, response) => {
  if (request.url === "/watches.json") {
    response.writeHead(file.status).end(file.body);
    return;
  }
  const blob = {
    pathname: "letterboxd/watches.json",
    size: 1,
    uploadedAt: "2026-01-01T00:00:00.000Z",
    url: `${origin}/watches.json`,
  };
  response
    .writeHead(200, { "content-type": "application/json" })
    .end(JSON.stringify({ blobs: hasBlob ? [blob] : [], hasMore: false }));
});

before(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.VERCEL_BLOB_API_URL = origin;
  process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test_token";
});

after(() => {
  server.close();
});

beforeEach(() => {
  hasBlob = true;
  file = { body: JSON.stringify([entry]), status: 200 };
});

test("reads the saved watch history", async () => {
  assert.deepEqual(await readBlob(), [entry]);
});

test("starts from an empty history when nothing has been saved", async () => {
  hasBlob = false;
  assert.deepEqual(await readBlob(), []);
});

test("throws instead of reporting an empty history when the read fails", async () => {
  file = { body: "[]", status: 500 };
  await assert.rejects(readBlob(), /500/);
});

test("throws when the saved history is corrupt", async () => {
  file = { body: '{"error":"unavailable"}', status: 200 };
  await assert.rejects(readBlob(), /not a list/);
});
