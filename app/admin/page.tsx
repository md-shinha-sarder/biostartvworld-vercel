"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Tv,
  ListPlus,
  Trash2,
  Edit3,
  RefreshCw,
  Search,
  Globe,
  Settings,
  ShieldCheck,
  CheckCircle2,
  Play,
  Save,
  Plus,
  ArrowLeft,
  Database,
  Lock,
  Mail,
  Eye,
  EyeOff,
  LogOut,
  ShieldAlert,
  UserCheck
} from "lucide-react";
import { supabase } from "@/lib/supabase";

interface PlaylistsData {
  biostartvworld: string[];
  toffee: string[];
  akashgo: string[];
  aynaott: string[];
  iptv: string[];
  [key: string]: string[];
}

interface SeoSettings {
  meta_title?: string;
  meta_description?: string;
  meta_keywords?: string;
  og_image?: string;
}

interface SiteSettings {
  site_name?: string;
  logo_url?: string;
  watermark_url?: string;
  telegram_url?: string;
  notice_title?: string;
  notice_text?: string;
  notice_enabled?: boolean;
  seo?: SeoSettings;
  playlists?: PlaylistsData;
}

interface ChannelItem {
  id: string;
  name: string;
  logo: string;
  stream?: string;
  stream_url?: string;
  category?: string;
  cat?: string;
  tracks?: string[];
}

const DEFAULT_PLAYLIST_GROUPS = [
  { key: "biostartvworld", label: "Biostar TV World (Main All)", color: "#00d2ff" },
  { key: "toffee", label: "Toffee Live TV", color: "#ff007f" },
  { key: "akashgo", label: "Akash Go", color: "#ffaa00" },
  { key: "aynaott", label: "Ayna OTT", color: "#9d4edd" },
  { key: "iptv", label: "BDIX IPTV", color: "#10b981" },
];

