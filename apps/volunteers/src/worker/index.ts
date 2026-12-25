// The Worker's entry. Only the handler is exported here (the runtime refuses any other export
// from the main module); the logic is in app.ts, which the tests import.
import { handle, type Env } from "./app";
import { renamed } from "./session";

export default {
  fetch: async (req: Request, env: Env): Promise<Response> => renamed(req, await handle(req, env)),
};
