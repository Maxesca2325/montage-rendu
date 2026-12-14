import type { IncomingMessage, ServerResponse } from "node:http";
import { createHandler } from "./app";

function publicUrlOf(req: IncomingMessage): string {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const host = req.headers["x-forwarded-host"] || req.headers.host || "montage-editeur.vercel.app";
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim();
  return `${proto}://${host}`;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const fn = createHandler(publicUrlOf(req));
  await fn(req, res);
}
