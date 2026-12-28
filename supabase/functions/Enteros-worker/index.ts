import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "jsr:@supabase/server@^1";

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export default {
  fetch: withSupabase({ auth: "secret" }, async (req, ctx) => {
    if (req.method === "GET") return jsonResponse({ service: "EnterOS Worker", status: "online", mode: "MOCK_ONLY" });
    if (req.method !== "POST") return jsonResponse({ success: false, error: "POST required" }, 405);

    const db = ctx.supabaseAdmin;
    let taskId: string | null = null;
    let claimed = false;
    try {
      let body: Record<string, unknown>;
      try { body = await req.json(); } catch { return jsonResponse({ success: false, error: "Invalid JSON body" }, 400); }
      taskId = typeof body.task_id === "string" ? body.task_id : null;
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (!taskId || !uuid.test(taskId)) return jsonResponse({ success: false, error: "Valid task_id required" }, 400);

      const { data: controls, error: controlError } = await db.rpc("enteros_worker_runtime_controls");
      if (controlError) throw new Error("Runtime safety controls unavailable: " + controlError.message);
      const control = Array.isArray(controls) ? controls[0] : controls;
      if (!control || control.execution_mode !== "mock") return jsonResponse({ success: false, error: "Execution blocked by global safety gate", mode: control?.execution_mode ?? "unknown" }, 423);
      if (control.live_enabled !== false || Number(control.max_cost_per_task_usd) !== 0 ||
          Number(control.daily_budget_usd) !== 0 || Number(control.monthly_budget_usd) !== 0) {
        return jsonResponse({ success: false, error: "Unsafe runtime configuration; worker remains locked" }, 423);
      }

      const { data: task, error: taskError } = await db.from("enteros_task_queue").select("*").eq("id", taskId).maybeSingle();
      if (taskError) throw taskError;
      if (!task) return jsonResponse({ success: false, error: "Task not found" }, 404);
      if (task.status !== "queued") return jsonResponse({ success: false, error: "Only queued tasks may enter MOCK", current_status: task.status }, 409);
      if (task.payload?.runtime_mode !== "mock") return jsonResponse({ success: false, error: "Task is not explicitly tagged for MOCK execution" }, 423);
      if ((task.requires_approval === true && task.approval_status !== "approved") ||
          (task.requires_approval !== true && task.approval_status !== "not_required")) return jsonResponse({ success: false, error: "Task approval state does not permit execution" }, 403);
      const attempts = Number(task.attempts ?? 0);
      const maxAttempts = Number(task.max_attempts ?? 3);
      if (!Number.isInteger(attempts) || !Number.isInteger(maxAttempts) || attempts >= maxAttempts) return jsonResponse({ success: false, error: "Maximum attempts reached", attempts, max_attempts: maxAttempts }, 409);
      if (task.run_after && new Date(task.run_after).getTime() > Date.now()) return jsonResponse({ success: false, error: "Task scheduled for later", run_after: task.run_after }, 409);
      if (!task.mission_id) return jsonResponse({ success: false, error: "Task has no mission_id" }, 422);

      const now = new Date().toISOString();
      const { data: locked, error: lockError } = await db.from("enteros_task_queue")
        .update({ status: "running", attempts: attempts + 1, locked_at: now, started_at: now, updated_at: now, last_error: null })
        .eq("id", taskId).eq("owner_id", task.owner_id).eq("status", "queued")
        .eq("approval_status", task.approval_status).select("*").maybeSingle();
      if (lockError) throw lockError;
      if (!locked) return jsonResponse({ success: false, error: "Task already claimed or modified" }, 409);
      claimed = true;

      const { data: mission, error: missionError } = await db.from("enteros_missions")
        .select("id, owner_id, title, instructions, status, agent_id")
        .eq("id", locked.mission_id).eq("owner_id", locked.owner_id).maybeSingle();
      if (missionError) throw missionError;
      if (!mission) throw new Error("Mission not found for task owner");

      const step = {
        key: locked.payload?.orchestration_step_key ?? locked.orchestration_step_key ?? "unclassified",
        title: locked.payload?.step_title ?? locked.task_type,
        objective: locked.payload?.objective ?? locked.payload?.instructions ?? "No step objective supplied.",
        deliverable: locked.payload?.deliverable ?? "execution_record",
        evidence_policy: locked.payload?.evidence_policy ?? "No unsupported facts or measurements."
      };
      const mockResult = {
        success: true, execution_mode: "mock", simulated: true, result_kind: "workflow_simulation",
        summary: "Étape simulée et enregistrée. Cette sortie valide l'orchestration, pas une analyse IA des données métier.",
        mission: { id: mission.id, title: mission.title },
        task: { id: locked.id, type: locked.task_type, agent_id: locked.agent_id },
        orchestration: { plan_id: locked.orchestration_plan_id ?? null, step_key: step.key },
        step,
        output: {
          state: "simulated", objective_received: step.objective, deliverable_placeholder: step.deliverable,
          evidence_status: "not_collected_in_mock_mode", findings: [],
          limitations: ["Aucune source métier n'a été interrogée par cette simulation.", "Aucun chiffre ni fait métier n'est affirmé."]
        },
        checks: ["runtime_gate_passed", "task_claimed_once", "mission_owner_verified", "zero_external_ai_calls", "no_external_actions"],
        external_actions_performed: false, paid_api_calls: 0, requires_human_approval: false
      };
      const finishedAt = new Date().toISOString();
      const originalPayload = locked.payload && typeof locked.payload === "object" && !Array.isArray(locked.payload) ? locked.payload : {};
      const payload = { ...originalPayload, execution_result: mockResult };
      const { data: saved, error: saveError } = await db.from("enteros_task_queue")
        .update({ payload, result: mockResult, status: "completed", finished_at: finishedAt, locked_at: null, last_error: null, updated_at: finishedAt })
        .eq("id", taskId).eq("status", "running").select("id,status,mission_id,attempts").maybeSingle();
      if (saveError) throw saveError;
      if (!saved) throw new Error("Could not confirm MOCK result persistence");

      const { error: logError } = await db.from("enteros_activity_logs").insert({
        owner_id: locked.owner_id, mission_id: mission.id, agent_id: locked.agent_id,
        event_type: "mock_task_completed",
        details: { task_id: locked.id, plan_id: locked.orchestration_plan_id ?? null, step_key: step.key, paid_api_calls: 0, external_actions_performed: false }
      });
      if (logError) console.error("Activity log write failed:", logError.message);

      return jsonResponse({ success: true, worker: "EnterOS", status: "completed", execution_mode: "mock", simulated: true, task_id: saved.id, mission_id: mission.id, step_key: step.key, attempts: saved.attempts, paid_api_calls: 0, result: mockResult });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("EnterOS MOCK worker error:", message);
      if (claimed && taskId) {
        const { error: updateError } = await db.from("enteros_task_queue")
          .update({ status: "failed", finished_at: new Date().toISOString(), locked_at: null, last_error: message.slice(0, 2000), updated_at: new Date().toISOString() })
          .eq("id", taskId).eq("status", "running");
        if (updateError) console.error("Could not update failed task:", updateError);
      }
      return jsonResponse({ success: false, worker: "EnterOS", execution_mode: "mock", task_id: taskId, status: "failed", error: message }, 500);
    }
  }),
};
