import type { Instrumentation } from "next";
import { reportServerError } from "@/lib/server-error";

// Next calls this for every error a page or an API route throws on the server (lib/server-error.ts). The proxy's own never
// come here: src/proxy.ts reports them itself.
export const onRequestError: Instrumentation.onRequestError = (err, request, context) => reportServerError(err, request.method, context);
