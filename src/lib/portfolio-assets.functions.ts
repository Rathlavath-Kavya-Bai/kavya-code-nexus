import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { PUBLIC_PORTFOLIO_ASSET_KEYS } from "@/lib/portfolio-data";

const BUCKET = "portfolio-files";
const SIGNED_URL_SECONDS = 60 * 60;
export const getPortfolioAssetLinks = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "no-store");

  const supabaseUrl = process.env["SUPABASE_URL"];
  const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!supabaseUrl || !publishableKey) {
    return { assets: [], unavailable: true };
  }

  try {
    const publicClient = createClient<Database>(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: {
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (
            publishableKey.startsWith("sb_") &&
            headers.get("Authorization") === `Bearer ${publishableKey}`
          ) {
            headers.delete("Authorization");
          }
          headers.set("apikey", publishableKey);
          return fetch(input, { ...init, headers });
        },
      },
    });

    const { data: rows, error } = await publicClient
      .from("portfolio_assets")
      .select("asset_key, storage_path, file_name, mime_type")
      .in("asset_key", PUBLIC_PORTFOLIO_ASSET_KEYS);

    if (error || !rows) {
      console.error("Portfolio asset metadata could not be loaded.");
      return { assets: [], unavailable: true };
    }

    if (rows.length === 0) return { assets: [], unavailable: false };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const assets = await Promise.all(
      rows.map(async (row) => {
        try {
          const { data, error: signingError } = await supabaseAdmin.storage
            .from(BUCKET)
            .createSignedUrl(row.storage_path, SIGNED_URL_SECONDS);
          return {
            key: row.asset_key,
            url: signingError ? null : data?.signedUrl ?? null,
            fileName: row.file_name,
            mimeType: row.mime_type,
          };
        } catch {
          return { key: row.asset_key, url: null, fileName: row.file_name, mimeType: row.mime_type };
        }
      }),
    );

    return { assets, unavailable: false };
  } catch {
    console.error("Portfolio asset links could not be created.");
    return { assets: [], unavailable: true };
  }
});