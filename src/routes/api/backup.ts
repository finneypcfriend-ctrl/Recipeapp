import { backupResponse } from "@/lib/backup-file";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/backup")({
  server: {
    handlers: {
      GET: async ({ request }) => backupResponse(new URL(request.url).searchParams.get("file")),
    },
  },
});
