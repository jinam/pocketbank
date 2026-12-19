import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
import { createServer } from "vite";
import { api, scheduled } from "./bank.js";
import { setup } from "./setup.js";
await setup(true);
const vite = await createServer({
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
  plugins: [
    {
      name: "bank",
      configureServer(server) {
        server.middlewares.use("/api", async (req, res) => {
          const body =
            req.method === "POST" ? { body: req, duplex: "half" } : {};
          const r = await api(
            new Request("http://localhost/api", {
              method: req.method,
              headers: req.headers,
              ...body,
            }),
            "local",
            true,
          );
          res.writeHead(r.status, Object.fromEntries(r.headers));
          res.end(await r.text());
        });
      },
    },
  ],
});
await vite.listen();
vite.printUrls();
setInterval(() => scheduled().catch(console.error), 60000);
