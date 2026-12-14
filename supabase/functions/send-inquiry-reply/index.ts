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

interface InquiryReplyRequest {
  inquiryId: string;
  reply: string;
  status: string;
}

const handler = async (req: Request): Promise<Response> => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Verify authorization
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      console.error("No authorization header");
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Create Supabase client with service role for admin operations
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAnon = Deno.env.get("SUPABASE_ANON_KEY")!;
    
    // Verify the user is admin using their token
    const userClient = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: authHeader } }
    });
    
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      console.error("Auth error:", authError);
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Check if user is admin
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);
    const { data: roleData } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .single();

    if (!roleData) {
      console.error("User is not admin");
      return new Response(
        JSON.stringify({ error: "Forbidden - Admin access required" }),
        { status: 403, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const { inquiryId, reply, status }: InquiryReplyRequest = await req.json();
    console.log("Processing inquiry reply:", { inquiryId, status });

    if (!inquiryId || !reply) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Fetch the inquiry details
    const { data: inquiry, error: inquiryError } = await adminClient
      .from("inquiries")
      .select("*")
      .eq("id", inquiryId)
      .single();

    if (inquiryError || !inquiry) {
      console.error("Inquiry not found:", inquiryError);
      return new Response(
        JSON.stringify({ error: "Inquiry not found" }),
        { status: 404, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Update the inquiry with the reply
    const { error: updateError } = await adminClient
      .from("inquiries")
      .update({
        admin_reply: reply,
        status: status as "pending" | "replied" | "closed",
        replied_at: new Date().toISOString(),
        is_read: true,
      })
      .eq("id", inquiryId);

    if (updateError) {
      console.error("Failed to update inquiry:", updateError);
      return new Response(
        JSON.stringify({ error: "Failed to update inquiry" }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Send email to the user
    console.log("Sending email to:", inquiry.email);
    
    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); color: #d4af37; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .header h1 { margin: 0; font-size: 24px; }
          .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
          .message-box { background: white; padding: 20px; border-radius: 8px; margin: 15px 0; border-left: 4px solid #d4af37; }
          .label { font-weight: bold; color: #666; font-size: 12px; text-transform: uppercase; margin-bottom: 5px; }
          .footer { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; color: #666; font-size: 14px; }
          .reference { font-family: monospace; background: #eee; padding: 5px 10px; border-radius: 4px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🎵 Sangeet Academy</h1>
            <p style="margin: 10px 0 0 0; opacity: 0.9;">Response to Your Inquiry</p>
          </div>
          <div class="content">
            <p>Dear <strong>${inquiry.name}</strong>,</p>
            <p>Thank you for reaching out to us. We have reviewed your inquiry and here is our response:</p>
            
            ${inquiry.reference_number ? `<p>Reference Number: <span class="reference">${inquiry.reference_number}</span></p>` : ''}
            
            <div class="message-box">
              <div class="label">Your Original Message</div>
              <p style="margin: 0;">${inquiry.message}</p>
            </div>
            
            <div class="message-box" style="border-left-color: #28a745;">
              <div class="label">Our Response</div>
              <p style="margin: 0;">${reply}</p>
            </div>
            
            <p>If you have any further questions, please don't hesitate to contact us.</p>
            
            <div class="footer">
              <p><strong>Sangeet Academy - School of Indian Classical Music</strong></p>
              <p>📍 123 Music Lane, Cultural District, Mumbai, Maharashtra 400001</p>
              <p>📞 +91 98765 43210 | ✉️ info@sangeetacademy.com</p>
              <p style="font-size: 12px; color: #999;">© ${new Date().getFullYear()} Sangeet Academy. All rights reserved.</p>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

    const cfg = await loadSettings(["email.enabled", "email.from_address"]);
    if (cfg["email.enabled"] === false) {
      return new Response(
        JSON.stringify({ success: true, message: "Reply saved. Email notifications are turned off in the Developer Panel, so no email was sent." }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }
    const fromAddress = (typeof cfg["email.from_address"] === "string" && cfg["email.from_address"].trim()) || "Sangeet Academy <onboarding@resend.dev>";

    try {
      const emailResponse = await resend.emails.send({
        from: fromAddress,
        to: [inquiry.email],
        subject: `Re: Your Inquiry${inquiry.reference_number ? ` (${inquiry.reference_number})` : ''} - Sangeet Academy`,
        html: emailHtml,
      });

      console.log("Email sent successfully:", emailResponse);

      return new Response(
        JSON.stringify({ 
          success: true, 
          message: "Reply sent successfully",
          emailId: emailResponse.id 
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    } catch (emailError: any) {
      console.error("Email sending failed:", emailError);
      await logEvent("email:inquiry-reply", emailError?.message ?? "send failed");
      // Still return success for the update, but note the email failure
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: "Reply saved but email sending failed. Please check your Resend configuration.",
          emailError: emailError.message 
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }
  } catch (error: any) {
    console.error("Error in send-inquiry-reply function:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
};

serve(handler);
