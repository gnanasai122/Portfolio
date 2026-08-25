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

const clientErrorCodes = new Set(["ENOENT", "ENOTDIR", "EISDIR", "ENAMETOOLONG"]);

// Files that live in the repo root but are not part of the published site.
const privateFiles = new Set(["readme.md", "package.json", "package-lock.json", "server.js"]);

function isPrivatePath(pathname) {
  return pathname
    .split(path.sep)
    .filter(Boolean)
    .some((segment) => segment.startsWith(".") || privateFiles.has(segment.toLowerCase()));
}

function sendStatus(response, statusCode, body) {
  if (response.writableEnded) {
    return;
  }

  response.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" });
  response.end(body);
}

function sendError(request, response, statusCode, error) {
  if (statusCode >= 500) {
    console.error(`500 ${request.method} ${request.url}`, error);
  }

  sendStatus(response, statusCode, statusCode === 404 ? "Not found" : "Internal server error");
}

function sendFile(filePath, request, response) {
  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendError(request, response, clientErrorCodes.has(error.code) ? 404 : 500, error);
      return;
    }

    if (response.writableEnded) {
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": mimeTypes[extension] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    response.end(content);
  });
}

function resolveRequestPath(requestUrl) {
  const url = new URL(requestUrl || "/", `http://${host}:${port}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname.includes("\0")) {
    throw new Error(`Path contains a null byte: ${JSON.stringify(pathname)}`);
  }

  const normalized = path.normalize(pathname);
  const filePath = path.join(rootDir, normalized);

  if (filePath !== rootDir && !filePath.startsWith(rootDir + path.sep)) {
    return null;
  }

  if (isPrivatePath(normalized)) {
    return null;
  }

  return filePath;
}

const server = http.createServer((request, response) => {
  response.on("error", (error) => {
    console.error(`Response stream error for ${request.method} ${request.url}`, error);
  });

  let filePath;
  try {
    filePath = resolveRequestPath(request.url);
  } catch (error) {
    // Malformed URL or percent-encoding: reject instead of crashing the process.
    console.warn(`400 ${request.method} ${request.url}`, error);
    sendStatus(response, 400, "Bad request");
    return;
  }

  if (filePath === null) {
    // Traversal attempts and non-public files are indistinguishable from missing ones.
    sendStatus(response, 404, "Not found");
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (error) {
      sendError(request, response, clientErrorCodes.has(error.code) ? 404 : 500, error);
      return;
    }

    if (stats.isDirectory()) {
      sendFile(path.join(filePath, "index.html"), request, response);
      return;
    }

    if (!stats.isFile()) {
      sendError(request, response, 404, new Error(`Not a regular file: ${filePath}`));
      return;
    }

    sendFile(filePath, request, response);
  });
});

server.on("clientError", (error, socket) => {
  console.error("Client connection error", error);

  if (socket.writable && !socket.destroyed) {
    socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
    return;
  }

  socket.destroy();
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${port} is already in use. Set PORT to a free port and retry.`);
  } else if (error.code === "EACCES") {
    console.error(`Not allowed to bind to ${host}:${port}.`);
  } else {
    console.error("Server error", error);
  }

  process.exitCode = 1;
  server.close();
});

server.listen(port, host, () => {
  console.log(`Portfolio server running at http://${host}:${port}`);
});
