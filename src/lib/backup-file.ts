import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

const FILES: Record<string, { file: string; name: string; type: string }> = {
  "version-4": { file: "layng-version-4.zip", name: "layng-version-4.zip", type: "application/zip" },
  "version-3": { file: "layng-version-3.zip", name: "layng-version-3.zip", type: "application/zip" },
  "draft-1": { file: "all_recipes.json", name: "all_recipes.draft1.json", type: "application/json" },
};

export async function backupResponse(which: string | null): Promise<Response> {
  const picked = which ? FILES[which] : undefined;
  if (!picked) return new Response("Not found", { status: 404 });
  const full = path.join(process.cwd(), "public", picked.file);
  const info = await stat(full).catch(() => null);
  if (!info) return new Response("Not found", { status: 404 });
  const stream = Readable.toWeb(createReadStream(full)) as ReadableStream;
  return new Response(stream, {
    headers: {
      "content-type": picked.type,
      "content-length": String(info.size),
      "content-disposition": `attachment; filename="${picked.name}"`,
      "cache-control": "no-store",
    },
  });
}
