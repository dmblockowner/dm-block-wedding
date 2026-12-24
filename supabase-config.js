/* =========================================================================
   THE ONLY FILE YOU NEED TO EDIT FOR KEYS AND BUSINESS DETAILS
   -------------------------------------------------------------------------
   Use only the Project URL and the PUBLISHABLE (anon) key.
   NEVER paste the secret key or service_role key here: everyone who opens
   your website can read this file.
   ========================================================================= */

const SUPABASE_URL = "https://uafdzbtaxqkujvwelkup.supabase.co";
const SUPABASE_KEY = "sb_publishable_BlGW4I7v8ej-1aPacsBwxw_W8P71RF0";

const STUDIO = {
  name: "[DM BLOCK]",
  tagline: "Your wedding, told in photographs you will want to hold on to",
  phone: "[91 8667033144]",           // example: +91 98765 43210
  email: "[dmblockowner@gmail.com]",                  // example: hello@yourstudio.com
  whatsapp: "[91 8667033144]",        // country code + number, digits only
  instagram: "[https://www.instagram.com/dmblockweddings?hvrq=bjJnYzM2N29nbXY2]"      // full link or just your @handle
};

/* ---------- Shared settings (no need to change) ---------- */

const BUCKET = "gallery";
const CATEGORIES = ["Wedding", "Engagement", "Pre-wedding", "Reception", "Birthday"];
const API_URL = SUPABASE_URL.trim().replace(/\/+$/, "");

/* Returns true if someone pasted a secret or service_role key by mistake. */
function keyLooksSecret(key) {
  if (key.startsWith("sb_secret_")) return true;
  try {
    const part = key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part)).role === "service_role";
  } catch (error) {
    return false; // not an old-style key, so nothing to decode
  }
}

/* Returns "" when everything is ready, or a sentence explaining what is wrong. */
function supabaseProblem() {
  if (API_URL.includes("YOUR-PROJECT") || SUPABASE_KEY.includes("YOUR-")) {
    return "Add your Project URL and publishable key in supabase-config.js.";
  }
  if (keyLooksSecret(SUPABASE_KEY)) {
    return "supabase-config.js contains a secret key. Remove it, revoke it in Supabase, and use the publishable key.";
  }
  if (!window.supabase) {
    return "The Supabase library did not load. Check your internet connection and refresh.";
  }
  return "";
}

function createSupabaseClient() {
  if (supabaseProblem()) return null;
  return window.supabase.createClient(API_URL, SUPABASE_KEY.trim());
}

/* Each upload also saves a small copy in "thumbs/" so the gallery loads fast. */
function thumbUrlFor(imageUrl) {
  return imageUrl.replace("/" + BUCKET + "/photos/", "/" + BUCKET + "/thumbs/");
}
