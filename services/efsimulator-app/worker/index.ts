import handler from "vinext/server/fetch-handler";
import { legacyPageRedirect } from "./legacy-domain.mjs";

export default {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    return legacyPageRedirect(request) ?? handler.fetch(request, env, ctx);
  },
};
