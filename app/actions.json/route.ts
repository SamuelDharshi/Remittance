// Maps site URLs to Action URLs (spec: "actions.json").
import { actionJson, preflight } from "@/lib/actions";

export const OPTIONS = preflight;
export const GET = () =>
  actionJson({
    rules: [
      { pathPattern: "/lock/*", apiPath: "/api/actions/lock/*" },
      { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
    ],
  });
