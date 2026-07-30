import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";

const VISITOR_ID_KEY = "artyssn_visitor_id";

const getVisitorId = () => {
  let id = sessionStorage.getItem(VISITOR_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(VISITOR_ID_KEY, id);
  }
  return id;
};

// Logs one row per route change to `page_views` for the admin Traffic tab.
// Skipped in local dev so `npm run dev` sessions don't pollute real traffic data.
const PageviewTracker = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    if (import.meta.env.DEV) return;
    supabase.from("page_views").insert({
      path: pathname,
      referrer: document.referrer || null,
      visitor_id: getVisitorId(),
    }).then(() => {});
  }, [pathname]);

  return null;
};

export default PageviewTracker;
