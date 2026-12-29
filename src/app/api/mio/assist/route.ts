import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type RequestBody = { message?: unknown; context?: unknown };

const SYSTEM_PROMPT = `Tu es Mio, compagnon de continuité de GENESIS CORE.
Travaille uniquement à partir du contexte fourni dans cette requête.
Ne prétends jamais accéder aux conversations ChatGPT, aux comptes, fichiers ou projets externes.
Sépare explicitement : faits confirmés, hypothèses, informations manquantes et prochaines actions.
Ne fabrique ni décision, ni source, ni résultat d'exécution.
Quand tu proposes une action, précise ce qui est réellement réalisable et ce qui exige une autorisation.
Réponds en français, clairement et avec une orientation vers l'avancement concret.`;

export async function POST(request: Request) {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Backend GENESIS CORE non configuré." }, { status: 503 });

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "Le fournisseur IA de Mio n'est pas encore configuré." }, { status: 503 });

  let body: RequestBody;
  try { body = await request.json() as RequestBody; }
  catch { return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 }); }

  if (typeof body.message !== "string" || !body.message.trim() || body.message.length > 12000) {
    return NextResponse.json({ error: "Le message doit contenir entre 1 et 12 000 caractères." }, { status: 400 });
  }
  const context = typeof body.context === "string" ? body.context.slice(0, 24000) : "";
  const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: process.env.MIO_MODEL || "gpt-4.1-mini",
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: context ? `CONTEXTE FOURNI :\n${context}\n\nDEMANDE :\n${body.message}` : body.message },
      ],
    }),
    cache: "no-store",
  });

  if (!upstream.ok) {
    const status = upstream.status === 429 ? 503 : 502;
    return NextResponse.json({ error: "Le service IA est momentanément indisponible." }, { status });
  }
  const result = await upstream.json() as { choices?: Array<{ message?: { content?: string } }> };
  const answer = result.choices?.[0]?.message?.content;
  if (!answer) return NextResponse.json({ error: "Réponse IA vide." }, { status: 502 });
  return NextResponse.json({ answer, model: process.env.MIO_MODEL || "gpt-4.1-mini" });
}
