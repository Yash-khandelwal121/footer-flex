import { json } from "@remix-run/node";

export const loader = () =>
  json(
    {
      ok: true,
      service: "footer-flex",
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
