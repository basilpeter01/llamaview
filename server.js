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

function serveStatic(res, entry) {
  const filePath = path.join(PUBLIC_DIR, entry.file);
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(500);
      return res.end("Failed to load asset");
    }
    res.writeHead(200, { "Content-Type": entry.type });
    res.end(data);
  });
}

function proxyRequest(req, res, targetPath) {
  const upstream = http.request(
    {
      hostname: ollamaUrl.hostname,
      port: ollamaUrl.port || 11434,
      path: targetPath,
      method: req.method,
      headers: { "Content-Type": "application/json" },
    },
    (upRes) => {
      res.writeHead(upRes.statusCode || 502, {
        "Content-Type": upRes.headers["content-type"] || "application/json",
      });
      upRes.pipe(res);
    }
  );
  upstream.on("error", (err) => {
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: err.message }));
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
  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${PORT}`;
  console.log(`llamaview running at ${url}`);
  console.log(`Proxying to ${OLLAMA_HOST}`);
  if (process.argv.includes("--open")) {
    const cmd =
      process.platform === "win32"
        ? `start "" "${url}"`
        : process.platform === "darwin"
        ? `open "${url}"`
        : `xdg-open "${url}"`;
    exec(cmd);
  }
});