export default function AdminPage() {
  // Supabase Auth State
  const [session, setSession] = useState<any>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(false);
  const [authEmail, setAuthEmail] = useState<string>("shinhasarder2343@gmail.com");
  const [authPassword, setAuthPassword] = useState<string>("");
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [showPassword, setShowPassword] = useState<boolean>(false);

  // Admin Dashboard State
  const [activeTab, setActiveTab] = useState<"playlists" | "channels" | "seo">("playlists");
  const [selectedGroup, setSelectedGroup] = useState<string>("all");
  const [settings, setSettings] = useState<SiteSettings>({});
  const [playlists, setPlaylists] = useState<PlaylistsData>({
    biostartvworld: [],
    toffee: [],
    akashgo: [],
    aynaott: [],
    iptv: []
  });
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [filteredChannels, setFilteredChannels] = useState<ChannelItem[]>([]);
  const [channelSearch, setChannelSearch] = useState("");
  const [selectedChannel, setSelectedChannel] = useState<ChannelItem | null>(null);
  const [channelPortalType, setChannelPortalType] = useState<string>("biostartvworld");

  // Form states
  const [newUrl, setNewUrl] = useState("");
  const [newUrlGroup, setNewUrlGroup] = useState("biostartvworld");
  const [editingUrl, setEditingUrl] = useState<{ group: string; url: string; index: number } | null>(null);
  const [editUrlVal, setEditUrlVal] = useState("");

  // Edit Channel Form state
  const [editChName, setEditChName] = useState("");
  const [editChLogo, setEditChLogo] = useState("");
  const [editChCategory, setEditChCategory] = useState("");
  const [editChStream, setEditChStream] = useState("");

  // SEO Form state
  const [siteName, setSiteName] = useState("Biostar TV World");
  const [logoUrl, setLogoUrl] = useState("/public/images/logo.png");
  const [watermarkUrl, setWatermarkUrl] = useState("/public/images/logo.png");
  const [telegramUrl, setTelegramUrl] = useState("https://t.me/biostartvworld24");
  const [noticeTitle, setNoticeTitle] = useState("Welcome to Biostar TV World!");
  const [noticeText, setNoticeText] = useState("For the best experience, latest updates, and support, join Telegram.");
  const [noticeEnabled, setNoticeEnabled] = useState(true);
  const [metaTitle, setMetaTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [metaKeywords, setMetaKeywords] = useState("");
  const [ogImage, setOgImage] = useState("");

  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage(null), 4500);
  };

  // Supabase Auth Check & Subscription
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setAuthChecking(false);
      if (session) {
        fetchSettings();
        fetchChannels(channelPortalType);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setAuthChecking(false);
      if (session) {
        fetchSettings();
        fetchChannels(channelPortalType);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!authEmail.trim() || !authPassword.trim()) {
      setAuthError("Please enter both email and password.");
      return;
    }

    setAuthLoading(true);
    try {
      if (authMode === "signin") {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword.trim(),
        });
        if (error) {
          setAuthError(error.message);
        } else if (data.session) {
          setSession(data.session);
          showToast(`Welcome back, ${data.user?.email || "Admin"}!`);
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword.trim(),
        });
        if (error) {
          setAuthError(error.message);
        } else {
          if (data.session) {
            setSession(data.session);
            showToast("Admin account registered and logged in!");
          } else {
            showToast("Admin account created! Please sign in with your password.", "success");
            setAuthMode("signin");
          }
        }
      }
    } catch (err: any) {
      setAuthError(err.message || "Authentication error occurred.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    showToast("Signed out successfully.");
  };

  // Fetch initial settings & playlists
  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/site-settings?type=default");
      if (res.ok) {
        const data: SiteSettings = await res.json();
        setSettings(data);
        if (data.playlists) {
          setPlaylists(data.playlists);
        }
        if (data.site_name) setSiteName(data.site_name);
        if (data.logo_url) setLogoUrl(data.logo_url);
        if (data.watermark_url !== undefined) setWatermarkUrl(data.watermark_url);
        if (data.telegram_url) setTelegramUrl(data.telegram_url);
        if (data.notice_title) setNoticeTitle(data.notice_title);
        if (data.notice_text) setNoticeText(data.notice_text);
        if (data.notice_enabled !== undefined) setNoticeEnabled(data.notice_enabled);

        if (data.seo) {
          if (data.seo.meta_title) setMetaTitle(data.seo.meta_title);
          if (data.seo.meta_description) setMetaDescription(data.seo.meta_description);
          if (data.seo.meta_keywords) setMetaKeywords(data.seo.meta_keywords);
          if (data.seo.og_image) setOgImage(data.seo.og_image);
        }
      }
    } catch (err: any) {
      showToast("Error loading site settings: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // Fetch channels list for editor
  const fetchChannels = async (portal: string = "biostartvworld") => {
    try {
      const res = await fetch(`/api/channels-list?type=${portal}`);
      if (res.ok) {
        const list: ChannelItem[] = await res.json();
        setChannels(list);
        setFilteredChannels(list);
      }
    } catch (err) {
      console.error("Error fetching channels:", err);
    }
  };

  useEffect(() => {
    if (session) {
      fetchChannels(channelPortalType);
    }
  }, [channelPortalType]);

  // Filter channels on search
  useEffect(() => {
    if (!channelSearch.trim()) {
      setFilteredChannels(channels);
      return;
    }
    const q = channelSearch.toLowerCase();
    const filtered = channels.filter(
      (c) =>
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.id && c.id.toLowerCase().includes(q)) ||
        (c.category && c.category.toLowerCase().includes(q)) ||
        (c.cat && c.cat.toLowerCase().includes(q))
    );
    setFilteredChannels(filtered);
  }, [channelSearch, channels]);

  // Playlist Management Handlers
  const handleAddPlaylist = async () => {
    if (!newUrl.trim()) {
      showToast("Please enter a valid M3U playlist URL.", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/admin/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add",
          group: newUrlGroup,
          url: newUrl.trim()
        })
      });
      const data = await res.json();
      if (data.success && data.playlists) {
        setPlaylists(data.playlists);
        setNewUrl("");
        showToast(`Playlist added to ${newUrlGroup} successfully!`);
      } else {
        showToast(data.error || "Failed to add playlist.", "error");
      }
    } catch (err: any) {
      showToast("Error adding playlist: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleEditPlaylist = async () => {
    if (!editingUrl || !editUrlVal.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit",
          group: editingUrl.group,
          oldUrl: editingUrl.url,
          url: editUrlVal.trim()
        })
      });
      const data = await res.json();
      if (data.success && data.playlists) {
        setPlaylists(data.playlists);
        setEditingUrl(null);
        setEditUrlVal("");
        showToast("Playlist URL updated successfully!");
      } else {
        showToast(data.error || "Failed to update playlist.", "error");
      }
    } catch (err: any) {
      showToast("Error updating playlist: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePlaylist = async (group: string, url: string) => {
    if (!confirm(`Are you sure you want to delete this playlist URL from ${group}?`)) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete",
          group,
          url
        })
      });
      const data = await res.json();
      if (data.success && data.playlists) {
        setPlaylists(data.playlists);
        showToast("Playlist URL removed.");
      } else {
        showToast(data.error || "Failed to remove playlist.", "error");
      }
    } catch (err: any) {
      showToast("Error deleting playlist: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // Channel Selection for Edit
  const handleSelectChannel = (ch: ChannelItem) => {
    setSelectedChannel(ch);
    setEditChName(ch.name || "");
    setEditChLogo(ch.logo || "");
    setEditChCategory(ch.category || ch.cat || "General");
    setEditChStream(ch.stream || ch.stream_url || (ch.tracks && ch.tracks[0]) || "");
  };

  const handleSaveChannel = async () => {
    if (!selectedChannel) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/channel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedChannel.id,
          name: editChName.trim(),
          logo: editChLogo.trim(),
          category: editChCategory.trim(),
          stream: editChStream.trim(),
          portalType: channelPortalType
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Channel "${editChName}" updated successfully!`);
        fetchChannels(channelPortalType);
      } else {
        showToast(data.error || "Failed to update channel.", "error");
      }
    } catch (err: any) {
      showToast("Error updating channel: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // SEO & Settings Save
  const handleSaveSettings = async () => {
    setLoading(true);
    try {
      const payload: SiteSettings = {
        site_name: siteName.trim(),
        logo_url: logoUrl.trim(),
        watermark_url: watermarkUrl.trim(),
        telegram_url: telegramUrl.trim(),
        notice_title: noticeTitle.trim(),
        notice_text: noticeText.trim(),
        notice_enabled: noticeEnabled,
        seo: {
          meta_title: metaTitle.trim(),
          meta_description: metaDescription.trim(),
          meta_keywords: metaKeywords.trim(),
          og_image: ogImage.trim() || logoUrl.trim()
        }
      };

      const res = await fetch("/api/site-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setSettings(data.settings);
        showToast("SEO & Site Settings saved successfully!");
      } else {
        showToast(data.error || "Failed to save settings.", "error");
      }
    } catch (err: any) {
      showToast("Error saving settings: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  // Get total playlist URLs count
  const totalUrlsCount = Object.values(playlists).reduce((acc, curr) => acc + (Array.isArray(curr) ? curr.length : 0), 0);

  // 1. Loading screen while verifying initial session
  if (authChecking) {
    return (
      <div
        style={{
          minHeight: "100vh",
          backgroundColor: "#0b0f19",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          color: "#94a3b8",
          fontFamily: "system-ui, -apple-system, sans-serif",
          gap: "16px"
        }}
      >
        <div
          style={{
            width: "42px",
            height: "42px",
            border: "3px solid rgba(0, 210, 255, 0.2)",
            borderTopColor: "#00d2ff",
            borderRadius: "50%",
            animation: "spin 1s linear infinite"
          }}
        />
        <p style={{ margin: 0, fontSize: "14px", color: "#cbd5e1" }}>
          Verifying Supabase Admin Credentials...
        </p>
        <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // 2. Gate Screen: If not authenticated in Supabase, show secure Admin Login
  if (!session) {
    return (
      <div
        style={{
          minHeight: "100vh",
          backgroundColor: "#0b0f19",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "20px",
          fontFamily: "system-ui, -apple-system, sans-serif"
        }}
      >
        <div
          style={{
            maxWidth: "440px",
            width: "100%",
            backgroundColor: "#111827",
            borderRadius: "16px",
            border: "1px solid rgba(0, 210, 255, 0.25)",
            boxShadow: "0 20px 50px rgba(0, 0, 0, 0.7), 0 0 30px rgba(0, 210, 255, 0.08)",
            padding: "32px",
            color: "#f8fafc"
          }}
        >
          {/* Header & Logo */}
          <div style={{ textAlign: "center", marginBottom: "24px" }}>
            <div
              style={{
                width: "64px",
                height: "64px",
                margin: "0 auto 14px",
                borderRadius: "16px",
                backgroundColor: "rgba(0, 210, 255, 0.1)",
                border: "1px solid rgba(0, 210, 255, 0.3)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center"
              }}
            >
              <Lock size={30} color="#00d2ff" />
            </div>
            <h1 style={{ margin: 0, fontSize: "22px", fontWeight: "bold", color: "#ffffff", letterSpacing: "0.5px" }}>
              Admin Security Gate
            </h1>
            <p style={{ margin: "8px 0 0", fontSize: "13px", color: "#94a3b8", lineHeight: "1.5" }}>
              Access restricted. Verify with your Supabase database admin email & password.
            </p>
          </div>

          {/* Mode Switcher Tabs */}
          <div
            style={{
              display: "flex",
              backgroundColor: "#0f172a",
              padding: "4px",
              borderRadius: "10px",
              marginBottom: "20px",
              border: "1px solid rgba(255, 255, 255, 0.08)"
            }}
          >
            <button
              type="button"
              onClick={() => { setAuthMode("signin"); setAuthError(null); }}
              style={{
                flex: 1,
                padding: "8px",
                borderRadius: "8px",
                border: "none",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
                backgroundColor: authMode === "signin" ? "#00d2ff" : "transparent",
                color: authMode === "signin" ? "#000000" : "#94a3b8",
                transition: "all 0.2s ease"
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setAuthMode("signup"); setAuthError(null); }}
              style={{
                flex: 1,
                padding: "8px",
                borderRadius: "8px",
                border: "none",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
                backgroundColor: authMode === "signup" ? "#00d2ff" : "transparent",
                color: authMode === "signup" ? "#000000" : "#94a3b8",
                transition: "all 0.2s ease"
              }}
            >
              Register Admin
            </button>
          </div>

          {/* Error Message Alert */}
          {authError && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                backgroundColor: "rgba(239, 68, 68, 0.15)",
                border: "1px solid rgba(239, 68, 68, 0.4)",
                padding: "12px 14px",
                borderRadius: "8px",
                marginBottom: "20px",
                color: "#fca5a5",
                fontSize: "13px"
              }}
            >
              <ShieldAlert size={18} style={{ flexShrink: 0 }} />
              <span>{authError}</span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleAuthSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                Admin Email:
              </label>
              <div style={{ position: "relative" }}>
                <Mail size={16} style={{ position: "absolute", left: "14px", top: "13px", color: "#64748b" }} />
                <input
                  type="email"
                  required
                  placeholder="admin@example.com"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "11px 14px 11px 40px",
                    borderRadius: "8px",
                    backgroundColor: "#0f172a",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    color: "#ffffff",
                    fontSize: "14px",
                    outline: "none"
                  }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                Password:
              </label>
              <div style={{ position: "relative" }}>
                <Lock size={16} style={{ position: "absolute", left: "14px", top: "13px", color: "#64748b" }} />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder="••••••••••••"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "11px 40px 11px 40px",
                    borderRadius: "8px",
                    backgroundColor: "#0f172a",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    color: "#ffffff",
                    fontSize: "14px",
                    outline: "none"
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: "absolute",
                    right: "12px",
                    top: "12px",
                    background: "transparent",
                    border: "none",
                    color: "#94a3b8",
                    cursor: "pointer"
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={authLoading}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                width: "100%",
                padding: "13px",
                borderRadius: "8px",
                border: "none",
                backgroundColor: "#00d2ff",
                color: "#000000",
                fontSize: "14px",
                fontWeight: 700,
                cursor: authLoading ? "not-allowed" : "pointer",
                opacity: authLoading ? 0.7 : 1,
                marginTop: "8px",
                boxShadow: "0 4px 15px rgba(0, 210, 255, 0.3)"
              }}
            >
              {authLoading ? (
                <span>Verifying Credentials...</span>
              ) : (
                <>
                  <UserCheck size={18} />
                  <span>{authMode === "signin" ? "Sign In & Open Panel" : "Register & Open Panel"}</span>
                </>
              )}
            </button>
          </form>

          {/* Database Info Notice */}
          <div
            style={{
              marginTop: "24px",
              paddingTop: "18px",
              borderTop: "1px solid rgba(255, 255, 255, 0.08)",
              display: "flex",
              flexDirection: "column",
              gap: "8px"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#10b981" }}>
              <Database size={13} />
              <span>Connected to Supabase Database Auth</span>
            </div>
            <p style={{ margin: 0, fontSize: "11px", color: "#64748b", lineHeight: "1.4" }}>
              Authenticated securely via Supabase Auth client. Only accounts registered in your project can edit playlists, modify channel streams, or adjust SEO settings.
            </p>
          </div>

          <div style={{ marginTop: "16px", textAlign: "center" }}>
            <Link
              href="/"
              style={{
                fontSize: "12px",
                color: "#94a3b8",
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px"
              }}
            >
              <ArrowLeft size={13} />
              <span>Return to Public Player</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 3. Authenticated: Render Full Admin Dashboard
  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#0b0f19", color: "#f1f5f9", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      {/* Top Navbar */}
      <header
        style={{
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          backgroundColor: "#111827",
          padding: "14px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          position: "sticky",
          top: 0,
          zIndex: 50
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <img
            src={logoUrl || "/public/images/logo.png"}
            alt="Logo"
            style={{ width: "38px", height: "38px", borderRadius: "10px", objectFit: "contain", border: "1px solid rgba(0, 210, 255, 0.4)" }}
          />
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <h1 style={{ margin: 0, fontSize: "18px", fontWeight: "bold", color: "#ffffff", letterSpacing: "0.5px" }}>
                Admin Control Center
              </h1>
              <span style={{ fontSize: "11px", backgroundColor: "rgba(0, 210, 255, 0.15)", color: "#00d2ff", padding: "2px 8px", borderRadius: "12px", border: "1px solid rgba(0, 210, 255, 0.3)", fontWeight: 600 }}>
                Video.js Engine
              </span>
            </div>
            <p style={{ margin: 0, fontSize: "12px", color: "#94a3b8" }}>
              Playlists Management • Channel Info Editor • SEO Setup
            </p>
          </div>
        </div>

        {/* Admin User Status & Actions */}
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              backgroundColor: "#0f172a",
              border: "1px solid rgba(16, 185, 129, 0.3)",
              padding: "6px 12px",
              borderRadius: "8px"
            }}
          >
            <span style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "#10b981", boxShadow: "0 0 6px #10b981" }} />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "11px", color: "#10b981", fontWeight: 700, lineHeight: 1 }}>
                Verified Admin
              </span>
              <span style={{ fontSize: "12px", color: "#f8fafc", fontWeight: 500 }}>
                {session?.user?.email || "Admin"}
              </span>
            </div>
          </div>

          <button
            onClick={handleSignOut}
            title="Sign Out of Admin"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              backgroundColor: "rgba(239, 68, 68, 0.15)",
              color: "#f87171",
              border: "1px solid rgba(239, 68, 68, 0.3)",
              padding: "7px 12px",
              borderRadius: "8px",
              cursor: "pointer",
              fontSize: "12px",
              fontWeight: 600
            }}
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>

          <Link
            href="/"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              backgroundColor: "#1e293b",
              color: "#38bdf8",
              padding: "7px 14px",
              borderRadius: "8px",
              textDecoration: "none",
              fontSize: "13px",
              fontWeight: 600,
              border: "1px solid rgba(56, 189, 248, 0.3)"
            }}
          >
            <ArrowLeft size={16} />
            <span>Back to Portal</span>
          </Link>
        </div>
      </header>

      {/* Status Toast Alert */}
      {statusMessage && (
        <div
          style={{
            position: "fixed",
            top: "70px",
            right: "24px",
            zIndex: 100,
            padding: "12px 20px",
            borderRadius: "10px",
            fontSize: "14px",
            fontWeight: 500,
            display: "flex",
            alignItems: "center",
            gap: "10px",
            boxShadow: "0 10px 25px rgba(0,0,0,0.5)",
            backgroundColor: statusMessage.type === "success" ? "#065f46" : "#991b1b",
            color: "#ffffff",
            border: `1px solid ${statusMessage.type === "success" ? "#34d399" : "#f87171"}`
          }}
        >
          {statusMessage.type === "success" ? <CheckCircle2 size={18} /> : <ShieldCheck size={18} />}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Main Container */}
      <main style={{ maxWidth: "1280px", margin: "0 auto", padding: "24px" }}>
        {/* Navigation Tabs */}
        <div
          style={{
            display: "flex",
            gap: "10px",
            borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
            paddingBottom: "16px",
            marginBottom: "24px"
          }}
        >
          <button
            onClick={() => setActiveTab("playlists")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 18px",
              borderRadius: "10px",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
              border: "none",
              backgroundColor: activeTab === "playlists" ? "#00d2ff" : "#1e293b",
              color: activeTab === "playlists" ? "#000000" : "#cbd5e1",
              transition: "all 0.2s ease"
            }}
          >
            <ListPlus size={16} />
            <span>Playlists Management</span>
            <span
              style={{
                fontSize: "11px",
                padding: "2px 6px",
                borderRadius: "10px",
                backgroundColor: activeTab === "playlists" ? "rgba(0,0,0,0.2)" : "rgba(255,255,255,0.1)"
              }}
            >
              {totalUrlsCount}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("channels")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 18px",
              borderRadius: "10px",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
              border: "none",
              backgroundColor: activeTab === "channels" ? "#00d2ff" : "#1e293b",
              color: activeTab === "channels" ? "#000000" : "#cbd5e1",
              transition: "all 0.2s ease"
            }}
          >
            <Tv size={16} />
            <span>Channel Info Editor</span>
            <span
              style={{
                fontSize: "11px",
                padding: "2px 6px",
                borderRadius: "10px",
                backgroundColor: activeTab === "channels" ? "rgba(0,0,0,0.2)" : "rgba(255,255,255,0.1)"
              }}
            >
              {channels.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("seo")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 18px",
              borderRadius: "10px",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
              border: "none",
              backgroundColor: activeTab === "seo" ? "#00d2ff" : "#1e293b",
              color: activeTab === "seo" ? "#000000" : "#cbd5e1",
              transition: "all 0.2s ease"
            }}
          >
            <Globe size={16} />
            <span>SEO & Site Settings</span>
          </button>
        </div>

        {/* TAB 1: PLAYLISTS MANAGEMENT */}
        {activeTab === "playlists" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            {/* Add New Playlist Source Card */}
            <div
              style={{
                backgroundColor: "#161e2e",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                borderRadius: "14px",
                padding: "20px"
              }}
            >
              <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 14px", display: "flex", alignItems: "center", gap: "8px", color: "#38bdf8" }}>
                <Plus size={18} />
                <span>Add New Playlist Source URL</span>
              </h2>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
                <div style={{ minWidth: "180px" }}>
                  <label style={{ display: "block", fontSize: "12px", color: "#94a3b8", marginBottom: "6px" }}>
                    Select Group / Portal:
                  </label>
                  <select
                    value={newUrlGroup}
                    onChange={(e) => setNewUrlGroup(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: "8px",
                      backgroundColor: "#0f172a",
                      color: "#f8fafc",
                      border: "1px solid rgba(255, 255, 255, 0.15)",
                      fontSize: "13px"
                    }}
                  >
                    {DEFAULT_PLAYLIST_GROUPS.map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ flex: 1, minWidth: "280px" }}>
                  <label style={{ display: "block", fontSize: "12px", color: "#94a3b8", marginBottom: "6px" }}>
                    M3U / M3U8 Playlist URL:
                  </label>
                  <input
                    type="url"
                    placeholder="https://example.com/playlist.m3u or .m3u8"
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "10px 14px",
                      borderRadius: "8px",
                      backgroundColor: "#0f172a",
                      color: "#f8fafc",
                      border: "1px solid rgba(255, 255, 255, 0.15)",
                      fontSize: "13px"
                    }}
                  />
                </div>

                <div style={{ alignSelf: "flex-end" }}>
                  <button
                    onClick={handleAddPlaylist}
                    disabled={loading}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      backgroundColor: "#00d2ff",
                      color: "#000000",
                      fontWeight: 700,
                      padding: "10px 20px",
                      borderRadius: "8px",
                      border: "none",
                      cursor: "pointer",
                      fontSize: "13px"
                    }}
                  >
                    <Plus size={16} />
                    <span>Add Playlist</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Playlist Filter Pills */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
              <span style={{ fontSize: "13px", color: "#94a3b8", marginRight: "4px" }}>Filter:</span>
              <button
                onClick={() => setSelectedGroup("all")}
                style={{
                  padding: "6px 14px",
                  borderRadius: "20px",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                  border: "none",
                  backgroundColor: selectedGroup === "all" ? "#38bdf8" : "#1e293b",
                  color: selectedGroup === "all" ? "#000000" : "#cbd5e1"
                }}
              >
                All Groups ({totalUrlsCount})
              </button>
              {DEFAULT_PLAYLIST_GROUPS.map((g) => {
                const count = (playlists[g.key] || []).length;
                return (
                  <button
                    key={g.key}
                    onClick={() => setSelectedGroup(g.key)}
                    style={{
                      padding: "6px 14px",
                      borderRadius: "20px",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                      border: "none",
                      backgroundColor: selectedGroup === g.key ? g.color : "#1e293b",
                      color: selectedGroup === g.key ? "#000000" : "#cbd5e1"
                    }}
                  >
                    {g.label} ({count})
                  </button>
                );
              })}
            </div>

            {/* Edit Modal / Inline Editor */}
            {editingUrl && (
              <div
                style={{
                  backgroundColor: "rgba(15, 23, 42, 0.95)",
                  border: "1px solid #38bdf8",
                  borderRadius: "12px",
                  padding: "16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: "14px", fontWeight: "bold", color: "#38bdf8" }}>
                    Edit Playlist URL ({editingUrl.group})
                  </span>
                  <button
                    onClick={() => setEditingUrl(null)}
                    style={{ background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer" }}
                  >
                    Cancel
                  </button>
                </div>
                <input
                  type="text"
                  value={editUrlVal}
                  onChange={(e) => setEditUrlVal(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px",
                    borderRadius: "8px",
                    backgroundColor: "#020617",
                    color: "#fff",
                    border: "1px solid #38bdf8",
                    fontSize: "13px"
                  }}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                  <button
                    onClick={() => setEditingUrl(null)}
                    style={{ padding: "8px 16px", borderRadius: "6px", border: "none", background: "#334155", color: "#fff", cursor: "pointer" }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleEditPlaylist}
                    style={{ padding: "8px 16px", borderRadius: "6px", border: "none", background: "#00d2ff", color: "#000", fontWeight: "bold", cursor: "pointer" }}
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            )}

            {/* List of Playlists by Group */}
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {DEFAULT_PLAYLIST_GROUPS.filter((g) => selectedGroup === "all" || selectedGroup === g.key).map((group) => {
                const list = playlists[group.key] || [];
                return (
                  <div
                    key={group.key}
                    style={{
                      backgroundColor: "#161e2e",
                      border: "1px solid rgba(255, 255, 255, 0.08)",
                      borderRadius: "14px",
                      padding: "18px"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <span
                          style={{
                            width: "12px",
                            height: "12px",
                            borderRadius: "50%",
                            backgroundColor: group.color,
                            display: "inline-block"
                          }}
                        />
                        <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#f8fafc" }}>
                          {group.label}
                        </h3>
                        <span style={{ fontSize: "12px", color: "#94a3b8" }}>
                          ({list.length} {list.length === 1 ? "source" : "sources"})
                        </span>
                      </div>

                      <button
                        onClick={() => fetchChannels(group.key)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          background: "transparent",
                          color: "#38bdf8",
                          border: "1px solid rgba(56, 189, 248, 0.3)",
                          padding: "4px 10px",
                          borderRadius: "6px",
                          fontSize: "12px",
                          cursor: "pointer"
                        }}
                      >
                        <RefreshCw size={12} />
                        <span>Reload Group</span>
                      </button>
                    </div>

                    {list.length === 0 ? (
                      <p style={{ margin: 0, fontSize: "13px", color: "#64748b", fontStyle: "italic" }}>
                        No playlists configured for this group. Add one above.
                      </p>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                        {list.map((url, idx) => (
                          <div
                            key={idx}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              backgroundColor: "#0f172a",
                              padding: "10px 14px",
                              borderRadius: "8px",
                              border: "1px solid rgba(255, 255, 255, 0.05)"
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: "10px", overflow: "hidden" }}>
                              <span style={{ fontSize: "11px", color: "#64748b", fontFamily: "monospace" }}>
                                #{idx + 1}
                              </span>
                              <span
                                style={{
                                  fontSize: "13px",
                                  color: "#e2e8f0",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                  maxWidth: "680px"
                                }}
                                title={url}
                              >
                                {url}
                              </span>
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                              <button
                                onClick={() => {
                                  setEditingUrl({ group: group.key, url, index: idx });
                                  setEditUrlVal(url);
                                }}
                                style={{
                                  background: "#1e293b",
                                  color: "#38bdf8",
                                  border: "none",
                                  borderRadius: "6px",
                                  padding: "6px 10px",
                                  cursor: "pointer",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  fontSize: "12px"
                                }}
                                title="Edit URL"
                              >
                                <Edit3 size={13} />
                                <span>Edit</span>
                              </button>

                              <button
                                onClick={() => handleDeletePlaylist(group.key, url)}
                                style={{
                                  background: "rgba(239, 68, 68, 0.15)",
                                  color: "#ef4444",
                                  border: "1px solid rgba(239, 68, 68, 0.3)",
                                  borderRadius: "6px",
                                  padding: "6px 10px",
                                  cursor: "pointer",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  fontSize: "12px"
                                }}
                                title="Delete URL"
                              >
                                <Trash2 size={13} />
                                <span>Delete</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: CHANNEL INFO EDITOR */}
        {activeTab === "channels" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
            {/* Left: Channels List & Search */}
            <div
              style={{
                backgroundColor: "#161e2e",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                borderRadius: "14px",
                padding: "18px",
                display: "flex",
                flexDirection: "column",
                gap: "14px",
                height: "750px"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0, color: "#38bdf8" }}>
                  Channel List ({filteredChannels.length})
                </h2>
                <select
                  value={channelPortalType}
                  onChange={(e) => setChannelPortalType(e.target.value)}
                  style={{
                    backgroundColor: "#0f172a",
                    color: "#f8fafc",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    padding: "6px 10px",
                    borderRadius: "6px",
                    fontSize: "12px"
                  }}
                >
                  <option value="biostartvworld">Biostar TV World</option>
                  <option value="akashgo">Akash Go</option>
                  <option value="aynaott">Ayna OTT</option>
                </select>
              </div>

              {/* Search input */}
              <div style={{ position: "relative" }}>
                <Search size={16} style={{ position: "absolute", left: "12px", top: "11px", color: "#94a3b8" }} />
                <input
                  type="text"
                  placeholder="Search channel by name, category, or ID..."
                  value={channelSearch}
                  onChange={(e) => setChannelSearch(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "9px 12px 9px 36px",
                    borderRadius: "8px",
                    backgroundColor: "#0f172a",
                    color: "#fff",
                    border: "1px solid rgba(255, 255, 255, 0.12)",
                    fontSize: "13px"
                  }}
                />
              </div>

              {/* Channels Scrollable List */}
              <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "6px", paddingRight: "4px" }}>
                {filteredChannels.length === 0 ? (
                  <p style={{ textAlign: "center", color: "#64748b", marginTop: "40px", fontSize: "13px" }}>
                    No channels match search.
                  </p>
                ) : (
                  filteredChannels.map((ch) => {
                    const isSelected = selectedChannel?.id === ch.id;
                    return (
                      <div
                        key={ch.id}
                        onClick={() => handleSelectChannel(ch)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "10px 12px",
                          borderRadius: "8px",
                          backgroundColor: isSelected ? "rgba(0, 210, 255, 0.15)" : "#0f172a",
                          border: `1px solid ${isSelected ? "#00d2ff" : "rgba(255, 255, 255, 0.05)"}`,
                          cursor: "pointer",
                          transition: "all 0.15s ease"
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "10px", overflow: "hidden" }}>
                          <img
                            src={ch.logo || "/public/images/logo.png"}
                            alt={ch.name}
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = "/public/images/logo.png";
                            }}
                            style={{
                              width: "32px",
                              height: "32px",
                              borderRadius: "6px",
                              objectFit: "contain",
                              backgroundColor: "#1e293b",
                              padding: "2px"
                            }}
                          />
                          <div style={{ overflow: "hidden" }}>
                            <span
                              style={{
                                display: "block",
                                fontSize: "13px",
                                fontWeight: 600,
                                color: isSelected ? "#00d2ff" : "#f1f5f9",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                maxWidth: "240px"
                              }}
                            >
                              {ch.name}
                            </span>
                            <span style={{ fontSize: "11px", color: "#94a3b8" }}>
                              {ch.category || ch.cat || "General"}
                            </span>
                          </div>
                        </div>

                        <span
                          style={{
                            fontSize: "11px",
                            backgroundColor: "rgba(255,255,255,0.06)",
                            padding: "2px 8px",
                            borderRadius: "10px",
                            color: "#94a3b8"
                          }}
                        >
                          {ch.id}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right: Channel Detail & Editor */}
            <div
              style={{
                backgroundColor: "#161e2e",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                borderRadius: "14px",
                padding: "20px",
                display: "flex",
                flexDirection: "column",
                gap: "18px",
                height: "750px",
                overflowY: "auto"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0, color: "#38bdf8" }}>
                  Channel Details & Editor
                </h2>
                {selectedChannel && (
                  <span style={{ fontSize: "12px", color: "#10b981", fontWeight: 600 }}>
                    Editing: {selectedChannel.id}
                  </span>
                )}
              </div>

              {!selectedChannel ? (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    height: "100%",
                    color: "#64748b",
                    gap: "12px"
                  }}
                >
                  <Tv size={48} style={{ opacity: 0.3 }} />
                  <p style={{ margin: 0, fontSize: "14px" }}>
                    Select a channel from the list on the left to edit its details.
                  </p>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  {/* Channel Preview Banner */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "14px",
                      padding: "14px",
                      backgroundColor: "#0f172a",
                      borderRadius: "10px",
                      border: "1px solid rgba(0, 210, 255, 0.2)"
                    }}
                  >
                    <img
                      src={editChLogo || "/public/images/logo.png"}
                      alt="Logo preview"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = "/public/images/logo.png";
                      }}
                      style={{
                        width: "50px",
                        height: "50px",
                        borderRadius: "8px",
                        objectFit: "contain",
                        backgroundColor: "#1e293b",
                        border: "1px solid rgba(255,255,255,0.1)"
                      }}
                    />
                    <div>
                      <h3 style={{ margin: 0, fontSize: "16px", color: "#fff", fontWeight: "bold" }}>
                        {editChName || "Channel Name"}
                      </h3>
                      <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#38bdf8" }}>
                        Category: {editChCategory || "General"}
                      </p>
                    </div>
                  </div>

                  {/* Channel Name */}
                  <div>
                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                      Channel Name:
                    </label>
                    <input
                      type="text"
                      value={editChName}
                      onChange={(e) => setEditChName(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: "8px",
                        backgroundColor: "#0f172a",
                        color: "#fff",
                        border: "1px solid rgba(255, 255, 255, 0.15)",
                        fontSize: "13px"
                      }}
                    />
                  </div>

                  {/* Channel Logo URL */}
                  <div>
                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                      Logo Image URL:
                    </label>
                    <input
                      type="url"
                      value={editChLogo}
                      onChange={(e) => setEditChLogo(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: "8px",
                        backgroundColor: "#0f172a",
                        color: "#fff",
                        border: "1px solid rgba(255, 255, 255, 0.15)",
                        fontSize: "13px"
                      }}
                    />
                  </div>

                  {/* Category */}
                  <div>
                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                      Category:
                    </label>
                    <input
                      type="text"
                      value={editChCategory}
                      onChange={(e) => setEditChCategory(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: "8px",
                        backgroundColor: "#0f172a",
                        color: "#fff",
                        border: "1px solid rgba(255, 255, 255, 0.15)",
                        fontSize: "13px"
                      }}
                    />
                  </div>

                  {/* Stream URL */}
                  <div>
                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                      Stream URL (M3U8 / MPD / TS):
                    </label>
                    <textarea
                      rows={3}
                      value={editChStream}
                      onChange={(e) => setEditChStream(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: "8px",
                        backgroundColor: "#0f172a",
                        color: "#fff",
                        border: "1px solid rgba(255, 255, 255, 0.15)",
                        fontSize: "12px",
                        fontFamily: "monospace"
                      }}
                    />
                  </div>

                  {/* Save Button */}
                  <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                    <button
                      onClick={handleSaveChannel}
                      disabled={loading}
                      style={{
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "8px",
                        backgroundColor: "#00d2ff",
                        color: "#000",
                        fontWeight: 700,
                        padding: "12px",
                        borderRadius: "8px",
                        border: "none",
                        cursor: "pointer",
                        fontSize: "14px"
                      }}
                    >
                      <Save size={16} />
                      <span>Save Channel Info</span>
                    </button>

                    <Link
                      href={`/?id=${selectedChannel.id}`}
                      target="_blank"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        backgroundColor: "#1e293b",
                        color: "#38bdf8",
                        padding: "12px 18px",
                        borderRadius: "8px",
                        textDecoration: "none",
                        fontSize: "13px",
                        fontWeight: 600,
                        border: "1px solid rgba(56, 189, 248, 0.3)"
                      }}
                    >
                      <Play size={15} />
                      <span>Play in Portal</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: SEO & SITE SETTINGS */}
        {activeTab === "seo" && (
          <div style={{ maxWidth: "800px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "24px" }}>
            {/* Branding & Portal Settings */}
            <div
              style={{
                backgroundColor: "#161e2e",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                borderRadius: "14px",
                padding: "24px",
                display: "flex",
                flexDirection: "column",
                gap: "18px"
              }}
            >
              <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0, color: "#38bdf8", display: "flex", alignItems: "center", gap: "8px" }}>
                <Settings size={18} />
                <span>Site Branding & Information</span>
              </h2>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                  Site Name / Title:
                </label>
                <input
                  type="text"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    backgroundColor: "#0f172a",
                    color: "#fff",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    fontSize: "13px"
                  }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                    Logo URL:
                  </label>
                  <input
                    type="text"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "10px 14px",
                      borderRadius: "8px",
                      backgroundColor: "#0f172a",
                      color: "#fff",
                      border: "1px solid rgba(255, 255, 255, 0.15)",
                      fontSize: "13px"
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                    Player Watermark URL:
                  </label>
                  <input
                    type="text"
                    value={watermarkUrl}
                    onChange={(e) => setWatermarkUrl(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "10px 14px",
                      borderRadius: "8px",
                      backgroundColor: "#0f172a",
                      color: "#fff",
                      border: "1px solid rgba(255, 255, 255, 0.15)",
                      fontSize: "13px"
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                  Official Telegram Channel URL:
                </label>
                <input
                  type="url"
                  value={telegramUrl}
                  onChange={(e) => setTelegramUrl(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    backgroundColor: "#0f172a",
                    color: "#fff",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    fontSize: "13px"
                  }}
                />
              </div>

              {/* Notice modal settings */}
              <div
                style={{
                  backgroundColor: "#0f172a",
                  padding: "16px",
                  borderRadius: "10px",
                  border: "1px solid rgba(255, 255, 255, 0.08)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label style={{ fontSize: "13px", fontWeight: 600, color: "#38bdf8" }}>
                    Telegram Welcome Popup Notice:
                  </label>
                  <input
                    type="checkbox"
                    checked={noticeEnabled}
                    onChange={(e) => setNoticeEnabled(e.target.checked)}
                    style={{ width: "18px", height: "18px", accentColor: "#00d2ff", cursor: "pointer" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "12px", color: "#94a3b8", marginBottom: "4px" }}>
                    Notice Title:
                  </label>
                  <input
                    type="text"
                    value={noticeTitle}
                    onChange={(e) => setNoticeTitle(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      backgroundColor: "#1e293b",
                      color: "#fff",
                      border: "1px solid rgba(255,255,255,0.1)",
                      fontSize: "13px"
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "12px", color: "#94a3b8", marginBottom: "4px" }}>
                    Notice Text / Message:
                  </label>
                  <textarea
                    rows={2}
                    value={noticeText}
                    onChange={(e) => setNoticeText(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      backgroundColor: "#1e293b",
                      color: "#fff",
                      border: "1px solid rgba(255,255,255,0.1)",
                      fontSize: "13px"
                    }}
                  />
                </div>
              </div>
            </div>

            {/* SEO Optimization Card */}
            <div
              style={{
                backgroundColor: "#161e2e",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                borderRadius: "14px",
                padding: "24px",
                display: "flex",
                flexDirection: "column",
                gap: "18px"
              }}
            >
              <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0, color: "#38bdf8", display: "flex", alignItems: "center", gap: "8px" }}>
                <Globe size={18} />
                <span>SEO Meta Tags & Social Share Cards</span>
              </h2>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                  Meta Title (Google & Tab Title):
                </label>
                <input
                  type="text"
                  placeholder="e.g. Biostar TV World - Watch Free Live TV & Sports Streaming HD"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    backgroundColor: "#0f172a",
                    color: "#fff",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    fontSize: "13px"
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                  Meta Description:
                </label>
                <textarea
                  rows={3}
                  placeholder="Describe your streaming website for Google search results..."
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    backgroundColor: "#0f172a",
                    color: "#fff",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    fontSize: "13px"
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                  Keywords (comma separated):
                </label>
                <input
                  type="text"
                  placeholder="live tv, sports live, toffee, cricket live, hd streaming"
                  value={metaKeywords}
                  onChange={(e) => setMetaKeywords(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    backgroundColor: "#0f172a",
                    color: "#fff",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    fontSize: "13px"
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#cbd5e1", marginBottom: "6px" }}>
                  OpenGraph (OG) Image URL for Facebook / Telegram / WhatsApp:
                </label>
                <input
                  type="text"
                  placeholder="https://... /public/images/logo.png"
                  value={ogImage}
                  onChange={(e) => setOgImage(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    backgroundColor: "#0f172a",
                    color: "#fff",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    fontSize: "13px"
                  }}
                />
              </div>

              <button
                onClick={handleSaveSettings}
                disabled={loading}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  backgroundColor: "#00d2ff",
                  color: "#000",
                  fontWeight: 700,
                  padding: "14px",
                  borderRadius: "8px",
                  border: "none",
                  cursor: "pointer",
                  fontSize: "15px",
                  marginTop: "8px"
                }}
              >
                <Save size={18} />
                <span>Save All SEO & Site Settings</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
