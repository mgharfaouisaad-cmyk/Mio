import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "jsr:@supabase/server@^1";

function respond(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export default {
  fetch: withSupabase({ auth: "secret" }, async (req, ctx) => {
    if (req.method === "GET") {
      return respond({ service: "EnterOS Orchestrator", status: "online", execution_mode: "MOCK_ONLY" });
    }
    if (req.method !== "POST") return respond({ success: false, error: "POST required" }, 405);

    try {
      let body: Record<string, unknown>;
      try { body = await req.json(); } catch { return respond({ success: false, error: "Invalid JSON" }, 400); }
      const missionId = typeof body.mission_id === "string" ? body.mission_id : "";
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (!uuid.test(missionId)) return respond({ success: false, error: "Valid mission_id required" }, 400);

      const { data, error } = await ctx.supabaseAdmin.rpc("enteros_prepare_mock_plan", {
        p_mission_id: missionId,
      });
      if (error) {
        console.error("Orchestration planning failed:", error.message);
        return respond({ success: false, error: "Mission could not be planned", details: error.message }, 409);
      }
      return respond(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("EnterOS Orchestrator error:", message);
      return respond({ success: false, error: "Internal orchestration error" }, 500);
    }
  }),
};
