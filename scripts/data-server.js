const http = require("http");
const fs = require("fs/promises");
const path = require("path");

const HOST = process.env.DATA_SERVER_HOST || "127.0.0.1";
const PORT = Number(process.env.DATA_SERVER_PORT || 3001);
const DATA_DIR = path.join(__dirname, "..", "src", "data");
const FILES = {
  points: "points.json",
  virtual_walls: "virtual_walls.json",
  settings: "settings.json",
};
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const sendJson = (response, status, value) => {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(value));
};

const readBody = (request) => new Promise((resolve, reject) => {
  let body = "";
  request.on("data", (chunk) => {
    body += chunk;
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
      reject(new Error("Request body is too large"));
      request.destroy();
    }
  });
  request.on("end", () => {
    try {
      resolve(JSON.parse(body || "{}"));
    } catch {
      reject(new Error("Request body must be valid JSON"));
    }
  });
  request.on("error", reject);
});

const server = http.createServer(async (request, response) => {
  const origin = request.headers.origin;
  if (origin) {
    try {
      const originHost = new URL(origin).hostname;
      const requestHost = new URL(`http://${request.headers.host}`).hostname;
      if (originHost !== requestHost) {
        sendJson(response, 403, { error: "Cross-origin request rejected" });
        return;
      }
      response.setHeader("Access-Control-Allow-Origin", origin);
      response.setHeader("Vary", "Origin");
      response.setHeader("Access-Control-Allow-Methods", "GET, PUT, OPTIONS");
      response.setHeader("Access-Control-Allow-Headers", "Content-Type");
    } catch {
      sendJson(response, 400, { error: "Invalid origin" });
      return;
    }
  }

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  const match = request.url.match(/^\/api\/data\/([a-z_]+)$/);
  const resource = match?.[1];
  if (!resource || !FILES[resource]) {
    sendJson(response, 404, { error: "Unknown data resource" });
    return;
  }

  const filePath = path.join(DATA_DIR, FILES[resource]);
  if (request.method === "GET") {
    try {
      const contents = await fs.readFile(filePath, "utf8");
      sendJson(response, 200, JSON.parse(contents));
    } catch (error) {
      if (error.code === "ENOENT") {
        sendJson(response, 200, { initialized: false });
      } else {
        console.error(`Could not read ${filePath}:`, error);
        sendJson(response, 500, { error: "Could not read saved data" });
      }
    }
    return;
  }

  if (request.method !== "PUT") {
    sendJson(response, 405, { error: "Method not allowed" });
    return;
  }

  try {
    const data = await readBody(request);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      sendJson(response, 400, { error: "Data must be a JSON object" });
      return;
    }
    await fs.mkdir(DATA_DIR, { recursive: true });
    const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
    await fs.writeFile(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
    await fs.rename(temporaryPath, filePath);
    sendJson(response, 200, { saved: true, file: `src/data/${FILES[resource]}` });
  } catch (error) {
    console.error(`Could not save ${resource}:`, error);
    sendJson(response, error.message.includes("JSON") ? 400 : 500, { error: error.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`FunViz JSON data API listening on http://${HOST}:${PORT}`);
  console.log(`JSON files: ${DATA_DIR}`);
});

const shutdown = () => server.close(() => process.exit(0));
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
