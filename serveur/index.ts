import { createServer } from "node:http";
import { createHandler } from "./app";

const port = Number(process.env.PORT || 3000);
const publicUrl = (process.env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/$/, "");
const handle = createHandler(publicUrl);

createServer((req, res) => {
  void handle(req, res);
}).listen(port, () => {
  console.log(`Serveur montage pret sur ${publicUrl}`);
});
