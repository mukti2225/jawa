"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  PlugZap,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unplug,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  registerMcpServerAction,
  revokeMcpServerAction,
  testAndDiscoverMcpServerAction,
  toggleMcpServerEnabledAction,
  toggleMcpToolAuthorizationAction,
} from "@/lib/workspace/mcp-actions";

interface McpServerItem {
  id: string;
  serverKey: string;
  displayName: string;
  endpointUrl: string;
  provider: string;
  authType: string;
  connectionStatus: string;
  protocolVersion: string | null;
  costClassification: string;
  enabled: boolean;
  lastError: string | null;
}

interface McpToolItem {
  id: string;
  serverId: string;
  namespacedToolId: string;
  toolName: string;
  description: string;
  riskClassification: string;
  approved: boolean;
  enabled: boolean;
}

export function McpConnectionsView({
  servers,
  tools,
}: {
  servers: McpServerItem[];
  tools: McpToolItem[];
}) {
  const router = useRouter();
  const [showAdd, setShowAdd] = React.useState(false);
  const [displayName, setDisplayName] = React.useState("");
  const [endpointUrl, setEndpointUrl] = React.useState("");
  const [provider, setProvider] = React.useState("custom_remote");
  const [credentialToken, setCredentialToken] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    tone: "info" | "error";
    text: string;
  } | null>(null);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("register");
    setFeedback(null);
    const res = await registerMcpServerAction({
      displayName,
      endpointUrl,
      provider,
      authType: credentialToken.trim() ? "bearer_token" : "none",
      credentialToken: credentialToken.trim() || undefined,
    });
    setBusyId(null);
    if (!res.ok) {
      setFeedback({ tone: "error", text: res.error });
      return;
    }
    setDisplayName("");
    setEndpointUrl("");
    setCredentialToken("");
    setShowAdd(false);
    setFeedback({
      tone: "info",
      text: "Server MCP didaftarkan dalam kondisi nonaktif. Uji koneksi untuk memeriksa kompatibilitas.",
    });
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs ${
            feedback.tone === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-border bg-surface text-foreground"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Hanya endpoint HTTPS jarak jauh (Streamable HTTP) yang diizinkan. Semua alat baru dinonaktifkan secara default.
        </p>
        <Button
          type="button"
          size="sm"
          onClick={() => setShowAdd((v) => !v)}
          className="min-h-10 shrink-0 gap-1.5"
        >
          <Plus className="size-4" />
          Tambah Koneksi
        </Button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleRegister}
          className="space-y-3 rounded-xl border border-border bg-surface p-4"
        >
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-foreground">
            <p className="font-medium">Otorisasi Eksplisit Pemilik</p>
            <p className="mt-1 text-muted-foreground">
              Server MCP hanya menerima parameter alat yang Anda setujui. Token dienkripsi AES-256-GCM dan tidak pernah dibagikan ke Google/GitHub maupun log AI.
            </p>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Nama Server</label>
            <Input
              required
              placeholder="Contoh: Notion Workspace MCP"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">
              Endpoint HTTPS (Streamable HTTP)
            </label>
            <Input
              required
              type="url"
              placeholder="https://mcp.example.com/mcp"
              value={endpointUrl}
              onChange={(e) => setEndpointUrl(e.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Provider</label>
              <Input
                placeholder="custom_remote"
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">
                Bearer Token (Opsional)
              </label>
              <Input
                type="password"
                placeholder="Disimpan terenkripsi"
                value={credentialToken}
                onChange={(e) => setCredentialToken(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowAdd(false)}
              className="min-h-10"
            >
              Batal
            </Button>
            <Button type="submit" disabled={busyId === "register"} className="min-h-10">
              {busyId === "register" ? "Menyimpan..." : "Simpan Konfigurasi"}
            </Button>
          </div>
        </form>
      )}

      {servers.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface px-4 py-6 text-center text-sm text-muted-foreground">
          Belum ada koneksi MCP yang terdaftar.
        </div>
      ) : (
        <div className="space-y-4">
          {servers.map((srv) => {
            const srvTools = tools.filter((t) => t.serverId === srv.id);
            const activeCount = srvTools.filter((t) => t.enabled && t.approved).length;
            return (
              <div
                key={srv.id}
                className="space-y-3 rounded-xl border border-border bg-surface p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <PlugZap className="size-4 shrink-0 text-primary" />
                      <p className="truncate text-sm font-medium text-foreground">
                        {srv.displayName}
                      </p>
                    </div>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      {srv.endpointUrl}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Status: {srv.connectionStatus}
                      {srv.protocolVersion ? ` · Protokol ${srv.protocolVersion}` : ""} ·{" "}
                      {activeCount}/{srvTools.length} alat aktif
                    </p>
                    {srv.lastError && (
                      <p className="text-xs text-destructive">{srv.lastError}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId !== null}
                      onClick={async () => {
                        setBusyId(`test-${srv.id}`);
                        const res = await testAndDiscoverMcpServerAction(srv.id);
                        setBusyId(null);
                        setFeedback(
                          res.ok
                            ? {
                                tone: "info",
                                text: `Koneksi berhasil: ${res.data.discoveredCount} alat ditemukan.`,
                              }
                            : { tone: "error", text: res.error }
                        );
                        router.refresh();
                      }}
                      className="min-h-9 gap-1.5"
                    >
                      <RefreshCw className="size-3.5" />
                      Uji & Perbarui
                    </Button>

                    {srv.connectionStatus === "connected" && (
                      <Button
                        type="button"
                        size="sm"
                        variant={srv.enabled ? "secondary" : "default"}
                        disabled={busyId !== null}
                        onClick={async () => {
                          setBusyId(`toggle-${srv.id}`);
                          await toggleMcpServerEnabledAction(srv.id, !srv.enabled);
                          setBusyId(null);
                          router.refresh();
                        }}
                        className="min-h-9"
                      >
                        {srv.enabled ? "Nonaktifkan Server" : "Aktifkan Server"}
                      </Button>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busyId !== null}
                      onClick={async () => {
                        setBusyId(`revoke-${srv.id}`);
                        await revokeMcpServerAction(srv.id, false);
                        setBusyId(null);
                        router.refresh();
                      }}
                      className="min-h-9 gap-1 text-muted-foreground"
                    >
                      <Unplug className="size-3.5" />
                      Putus
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busyId !== null}
                      onClick={async () => {
                        setBusyId(`del-${srv.id}`);
                        await revokeMcpServerAction(srv.id, true);
                        setBusyId(null);
                        router.refresh();
                      }}
                      className="min-h-9 gap-1 text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                      Hapus
                    </Button>
                  </div>
                </div>

                {srvTools.length > 0 && (
                  <div className="divide-y divide-border rounded-lg border border-border bg-background/50">
                    {srvTools.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-3 px-3 py-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="truncate font-mono text-xs font-medium text-foreground">
                            {t.namespacedToolId}
                          </p>
                          <p className="line-clamp-2 text-[11px] text-muted-foreground">
                            {t.description || "Tanpa deskripsi"} · Risiko: {t.riskClassification}
                          </p>
                        </div>
                        {t.riskClassification === "unknown_risk" ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                            <AlertTriangle className="size-3" />
                            Diblokir
                          </span>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant={t.enabled ? "secondary" : "outline"}
                            disabled={busyId !== null}
                            onClick={async () => {
                              setBusyId(`tool-${t.id}`);
                              const res = await toggleMcpToolAuthorizationAction(
                                t.id,
                                !t.enabled
                              );
                              setBusyId(null);
                              if (!res.ok) {
                                setFeedback({ tone: "error", text: res.error });
                              }
                              router.refresh();
                            }}
                            className="min-h-8 shrink-0 gap-1 text-xs"
                          >
                            <ShieldCheck className="size-3" />
                            {t.enabled ? "Aktif" : "Izinkan"}
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
