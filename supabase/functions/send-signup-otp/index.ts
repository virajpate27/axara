import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { Resend } from "npm:resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_REGEX = /^\d{6}$/;
const OTP_EXPIRY_MINUTES = 5;
const MAX_ATTEMPTS = 3;
const OTP_EMAIL_FROM = "Axara Music Academy <onboarding@resend.dev>";

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const normalizeEmail = (value: unknown) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const generateOtp = () => {
  const randomBytes = new Uint32Array(1);
  crypto.getRandomValues(randomBytes);
  return String((randomBytes[0] % 900000) + 100000);
};

const getResendClient = () => {
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  return resendApiKey ? new Resend(resendApiKey) : null;
};

const getAdminClient = () => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    return null;
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey);
};

const extractErrorMessage = (error: unknown) => {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === "object" && error !== null) {
    const errorWithMessage = error as {
      message?: unknown;
      error?: {
        message?: unknown;
      };
    };

    if (typeof errorWithMessage.message === "string" && errorWithMessage.message) {
      return errorWithMessage.message;
    }

    if (typeof errorWithMessage.error?.message === "string" && errorWithMessage.error.message) {
      return errorWithMessage.error.message;
    }
  }

  return "Unknown error";
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const resend = getResendClient();
  const adminClient = getAdminClient();

  if (!resend || !adminClient) {
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    console.error("OTP service configuration missing", {
      hasResend: Boolean(resendApiKey),
      hasSupabaseUrl: Boolean(supabaseUrl),
      hasServiceRole: Boolean(supabaseServiceRoleKey),
    });
    return jsonResponse({ error: "Email service not configured" }, 500);
  }

  try {
    const requestBody = await req.json();
    const action = typeof requestBody?.action === "string"
      ? requestBody.action.trim().toLowerCase()
      : "";
    const email = requestBody?.email;
    const otp = requestBody?.otp;
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
      return jsonResponse({ error: "Email is required" }, 400);
    }

    if (!EMAIL_REGEX.test(normalizedEmail) || normalizedEmail.length > 255) {
      return jsonResponse({ error: "Invalid email" }, 400);
    }

    if (action === "send") {
      const code = generateOtp();
      const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

      const { error: otpSaveError } = await adminClient
        .from("signup_otps")
        .upsert(
          {
            email: normalizedEmail,
            otp_code: code,
            expires_at: expiresAt,
            attempts: 0,
          },
          { onConflict: "email" },
        );

      if (otpSaveError) {
        console.error("Failed to store OTP", otpSaveError);
        return jsonResponse({ error: "Server error while preparing OTP" }, 500);
      }

      try {
        const emailResponse = await resend.emails.send({
          from: OTP_EMAIL_FROM,
          to: [normalizedEmail],
          subject: "Your Verification Code - Axara Music Academy",
          text: `Your verification code is ${code}. It expires in ${OTP_EXPIRY_MINUTES} minutes. If you didn't request this, please ignore this email.`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px;">
              <h2 style="color: #1a1a1a; text-align: center;">Email Verification</h2>
              <p style="color: #555; text-align: center;">Your verification code is:</p>
              <div style="background: #f5f5f5; border-radius: 8px; padding: 24px; text-align: center; margin: 24px 0;">
                <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1a1a1a;">${code}</span>
              </div>
              <p style="color: #888; text-align: center; font-size: 14px;">This code expires in ${OTP_EXPIRY_MINUTES} minutes.</p>
              <p style="color: #888; text-align: center; font-size: 12px;">If you didn't request this, please ignore this email.</p>
            </div>
          `,
        });

        console.log("Resend API response:", JSON.stringify(emailResponse));

        if (emailResponse?.error) {
          const errorMessage = extractErrorMessage(emailResponse.error);
          console.error("Resend API error:", JSON.stringify(emailResponse.error));
          await adminClient.from("signup_otps").delete().eq("email", normalizedEmail);
          return jsonResponse({ error: `Email service error: ${errorMessage}` }, errorMessage.toLowerCase().includes("api key") ? 500 : 502);
        }

        if (!emailResponse?.data?.id) {
          console.error("OTP email send returned no id", JSON.stringify(emailResponse));
          await adminClient.from("signup_otps").delete().eq("email", normalizedEmail);
          return jsonResponse({ error: "Failed to send OTP email - no confirmation from email service" }, 500);
        }

        return jsonResponse({ success: true, message: "OTP sent successfully" });
      } catch (sendError) {
        const errorMessage = extractErrorMessage(sendError);
        console.error("OTP email send failed", { email: normalizedEmail, error: sendError });
        await adminClient.from("signup_otps").delete().eq("email", normalizedEmail);
        return jsonResponse({ error: `Failed to send OTP email: ${errorMessage}` }, errorMessage.toLowerCase().includes("api key") ? 500 : 502);
      }
    }

    if (action === "verify") {
      const otpValue = typeof otp === "string" ? otp.trim() : "";

      if (!OTP_REGEX.test(otpValue)) {
        return jsonResponse({ verified: false, error: "Please enter a valid 6-digit OTP" }, 400);
      }

      const { data: storedOtp, error: fetchError } = await adminClient
        .from("signup_otps")
        .select("id, otp_code, expires_at, attempts")
        .eq("email", normalizedEmail)
        .maybeSingle();

      if (fetchError) {
        console.error("Failed to fetch OTP", fetchError);
        return jsonResponse({ verified: false, error: "Server error while verifying OTP" }, 500);
      }

      if (!storedOtp) {
        return jsonResponse({ verified: false, error: "No OTP found. Please request a new one." }, 400);
      }

      if (new Date(storedOtp.expires_at).getTime() <= Date.now()) {
        await adminClient.from("signup_otps").delete().eq("id", storedOtp.id);
        return jsonResponse({ verified: false, error: "OTP has expired. Please request a new one." }, 400);
      }

      if (storedOtp.attempts >= MAX_ATTEMPTS) {
        await adminClient.from("signup_otps").delete().eq("id", storedOtp.id);
        return jsonResponse({ verified: false, error: "Too many attempts. Please request a new OTP." }, 400);
      }

      if (storedOtp.otp_code !== otpValue) {
        const nextAttempts = storedOtp.attempts + 1;

        if (nextAttempts >= MAX_ATTEMPTS) {
          await adminClient.from("signup_otps").delete().eq("id", storedOtp.id);
          return jsonResponse({ verified: false, error: "Too many attempts. Please request a new OTP." }, 400);
        }

        await adminClient
          .from("signup_otps")
          .update({ attempts: nextAttempts })
          .eq("id", storedOtp.id);

        return jsonResponse({ verified: false, error: "Invalid OTP. Please try again." }, 400);
      }

      const { error: deleteError } = await adminClient
        .from("signup_otps")
        .delete()
        .eq("id", storedOtp.id);

      if (deleteError) {
        console.error("Failed to clear verified OTP", deleteError);
      }

      return jsonResponse({ verified: true, message: "Email verified successfully" });
    }

    return jsonResponse({ error: "Invalid action. Use send or verify." }, 400);
  } catch (error) {
    console.error("OTP error:", error);
    return jsonResponse({ error: `Server error: ${extractErrorMessage(error)}` }, 500);
  }
});
