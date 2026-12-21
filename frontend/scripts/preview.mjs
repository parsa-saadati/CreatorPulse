import { createServer } from "node:http";
import { readdirSync, readFileSync, statSync, createReadStream } from "node:fs";
import { join, extname } from "node:path";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "/CreatorPulse";
const types = {
  ".html": "text/html; charset=utf-8",
  ".mp4": "video/mp4",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json",
  ".vtt": "text/vtt",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".js": "text/javascript",
  ".css": "text/css",
  ".ico": "image/x-icon",
};
const server = createServer((req, res) => {
  let path;
  try {
    path = decodeURI(req.url.split("?")[0]);
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }
  if (path === base && base) {
    res.writeHead(308, { Location: base + "/" });
    res.end();
    return;
  }
  if (path.endsWith("/")) path += "index.html";
  const file = files.get(path);
  if (!file) {
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
    res.end(readFileSync("out/404.html"));
    return;
  }
  const size = statSync(file).size,
    r = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  const start = r ? Number(r[1]) : 0,
    end = r && r[2] ? Math.min(Number(r[2]), size - 1) : size - 1;
  if (start > end) {
    res.writeHead(416);
    res.end();
    return;
  }
  res.setHeader("Content-Type", types[extname(file)]);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Content-Length", end - start + 1);
  if (r)
    res.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + size);
  res.writeHead(r ? 206 : 200);
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  const body = createReadStream(file, { start, end });
  res.on("close", () => body.destroy());
  body.pipe(res);
});
const files = new Map();
for (const name of readdirSync("out", { recursive: true })) {
  if (types[extname(name)])
    files.set(base + "/" + name.replaceAll("\\", "/"), join("out", name));
}
const port = Number(process.env.PREVIEW_PORT || 33627);
server.listen(port, "127.0.0.1", () =>
  console.log("http://127.0.0.1:" + port + base + "/"),
);
