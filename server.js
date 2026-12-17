#!/usr/bin/env node
const http = require("http");
const fs = require("fs");
const path = require("path");
const { exec } = require("child_process");

function getPortArg() {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if ((args[i] === "--port" || args[i] === "-p") && args[i + 1]) {
      return Number(args[i + 1]);
    }
    if (args[i].startsWith("--port=")) {
      return Number(args[i].slice(7));
    }
  }
  return NaN;
}

const PORT = getPortArg() || Number(process.env.PORT) || 3456;
const OLLAMA_HOST = process.env.OLLAMA_HOST || "http://127.0.0.1:11434";
const ollamaUrl = new URL(OLLAMA_HOST);
const PUBLIC_DIR = path.join(__dirname, "public");

const STATIC_FILES = {
  "/": { file: "index.html", type: "text/html; charset=utf-8" },
  "/styles.css": { file: "styles.css", type: "text/css; charset=utf-8" },
  "/app.js": { file: "app.js", type: "application/javascript; charset=utf-8" },
};

function timestamp() {
  return new Date().toTimeString().slice(0, 8);
}

function log(msg) {
  console.log(`[${timestamp()}] ${msg}`);
}

function logErr(msg) {
  console.error(`[${timestamp()}] ERROR: ${msg}`);
}

function serveStatic(res, entry) {
  const filePath = path.join(PUBLIC_DIR, entry.file);
  fs.readFile(filePath, (err, data) => {
    if (err) {
      logErr(`Failed to read ${entry.file}: ${err.message}`);
      res.writeHead(500);
      return res.end("Failed to load asset");
    }
    res.writeHead(200, { "Content-Type": entry.type });
    res.end(data);
  });
}

function proxyRequest(req, res, targetPath) {
  const start = Date.now();
  const upstream = http.request(
    {
      hostname: ollamaUrl.hostname,
      port: ollamaUrl.port || 11434,
      path: targetPath,
      method: req.method,
      headers: { "Content-Type": "application/json" },
    },
    (upRes) => {
      const status = upRes.statusCode || 502;
      res.writeHead(status, {
        "Content-Type": upRes.headers["content-type"] || "application/json",
      });
      upRes.pipe(res);
      upRes.on("end", () => {
        log(`${req.method} ${targetPath} -> ${status} (${Date.now() - start}ms)`);
      });
    }
  );
  upstream.on("error", (err) => {
    logErr(`${req.method} ${targetPath} -> ${err.code || err.message} (is Ollama running?)`);
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err.message }));
    }
  });
  req.pipe(upstream);
}

const server = http.createServer((req, res) => {
  if (req.method === "GET" && STATIC_FILES[req.url]) {
    return serveStatic(res, STATIC_FILES[req.url]);
  }
  if (req.method === "GET" && req.url === "/api/tags") {
    return proxyRequest(req, res, "/api/tags");
  }
  if (req.method === "POST" && req.url === "/api/chat") {
    return proxyRequest(req, res, "/api/chat");
  }
  log(`404 ${req.method} ${req.url}`);
  res.writeHead(404);
  res.end("Not found");
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    logErr(`Port ${PORT} is already in use. Try: llamaview -p ${PORT + 1}`);
  } else {
    logErr(`Server error: ${err.message}`);
  }
  process.exit(1);
});

server.listen(PORT, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${PORT}`;
  log(`llamaview running on ${url}`);
  log(`Proxying to ${OLLAMA_HOST}`);
  if (process.argv.includes("--open")) {
    const cmd =
      process.platform === "win32"
        ? `start "" "${url}"`
        : process.platform === "darwin"
          ? `open "${url}"`
          : `xdg-open "${url}"`;
    exec(cmd, (err) => {
      if (err) logErr(`Failed to open browser: ${err.message}`);
    });
  }
});
