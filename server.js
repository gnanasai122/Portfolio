const http = require("http");
const fs = require("fs");
const path = require("path");

const host = "127.0.0.1";
const port = Number(process.env.PORT) || 3000;
const rootDir = path.resolve(__dirname);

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
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'"
  ].join("; "),
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Opener-Policy": "same-origin"
};

function sendStatus(response, statusCode, message, includeBody) {
  response.writeHead(statusCode, {
    ...securityHeaders,
    "Content-Type": "text/plain; charset=utf-8"
  });
  response.end(includeBody ? message : undefined);
}

function sendFile(filePath, response, includeBody) {
  fs.readFile(filePath, (error, content) => {
    if (error) {
      const notFound = error.code === "ENOENT" || error.code === "EISDIR";
      sendStatus(
        response,
        notFound ? 404 : 500,
        notFound ? "Not found" : "Internal server error",
        includeBody
      );
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      ...securityHeaders,
      "Content-Type": mimeTypes[extension] || "application/octet-stream",
      "Content-Length": content.length,
      "Cache-Control": "no-cache"
    });
    response.end(includeBody ? content : undefined);
  });
}

const BAD_REQUEST = { status: 400, message: "Bad request" };
const NOT_FOUND = { status: 404, message: "Not found" };

function resolveRequestedPath(requestUrl) {
  const pathname = (requestUrl || "/").split(/[?#]/)[0];

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    return { error: BAD_REQUEST };
  }

  if (decodedPath.includes("\0") || !decodedPath.startsWith("/")) {
    return { error: BAD_REQUEST };
  }

  const normalizedPath = path.posix.normalize(decodedPath === "/" ? "/index.html" : decodedPath);
  const segments = normalizedPath.split("/").filter(Boolean);

  if (segments.some((segment) => segment === ".." || segment.startsWith("."))) {
    return { error: NOT_FOUND };
  }

  const filePath = path.resolve(rootDir, ...segments);

  if (filePath !== rootDir && !filePath.startsWith(rootDir + path.sep)) {
    return { error: NOT_FOUND };
  }

  return { filePath };
}

const server = http.createServer((request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, {
      ...securityHeaders,
      Allow: "GET, HEAD",
      "Content-Type": "text/plain; charset=utf-8"
    });
    response.end("Method not allowed");
    return;
  }

  const includeBody = request.method === "GET";
  const { filePath, error: pathError } = resolveRequestedPath(request.url);

  if (pathError) {
    sendStatus(response, pathError.status, pathError.message, includeBody);
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (error) {
      sendStatus(response, error.code === "ENOENT" ? 404 : 500, error.code === "ENOENT" ? "Not found" : "Internal server error", includeBody);
      return;
    }

    if (stats.isDirectory()) {
      sendFile(path.join(filePath, "index.html"), response, includeBody);
      return;
    }

    if (!stats.isFile()) {
      sendStatus(response, 404, "Not found", includeBody);
      return;
    }

    sendFile(filePath, response, includeBody);
  });
});

server.on("clientError", (error, socket) => {
  if (socket.writable) {
    socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
  }
});

server.listen(port, host, () => {
  console.log(`Portfolio server running at http://${host}:${port}`);
});
