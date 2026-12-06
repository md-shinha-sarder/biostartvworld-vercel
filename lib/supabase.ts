import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://bnvhnfruimmlbsxptmes.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_17rHB9deyEG-cbXkhf1-Bw_vHQ6-pS4";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
