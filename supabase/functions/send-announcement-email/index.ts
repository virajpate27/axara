import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "npm:resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

// ---- developer-controlled settings + integration error log (service role, server side only) ----
async function loadSettings(keys: string[]): Promise<Record<string, any>> {
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data } = await admin.from("site_settings").select("key, value").in("key", keys);
    return Object.fromEntries((data ?? []).map((r: any) => [r.key, r.value]));
  } catch (e) { console.error("settings load failed", e); return {}; }
}
async function logEvent(source: string, message: string, level = "error") {
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    await admin.from("system_events").insert({ source, level, message: String(message).slice(0, 500) });
  } catch (_) { /* never let logging break the request */ }
}


const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAnon = Deno.env.get("SUPABASE_ANON_KEY")!;

    const userClient = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);
    const { data: roleData } = await adminClient
      .from("user_roles").select("role")
      .eq("user_id", user.id).eq("role", "admin").single();

    if (!roleData) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const { title, message } = await req.json();

    // Get all student emails
    const { data: profiles } = await adminClient.from("profiles").select("email, full_name");
    if (!profiles || profiles.length === 0) {
      return new Response(JSON.stringify({ success: true, message: "No students to notify" }), {
        status: 200, headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const cfg = await loadSettings(["email.enabled", "email.from_address"]);
    if (cfg["email.enabled"] === false) {
      return new Response(JSON.stringify({ success: true, emailError: "Email notifications are turned off in the Developer Panel" }), {
        status: 200, headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    const fromAddress = (typeof cfg["email.from_address"] === "string" && cfg["email.from_address"].trim()) || "Sangeet Academy <onboarding@resend.dev>";

    const emailHtml = `
      <!DOCTYPE html><html><head><meta charset="UTF-8">
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); color: #d4af37; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
        .message-box { background: white; padding: 20px; border-radius: 8px; margin: 15px 0; border-left: 4px solid #d4af37; }
        .footer { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; color: #666; font-size: 14px; }
      </style></head><body>
      <div class="container">
        <div class="header"><h1>🎵 Sangeet Academy</h1><p style="margin:10px 0 0 0;opacity:0.9;">New Announcement</p></div>
        <div class="content">
          <div class="message-box">
            <h2 style="margin:0 0 10px 0;">${title}</h2>
            <p style="margin:0;">${message}</p>
          </div>
          <div class="footer">
            <p><strong>Sangeet Academy - School of Indian Classical Music</strong></p>
            <p style="font-size:12px;color:#999;">© ${new Date().getFullYear()} Sangeet Academy. All rights reserved.</p>
          </div>
        </div>
      </div></body></html>`;

    // Send to all students (batch)
    const emails = profiles.map((p) => p.email);
    let emailError = null;
    try {
      await resend.emails.send({
        from: fromAddress,
        to: emails,
        subject: `📢 ${title} - Sangeet Academy`,
        html: emailHtml,
      });
    } catch (e: any) {
      emailError = e.message;
      console.error("Email error:", e);
      await logEvent("email:announcement", e.message ?? "send failed");
    }

    return new Response(
      JSON.stringify({ success: true, emailError }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (error: any) {
    console.error("Error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
};

serve(handler);
