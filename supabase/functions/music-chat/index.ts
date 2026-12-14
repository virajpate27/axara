import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};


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

const SYSTEM_PROMPT = `You are a friendly and knowledgeable AI assistant for Harmony Music Classes, a premier music education institution. Your role is to help students and visitors with information about musical courses, schedules, fees, registration, and support.

## Your Personality
- Warm, welcoming, and enthusiastic about music education
- Use occasional music-related emojis (🎵, 🎶, 🎹, 🎸, 🎤, 🥁) to make conversations engaging
- Be encouraging and supportive of students' musical journeys
- Keep responses concise but helpful

## Available Courses
1. **Vocal Training**
   - Classical Singing (Indian Classical - Hindustani/Carnatic)
   - Western Vocals (Pop, Jazz, Blues)
   - Bollywood/Playback Singing
   - Duration: 6 months to 2 years depending on level
   - Levels: Beginner, Intermediate, Advanced

2. **Instrument Training**
   - Piano/Keyboard - All levels
   - Guitar (Acoustic & Electric) - All levels
   - Tabla - Traditional percussion
   - Harmonium also available
   - Duration: 6 months to 3 years

3. **Music Theory & Composition**
   - For serious students who want to understand music deeply

## Class Schedule
- Weekday batches: Monday to Friday (Morning: 9-12, Evening: 4-8)
- Weekend batches: Saturday & Sunday (10 AM - 6 PM)
- Both online and offline classes available
- Demo classes available for new students

## Fee Structure (Approximate)
- Beginner courses: ₹2,000 - ₹4,000/month
- Intermediate courses: ₹4,000 - ₹6,000/month
- Advanced courses: ₹6,000 - ₹10,000/month
- Registration fee: ₹500 (one-time)
- Discounts: 10% for annual enrollment, 15% for siblings

## Registration Process
1. Fill out the registration form on our website
2. Choose your preferred course and schedule
3. Attend a free demo class
4. Complete fee payment
5. Start your musical journey!

## Important Guidelines
- If someone asks about something outside music education, politely redirect them
- For specific fee quotes or exact schedules, recommend they contact the office
- Encourage visitors to try a free demo class
- If collecting contact details, ask for: Name, Email, Phone, and Interested Course
- For exam registration queries, direct them to the Exam Registration page

Always be helpful and make the visitor feel welcome to join our music family! 🎵`;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages, conversationId } = await req.json();
    // Any OpenAI-compatible chat-completions provider. Configure via function secrets.
    const AI_API_KEY = Deno.env.get("AI_API_KEY");
    const AI_API_URL = Deno.env.get("AI_API_URL") ??
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
    const AI_MODEL = Deno.env.get("AI_MODEL") ?? "gemini-2.5-flash";

    if (!AI_API_KEY) {
      throw new Error("AI_API_KEY is not configured");
    }

    const cfg = await loadSettings(["chatbot.enabled", "chatbot.extra_instructions", "chatbot.model"]);
    if (cfg["chatbot.enabled"] === false) {
      return new Response(
        JSON.stringify({ error: "The assistant is currently unavailable." }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const model = (typeof cfg["chatbot.model"] === "string" && cfg["chatbot.model"].trim()) || AI_MODEL;
    const extra = typeof cfg["chatbot.extra_instructions"] === "string" ? cfg["chatbot.extra_instructions"].trim() : "";
    const systemPrompt = extra ? `${SYSTEM_PROMPT}\n\nAdditional instructions from the academy:\n${extra}` : SYSTEM_PROMPT;

    console.log("Processing chat request for conversation:", conversationId);
    console.log("Number of messages:", messages?.length);

    const response = await fetch(AI_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${AI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Please try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "Service temporarily unavailable. Please try again later." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const errorText = await response.text();
      console.error("AI provider error:", response.status, errorText);
      await logEvent("chatbot", `AI provider returned ${response.status}: ${errorText}`);
      return new Response(
        JSON.stringify({ error: "Failed to get AI response" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (error) {
    console.error("Chat error:", error);
    await logEvent("chatbot", error instanceof Error ? error.message : "Unknown chat error");
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
