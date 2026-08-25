const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");

const { server, mimeTypes } = require("../server.js");

let baseUrl;

test.before(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

function request(pathname) {
  return new Promise((resolve, reject) => {
    http.get(`${baseUrl}${pathname}`, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        resolve({
          statusCode: response.statusCode,
          headers: response.headers,
          body: Buffer.concat(chunks).toString("utf-8")
        });
      });
    }).on("error", reject);
  });
}

test("serves index.html at the root path", async () => {
  const response = await request("/");
  assert.strictEqual(response.statusCode, 200);
  assert.strictEqual(response.headers["content-type"], "text/html; charset=utf-8");
  assert.match(response.body, /<!DOCTYPE html>/i);
});

test("returns 404 for directories without an index.html", async () => {
  const response = await request("/assets");
  assert.strictEqual(response.statusCode, 404);
});

test("serves CSS with the correct content type", async () => {
  const response = await request("/styles.css");
  assert.strictEqual(response.statusCode, 200);
  assert.strictEqual(response.headers["content-type"], "text/css; charset=utf-8");
});

test("serves JavaScript with the correct content type", async () => {
  const response = await request("/script.js");
  assert.strictEqual(response.statusCode, 200);
  assert.strictEqual(response.headers["content-type"], "text/javascript; charset=utf-8");
});

test("sets Cache-Control: no-cache on successful responses", async () => {
  const response = await request("/index.html");
  assert.strictEqual(response.headers["cache-control"], "no-cache");
});

test("returns 404 for missing files", async () => {
  const response = await request("/does-not-exist.html");
  assert.strictEqual(response.statusCode, 404);
  assert.strictEqual(response.body, "Not found");
  assert.strictEqual(response.headers["content-type"], "text/plain; charset=utf-8");
});

test("blocks path traversal attempts", async () => {
  const response = await request("/..%2f..%2f..%2fetc%2fpasswd");
  assert.notStrictEqual(response.statusCode, 200);
  assert.doesNotMatch(response.body, /root:/);
});

test("serves unknown extensions as application/octet-stream", async () => {
  const response = await request("/README.md");
  assert.strictEqual(response.statusCode, 200);
  assert.strictEqual(response.headers["content-type"], "application/octet-stream");
});

test("mimeTypes covers common web asset extensions", () => {
  for (const extension of [".html", ".css", ".js", ".json", ".png", ".jpg", ".svg", ".pdf"]) {
    assert.ok(mimeTypes[extension], `missing MIME type for ${extension}`);
  }
});
