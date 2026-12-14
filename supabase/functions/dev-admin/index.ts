// Developer-only: reports which server secrets are configured WITHOUT ever returning their values.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Unauthorized" }, 401);

    // Act as the caller, so the database itself decides whether they are a developer.
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: u, error: uErr } = await userClient.auth.getUser();
    if (uErr || !u.user) return json({ error: "Unauthorized" }, 401);
    const { data: isDev } = await userClient.rpc("is_developer");
    if (isDev !== true) return json({ error: "Developer access required" }, 403);

    const { action } = await req.json().catch(() => ({ action: "" }));
    if (action === "integration_status") {
      return json({
        email_key: !!Deno.env.get("RESEND_API_KEY"),
        ai_key: !!Deno.env.get("AI_API_KEY"),
        service_role: !!Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
        ai_url: Deno.env.get("AI_API_URL") ?? "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions (default)",
        ai_model: Deno.env.get("AI_MODEL") ?? "gemini-2.5-flash (default)",
      });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Server error" }, 500);
  }
});
