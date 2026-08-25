const http = require("http");
const fs = require("fs");
const path = require("path");

const host = "127.0.0.1";
const port = Number(process.env.PORT) || 3000;
const rootDir = __dirname;

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp"
};

const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer-when-downgrade"
};

function sendText(request, response, statusCode, message, extraHeaders) {
  response.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8",
    ...securityHeaders,
    ...extraHeaders
  });
  response.end(request.method === "HEAD" ? undefined : message);
}

function sendFile(filePath, request, response) {
  fs.stat(filePath, (statError, stats) => {
    if (statError || !stats.isFile()) {
      const failed = statError && statError.code !== "ENOENT";
      sendText(request, response, failed ? 500 : 404, failed ? "Internal server error" : "Not found");
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": mimeTypes[extension] || "application/octet-stream",
      "Content-Length": stats.size,
      "Cache-Control": "no-cache",
      ...securityHeaders
    });

    if (request.method === "HEAD") {
      response.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    stream.on("error", () => response.destroy());
    stream.pipe(response);
  });
}

function resolveRequestPath(request) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, `http://${host}`).pathname);
  } catch {
    return { error: 400 };
  }

  const normalized = path.normalize(pathname);
  const filePath = path.join(rootDir, normalized);
  const relative = path.relative(rootDir, filePath);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return { error: 403 };
  }

  if (relative.split(path.sep).some((segment) => segment.startsWith("."))) {
    return { error: 403 };
  }

  return { filePath, isDirectoryRequest: normalized.endsWith(path.sep) || normalized === path.sep };
}

const server = http.createServer((request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    sendText(request, response, 405, "Method not allowed", { Allow: "GET, HEAD" });
    return;
  }

  const resolved = resolveRequestPath(request);

  if (resolved.error === 400) {
    sendText(request, response, 400, "Bad request");
    return;
  }

  if (resolved.error === 403) {
    sendText(request, response, 403, "Forbidden");
    return;
  }

  if (resolved.isDirectoryRequest) {
    sendFile(path.join(resolved.filePath, "index.html"), request, response);
    return;
  }

  fs.stat(resolved.filePath, (error, stats) => {
    if (!error && stats.isDirectory()) {
      const location = new URL(request.url, `http://${host}`);
      response.writeHead(301, {
        Location: `${location.pathname}/${location.search}`,
        ...securityHeaders
      });
      response.end();
      return;
    }

    sendFile(resolved.filePath, request, response);
  });
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${port} is already in use. Set PORT to use a different one.`);
    process.exit(1);
  }

  throw error;
});

server.listen(port, host, () => {
  console.log(`Portfolio server running at http://${host}:${port}`);
});
