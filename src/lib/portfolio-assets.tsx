import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import type { User } from "@supabase/supabase-js";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { getPortfolioAssetLinks } from "@/lib/portfolio-assets.functions";

const OWNER_EMAIL = "kavyabairathlavath@gmail.com";
const BUCKET = "portfolio-files";

export type PortfolioAsset = {
  key: string;
  url: string;
  fileName: string;
  mimeType: string;
};

type PortfolioAssetsContextValue = {
  assets: Record<string, PortfolioAsset>;
  user: User | null;
  isOwner: boolean;
  loading: boolean;
  assetErrors: Record<string, string>;
  uploadingKey: string | null;
  error: string;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  upload: (key: string, file: File) => Promise<boolean>;
};

const PortfolioAssetsContext = createContext<PortfolioAssetsContextValue | null>(null);

function extensionFor(file: File) {
  const fromName = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (fromName) return fromName;
  if (file.type === "application/pdf") return "pdf";
  if (file.type === "image/png") return "png";
  if (file.type === "image/webp") return "webp";
  return "jpg";
}

export function PortfolioAssetsProvider({ children }: { children: ReactNode }) {
  const [assets, setAssets] = useState<Record<string, PortfolioAsset>>({});
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [assetErrors, setAssetErrors] = useState<Record<string, string>>({});
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const uploadLock = useRef(false);
  const loadAssetLinks = useServerFn(getPortfolioAssetLinks);

  const loadAssets = useCallback(async () => {
    let response;
    try {
      response = await loadAssetLinks();
    } catch {
      setError("Portfolio files could not be loaded. Please refresh the page.");
      setAssetErrors({ all: "Files could not be loaded. Please refresh and try again." });
      return;
    }
    if (response.unavailable) {
      setError("Portfolio files could not be loaded. Please refresh the page.");
      setAssetErrors({ all: "Files could not be loaded. Please refresh and try again." });
      return;
    }
    const next: Record<string, PortfolioAsset> = {};
    const nextErrors: Record<string, string> = {};
    response.assets.forEach((asset) => {
      if (!asset.url) {
        nextErrors[asset.key] = "This file could not be opened. Please refresh and try again.";
        return;
      }
      next[asset.key] = {
        key: asset.key,
        url: asset.url,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
      };
    });
    setError("");
    setAssetErrors(nextErrors);
    setAssets(next);
  }, [loadAssetLinks]);

  useEffect(() => {
    let active = true;
    void Promise.all([supabase.auth.getSession(), loadAssets()]).then(([auth]) => {
      if (!active) return;
      setUser(auth.data.session?.user ?? null);
      setLoading(false);
    }).catch(() => {
      if (active) { setError("Portfolio files could not be loaded. Please refresh and try again."); setLoading(false); }
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setUser(session?.user ?? null);
      }
    });
    const renewal = window.setInterval(() => { void loadAssets().catch(() => setError("Portfolio files could not be refreshed.")); }, 30 * 60 * 1000);
    const refreshOnFocus = () => { void loadAssets().catch(() => setError("Portfolio files could not be refreshed.")); };
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      active = false;
      window.clearInterval(renewal);
      window.removeEventListener("focus", refreshOnFocus);
      data.subscription.unsubscribe();
    };
  }, [loadAssets]);

  const isOwner = user?.email?.toLowerCase() === OWNER_EMAIL;

  const signIn = useCallback(async () => {
    setError("");
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
      extraParams: { login_hint: OWNER_EMAIL, prompt: "select_account" },
    });
    if (result.error) setError("Owner sign-in could not be completed. Please try again.");
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const upload = useCallback(
    async (key: string, file: File) => {
      if (uploadLock.current) return false;
      if (!isOwner || !user) {
        setError("Sign in with the portfolio owner account to update files.");
        return false;
      }
      if (!file.size || file.size > 10 * 1024 * 1024) {
        setError("Please choose a file smaller than 10 MB.");
        return false;
      }
      const imageTypes = ["image/png", "image/jpeg", "image/webp"];
      const allowed = key === "resume" ? ["application/pdf"] : key === "profilePhoto" ? imageTypes : ["application/pdf", ...imageTypes];
      if (!allowed.includes(file.type)) {
        setError(key === "resume" ? "Please choose a PDF resume." : "Please choose a PDF, PNG, JPG or WebP file as appropriate.");
        return false;
      }
      if (file.type === "application/pdf") {
        const header = await file.slice(0, 5).text();
        if (header !== "%PDF-") { setError("This file is not a valid PDF. Please choose a valid PDF."); return false; }
      } else {
        try { const bitmap = await createImageBitmap(file); bitmap.close(); }
        catch { setError("This image could not be read. Please choose another photo."); return false; }
      }
      uploadLock.current = true;
      setUploadingKey(key);
      setError("");
      try {
      const path = `${key}/${crypto.randomUUID()}.${extensionFor(file)}`;
      const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, {
        upsert: false,
        contentType: file.type,
      });
      if (uploadError) {
        setError("The file could not be uploaded. Please try again.");
        setUploadingKey(null);
        return false;
      }
      const { error: saveError } = await supabase.from("portfolio_assets").upsert({
        asset_key: key,
        storage_path: path,
        public_url: "private",
        file_name: file.name,
        mime_type: file.type,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      });
      if (saveError) {
        await supabase.storage.from(BUCKET).remove([path]);
        setError("The uploaded file could not be activated. Please try again.");
        setUploadingKey(null);
        return false;
      }
      await loadAssets();
      setUploadingKey(null);
      return true;
      } catch {
        setError("The file could not be saved. Please check your connection and try again.");
        return false;
      } finally {
        uploadLock.current = false;
        setUploadingKey(null);
      }
    },
    [isOwner, loadAssets, user],
  );

  const value = useMemo(
    () => ({ assets, user, isOwner, loading, assetErrors, uploadingKey, error, signIn, signOut, upload }),
    [assets, user, isOwner, loading, assetErrors, uploadingKey, error, signIn, signOut, upload],
  );

  return <PortfolioAssetsContext.Provider value={value}>{children}</PortfolioAssetsContext.Provider>;
}

export function usePortfolioAssets() {
  const context = useContext(PortfolioAssetsContext);
  if (!context) throw new Error("usePortfolioAssets must be used inside PortfolioAssetsProvider");
  return context;
}