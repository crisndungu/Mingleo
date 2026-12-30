"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Ban, BarChart3, CheckCircle2, Eye, Film, MessageSquare, ShieldAlert, ShieldCheck, ShieldX, Trash2, UserCheck, Wallet } from "lucide-react";
import VerifiedBadge from "@/components/VerifiedBadge";

type AdminReport = {
  id: number;
  reason: string;
  details: string;
  status: string;
  adminNote: string;
  conversationId: number | null;
  hasEvidence: number;
  createdAt: string;
  reviewedAt: string | null;
  reporterId: number;
  reporterName: string;
  reporterEmail: string;
  reportedUserId: number;
  reportedUserName: string;
  reportedUserEmail: string;
  reportedUserRole: string;
  reportedUserBannedAt: string | null;
};

type AdminUser = {
  id: number;
  displayName: string;
  email: string;
  country: string;
  role: string;
  membershipActive: number;
  isAdmin: number;
  bannedAt: string | null;
  bannedReason: string | null;
  createdAt: string;
  creatorEnabled: number;
  escortEnabled: number;
  verificationStatus: string;
  hasProfilePhoto: number;
  postCount: number;
  reportCount: number;
};

type AdminContentItem = {
  id: number;
  creatorId: number;
  creatorName: string;
  creatorEmail: string;
  title: string;
  caption: string;
  mediaType: "image" | "video";
  isViewOnce: number;
  priceKes: number;
  createdAt: string;
};

type CreatorLedgerRow = {
  userId: number;
  displayName: string;
  email: string;
  country: string;
  role: string;
  creatorEnabled: number;
  escortEnabled: number;
  verificationStatus: string;
  postCount: number;
  unlockCount: number;
  creatorPendingKes: number;
  creatorPaidKes: number;
  companionPendingUsd: number;
  companionPaidUsd: number;
  payoutMethod: string | null;
};

type AdminFinance = {
  grossRevenueKes: number;
  grossRevenueUsd: number;
  creatorEarnedPendingKes: number;
  creatorEarnedPaidKes: number;
  companionEarnedPendingUsd: number;
  companionEarnedPaidUsd: number;
  totalSuccessfulPayments: number;
  revenueByPurpose: { purpose: string; count: number; amountKes: number; amountUsd: number }[];
  dailySeries: { date: string; revenueKes: number; creatorEarningsKes: number; paymentsCount: number }[];
};

const emptyFinance: AdminFinance = {
  grossRevenueKes: 0,
  grossRevenueUsd: 0,
  creatorEarnedPendingKes: 0,
  creatorEarnedPaidKes: 0,
  companionEarnedPendingUsd: 0,
  companionEarnedPaidUsd: 0,
  totalSuccessfulPayments: 0,
  revenueByPurpose: [],
  dailySeries: [],
};

const purposeLabels: Record<string, string> = {
  creator_content: "Creator Content Unlocks",
  escort_unlock: "Escort Contact Unlocks",
  escort_signup: "Escort Verification Fees",
  companion_membership: "Companion Memberships",
  conversation: "Paid Conversations",
};

async function parseJsonSafe<T>(response: Response): Promise<T> {
  const raw = await response.text();
  if (!raw.trim()) return {} as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return {} as T;
  }
}

type AdminConversation = {
  id: number;
  kind: string;
  status: string;
  adminWarning: string | null;
  adminWarnedAt: string | null;
  createdAt: string;
  memberId: number;
  memberName: string;
  memberEmail: string;
  companionId: number;
  companionName: string;
  companionEmail: string;
  messageCount: number;
  imageCount: number;
  reportCount: number;
};

type AdminChatMessage = {
  id: number;
  senderId: number;
  senderName: string;
  body: string;
  imageKey: string | null;
  replyToSnippet: string | null;
  createdAt: string;
};

export default function AdminConsole() {
  const [tab, setTab] = useState<"finance" | "reports" | "users" | "content" | "chats">("finance");
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [content, setContent] = useState<AdminContentItem[]>([]);
  const [conversations, setConversations] = useState<AdminConversation[]>([]);
  const [creatorLedger, setCreatorLedger] = useState<CreatorLedgerRow[]>([]);
  const [finance, setFinance] = useState<AdminFinance>(emptyFinance);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "pending_verification" | "creator" | "escort" | "companion" | "banned">("all");
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [evidenceUrl, setEvidenceUrl] = useState<string | null>(null);
  const [mediaPreview, setMediaPreview] = useState<{ url: string; mediaType: "image" | "video"; title: string } | null>(null);
  const [inspectedChat, setInspectedChat] = useState<{ conversation: AdminConversation; messages: AdminChatMessage[] } | null>(null);
  const [warningDraft, setWarningDraft] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadOverview() {
    const response = await fetch("/api/admin/overview", { cache: "no-store" });
    const result = await parseJsonSafe<{
      reports?: AdminReport[];
      users?: AdminUser[];
      content?: AdminContentItem[];
      conversations?: AdminConversation[];
      creatorLedger?: CreatorLedgerRow[];
      finance?: AdminFinance;
      error?: string;
    }>(response);
    if (!response.ok) throw new Error(result.error ?? `Admin overview could not be loaded (HTTP ${response.status}).`);
    setReports(result.reports ?? []);
    setUsers(result.users ?? []);
    setContent(result.content ?? []);
    setConversations(result.conversations ?? []);
    setCreatorLedger(result.creatorLedger ?? []);
    setFinance(result.finance ?? emptyFinance);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/admin/overview", { cache: "no-store" })
      .then(async (response) => {
        const result = await parseJsonSafe<{
          reports?: AdminReport[];
          users?: AdminUser[];
          content?: AdminContentItem[];
          conversations?: AdminConversation[];
          creatorLedger?: CreatorLedgerRow[];
          finance?: AdminFinance;
          error?: string;
        }>(response);
        if (!response.ok) throw new Error(result.error ?? `Admin overview could not be loaded (HTTP ${response.status}).`);
        if (active) {
          setReports(result.reports ?? []);
          setUsers(result.users ?? []);
          setContent(result.content ?? []);
          setConversations(result.conversations ?? []);
          setCreatorLedger(result.creatorLedger ?? []);
          setFinance(result.finance ?? emptyFinance);
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Admin overview could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleReportAction(reportId: number, status: "dismissed" | "action_taken", banUser: boolean) {
    setError("");
    setNotice("");
    setBusyKey(`report-${reportId}`);
    try {
      const response = await fetch(`/api/admin/reports/${reportId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, banUser }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Report could not be updated.");
      await loadOverview();
      setNotice(banUser ? "User banned and report closed." : "Report updated.");
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Action failed.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleBanToggle(target: AdminUser) {
    setError("");
    setNotice("");
    setBusyKey(`user-${target.id}`);
    try {
      const action = target.bannedAt ? "unban" : "ban";
      const response = await fetch(`/api/admin/users/${target.id}/ban`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reason: action === "ban" ? "Suspended by administrator" : undefined,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "User status could not be updated.");
      await loadOverview();
      setNotice(action === "ban" ? `${target.displayName} has been banned.` : `${target.displayName} has been unbanned.`);
    } catch (banError) {
      setError(banError instanceof Error ? banError.message : "User status could not be updated.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleVerify(target: AdminUser, status: "verified" | "rejected") {
    setError("");
    setNotice("");
    setBusyKey(`verify-${target.id}`);
    try {
      const response = await fetch(`/api/admin/users/${target.id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Verification could not be updated.");
      await loadOverview();
      setNotice(
        status === "verified"
          ? `${target.displayName} is now verified with an orange tick.`
          : `${target.displayName} verification was rejected/revoked.`,
      );
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : "Verification could not be updated.");
    } finally {
      setBusyKey(null);
    }
  }

  async function seedDemoData() {
    setError("");
    setNotice("");
    setBusyKey("seed");
    try {
      const response = await fetch("/api/demo/seed", { method: "POST" });
      const result = await parseJsonSafe<{ error?: string }>(response);
      if (!response.ok) throw new Error(result.error ?? `Test data could not be loaded (HTTP ${response.status}).`);
      await loadOverview();
      setNotice("Sample companions, creators, pending verification, report, and test chats loaded.");
    } catch (seedError) {
      setError(seedError instanceof Error ? seedError.message : "Test data could not be loaded.");
    } finally {
      setBusyKey(null);
    }
  }

  async function deleteContentItem(contentId: number) {
    setError("");
    setNotice("");
    setBusyKey(`content-${contentId}`);
    try {
      const response = await fetch(`/api/admin/content/${contentId}`, { method: "DELETE" });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Post could not be removed.");
      await loadOverview();
      setNotice("Post removed.");
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Post could not be removed.");
    } finally {
      setBusyKey(null);
    }
  }

  async function openConversationInspector(conv: AdminConversation) {
    setError("");
    setBusyKey(`chat-${conv.id}`);
    try {
      const response = await fetch(`/api/admin/conversations/${conv.id}`, { cache: "no-store" });
      const result = (await response.json()) as { messages?: AdminChatMessage[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Inbox could not be loaded.");
      setInspectedChat({ conversation: conv, messages: result.messages ?? [] });
      setWarningDraft(conv.adminWarning ?? "");
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Inbox could not be loaded.");
    } finally {
      setBusyKey(null);
    }
  }

  async function sendConversationWarning(conversationId: number, warningText: string) {
    setError("");
    setNotice("");
    setBusyKey(`warn-${conversationId}`);
    try {
      const response = await fetch(`/api/admin/conversations/${conversationId}/warn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ warning: warningText }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Warning could not be saved.");
      await loadOverview();
      setInspectedChat((prev) =>
        prev && prev.conversation.id === conversationId
          ? { ...prev, conversation: { ...prev.conversation, adminWarning: warningText || null } }
          : prev,
      );
      setNotice(warningText ? "Warning sent to this inbox." : "Warning cleared.");
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Warning could not be saved.");
    } finally {
      setBusyKey(null);
    }
  }

  if (loading) return <p className="loading-note">Loading moderation console…</p>;

  const openCount = reports.filter((report) => report.status === "open").length;
  const pendingVerificationCount = users.filter((item) => item.verificationStatus === "pending").length;
  const bannedCount = users.filter((item) => Boolean(item.bannedAt)).length;

  const filteredUsers = users.filter((item) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.displayName.toLowerCase().includes(q) ||
      item.email.toLowerCase().includes(q) ||
      item.country.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (roleFilter === "pending_verification") return item.verificationStatus === "pending";
    if (roleFilter === "creator") return item.creatorEnabled === 1;
    if (roleFilter === "escort") return item.escortEnabled === 1;
    if (roleFilter === "companion") return item.role === "companion";
    if (roleFilter === "banned") return Boolean(item.bannedAt);
    return true;
  });

  const maxDailyVal = Math.max(
    100,
    ...finance.dailySeries.map((d) => Math.max(d.revenueKes, d.creatorEarningsKes)),
  );
  const maxStreamKes = Math.max(1, ...finance.revenueByPurpose.map((s) => s.amountKes + s.amountUsd * 130));

  return (
    <div className="admin-console">
      <div className="admin-stats admin-stats-4">
        <div className="admin-stat-card">
          <span>Gross revenue</span>
          <strong>KES {finance.grossRevenueKes.toLocaleString()}</strong>
          <small>USD ${finance.grossRevenueUsd.toLocaleString()} · {finance.totalSuccessfulPayments} txns</small>
        </div>
        <div className="admin-stat-card">
          <span>Pending payouts due</span>
          <strong>KES {finance.creatorEarnedPendingKes.toLocaleString()}</strong>
          <small>USD ${finance.companionEarnedPendingUsd.toLocaleString()} companion pending</small>
        </div>
        <div className="admin-stat-card">
          <span>Total paid out</span>
          <strong>KES {finance.creatorEarnedPaidKes.toLocaleString()}</strong>
          <small>USD ${finance.companionEarnedPaidUsd.toLocaleString()} companion paid</small>
        </div>
        <div className="admin-stat-card">
          <span>Moderation queue</span>
          <strong>{openCount} open / {pendingVerificationCount} verify</strong>
          <small>{bannedCount} banned · {content.length} posts</small>
        </div>
      </div>

      <div className="admin-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "finance"}
          className={`admin-tab ${tab === "finance" ? "is-active" : ""}`}
          onClick={() => setTab("finance")}
        >
          <BarChart3 size={14} /> Overview & Finance
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "reports"}
          className={`admin-tab ${tab === "reports" ? "is-active" : ""}`}
          onClick={() => setTab("reports")}
        >
          <ShieldAlert size={14} /> Reports ({reports.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "users"}
          className={`admin-tab ${tab === "users" ? "is-active" : ""}`}
          onClick={() => setTab("users")}
        >
          <Ban size={14} /> Users, Creators & Escorts ({users.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "content"}
          className={`admin-tab ${tab === "content" ? "is-active" : ""}`}
          onClick={() => setTab("content")}
        >
          <Film size={14} /> Content & Media ({content.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "chats"}
          className={`admin-tab ${tab === "chats" ? "is-active" : ""}`}
          onClick={() => setTab("chats")}
        >
          <MessageSquare size={14} /> Inboxes & Warnings ({conversations.length})
        </button>
        <button
          type="button"
          className="profile-chip-btn"
          style={{ marginLeft: "auto" }}
          disabled={busyKey === "seed"}
          onClick={() => void seedDemoData()}
        >
          {busyKey === "seed" ? "Loading…" : "Load sample test data"}
        </button>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="payout-message" role="status">{notice}</p>}

      {tab === "finance" ? (
        <div className="admin-finance-grid">
          <section className="admin-panel-card">
            <div className="admin-panel-head">
              <div>
                <div className="product-kicker">14-DAY PERFORMANCE</div>
                <h3>Revenue vs. Creator Earnings (KES)</h3>
              </div>
              <div className="admin-chart-legend">
                <span><i style={{ background: "#234232" }} /> Gross revenue</span>
                <span><i style={{ background: "#d45d4a" }} /> Creator earned</span>
              </div>
            </div>
            <div className="admin-chart-wrap">
              <svg viewBox="0 0 640 190" className="admin-svg-chart" role="img" aria-label="14-day revenue and creator earnings chart">
                {[0.25, 0.5, 0.75, 1].map((step) => (
                  <line
                    key={step}
                    x1="12"
                    x2="628"
                    y1={155 - step * 130}
                    y2={155 - step * 130}
                    stroke="#ece6da"
                    strokeDasharray="3 3"
                  />
                ))}
                {finance.dailySeries.map((day, idx) => {
                  const slotW = 616 / Math.max(1, finance.dailySeries.length);
                  const x = 12 + idx * slotW;
                  const revH = Math.max(2, (day.revenueKes / maxDailyVal) * 130);
                  const earnH = Math.max(2, (day.creatorEarningsKes / maxDailyVal) * 130);
                  return (
                    <g key={day.date}>
                      <rect
                        x={x + 6}
                        y={155 - revH}
                        width={12}
                        height={revH}
                        rx={3}
                        fill="#234232"
                      >
                        <title>{`${day.date}: Gross KES ${day.revenueKes.toLocaleString()} (${day.paymentsCount} txns)`}</title>
                      </rect>
                      <rect
                        x={x + 20}
                        y={155 - earnH}
                        width={12}
                        height={earnH}
                        rx={3}
                        fill="#d45d4a"
                      >
                        <title>{`${day.date}: Creator Earned KES ${day.creatorEarningsKes.toLocaleString()}`}</title>
                      </rect>
                      <text x={x + 19} y={174} textAnchor="middle" fontSize="9.5" fill="#737469">
                        {day.date.slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          <section className="admin-panel-card">
            <div className="product-kicker">REVENUE MIX</div>
            <h3>Income by stream</h3>
            {finance.revenueByPurpose.length === 0 ? (
              <p className="loading-note">No verified transactions recorded yet.</p>
            ) : (
              <div className="admin-streams-list">
                {finance.revenueByPurpose.map((stream) => {
                  const equiv = stream.amountKes + stream.amountUsd * 130;
                  const pct = Math.max(4, Math.round((equiv / maxStreamKes) * 100));
                  return (
                    <div key={stream.purpose} className="admin-stream-row">
                      <div className="admin-stream-meta">
                        <strong>{purposeLabels[stream.purpose] ?? stream.purpose}</strong>
                        <span>
                          {stream.amountKes > 0 ? `KES ${stream.amountKes.toLocaleString()}` : ""}
                          {stream.amountKes > 0 && stream.amountUsd > 0 ? " · " : ""}
                          {stream.amountUsd > 0 ? `$${stream.amountUsd.toLocaleString()}` : ""}
                          {` (${stream.count})`}
                        </span>
                      </div>
                      <div className="admin-stream-track">
                        <div className="admin-stream-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="admin-panel-card admin-panel-full">
            <div className="admin-panel-head">
              <div>
                <div className="product-kicker"><Wallet size={12} /> CREATOR & COMPANION PAYOUT LEDGER</div>
                <h3>Money earned & pending payouts</h3>
              </div>
              <span className="studio-meta">{creatorLedger.length} earning accounts</span>
            </div>
            {creatorLedger.length === 0 ? (
              <div className="empty-state">No creator or companion earnings recorded yet.</div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>Role</th>
                      <th>Posts / Unlocks</th>
                      <th>Pending Payout</th>
                      <th>Paid Out</th>
                      <th>Payout Method</th>
                    </tr>
                  </thead>
                  <tbody>
                    {creatorLedger.map((row) => (
                      <tr key={row.userId}>
                        <td>
                          <strong>{row.displayName}</strong>
                          <div className="studio-meta">{row.email} · {row.country}</div>
                        </td>
                        <td>
                          <div className="studio-badges">
                            {row.creatorEnabled === 1 && <span className="profile-badge">Creator</span>}
                            {row.escortEnabled === 1 && <span className="profile-badge">Escort</span>}
                            {row.role === "companion" && <span className="profile-badge profile-badge-muted">Companion</span>}
                            {row.verificationStatus === "verified" && <VerifiedBadge />}
                          </div>
                        </td>
                        <td>{row.postCount} posts · {row.unlockCount} unlocks</td>
                        <td>
                          <strong>KES {Number(row.creatorPendingKes).toLocaleString()}</strong>
                          {Number(row.companionPendingUsd) > 0 && (
                            <div className="studio-meta">USD ${Number(row.companionPendingUsd).toLocaleString()}</div>
                          )}
                        </td>
                        <td>
                          KES {Number(row.creatorPaidKes).toLocaleString()}
                          {Number(row.companionPaidUsd) > 0 && (
                            <div className="studio-meta">USD ${Number(row.companionPaidUsd).toLocaleString()}</div>
                          )}
                        </td>
                        <td>
                          <span className={`profile-badge ${row.payoutMethod ? "" : "profile-badge-warn"}`}>
                            {row.payoutMethod ?? "Not configured"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : tab === "reports" ? (
        reports.length === 0 ? (
          <div className="empty-state">No user reports have been submitted yet.</div>
        ) : (
          <div className="admin-list">
            {reports.map((report) => (
              <article className="admin-card" key={report.id}>
                <div className="admin-card-top">
                  <div className="studio-badges">
                    <span className={`profile-badge ${report.status === "open" ? "profile-badge-warn" : "profile-badge-muted"}`}>
                      {report.status.replace("_", " ")}
                    </span>
                    <span className="profile-badge">{report.reason}</span>
                    {report.reportedUserBannedAt && (
                      <span className="profile-badge profile-badge-danger">Banned</span>
                    )}
                  </div>
                  <span className="studio-meta">Report #{report.id} · {report.createdAt}</span>
                </div>
                <p className="admin-report-parties">
                  <strong>Reported:</strong> {report.reportedUserName} ({report.reportedUserEmail}) ·{" "}
                  <strong>Reporter:</strong> {report.reporterName} ({report.reporterEmail})
                </p>
                <p className="admin-report-details">{report.details}</p>
                <div className="studio-card-actions">
                  {report.hasEvidence === 1 && (
                    <button
                      type="button"
                      className="profile-chip-btn"
                      onClick={() => setEvidenceUrl(`/api/admin/reports/${report.id}/evidence`)}
                    >
                      <Eye size={13} /> View screenshot proof
                    </button>
                  )}
                  {report.status === "open" && (
                    <>
                      <button
                        type="button"
                        className="profile-chip-btn"
                        disabled={busyKey === `report-${report.id}`}
                        onClick={() => void handleReportAction(report.id, "dismissed", false)}
                      >
                        <CheckCircle2 size={13} /> Dismiss
                      </button>
                      {!report.reportedUserBannedAt && (
                        <button
                          type="button"
                          className="profile-chip-btn profile-chip-danger-solid"
                          disabled={busyKey === `report-${report.id}`}
                          onClick={() => void handleReportAction(report.id, "action_taken", true)}
                        >
                          <Ban size={13} /> Ban reported user
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )
      ) : tab === "content" ? (
        content.length === 0 ? (
          <div className="empty-state">No creator photos or videos have been posted yet.</div>
        ) : (
          <div className="admin-list">
            {content.map((post) => (
              <article className="admin-card" key={post.id}>
                <div className="admin-card-top">
                  <div className="studio-badges">
                    <span className="profile-badge">{post.mediaType === "video" ? "Video" : "Photo"}</span>
                    {post.isViewOnce === 1 && <span className="profile-badge profile-badge-warn">View once</span>}
                    <span className="profile-badge profile-badge-muted">KES {post.priceKes}</span>
                  </div>
                  <span className="studio-meta">Post #{post.id} · {post.createdAt}</span>
                </div>
                <p className="admin-report-parties">
                  <strong>{post.title}</strong> by {post.creatorName} ({post.creatorEmail})
                </p>
                {post.caption && <p className="admin-report-details">{post.caption}</p>}
                <div className="studio-card-actions">
                  <button
                    type="button"
                    className="profile-chip-btn"
                    onClick={() =>
                      setMediaPreview({
                        url: `/api/admin/content/${post.id}`,
                        mediaType: post.mediaType,
                        title: `${post.title} — ${post.creatorName}`,
                      })
                    }
                  >
                    <Eye size={13} /> Inspect {post.mediaType}
                  </button>
                  <button
                    type="button"
                    className="profile-chip-btn profile-chip-danger"
                    disabled={busyKey === `content-${post.id}`}
                    onClick={() => void deleteContentItem(post.id)}
                  >
                    <Trash2 size={13} /> Remove post
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : tab === "chats" ? (
        conversations.length === 0 ? (
          <div className="empty-state">No conversations exist yet.</div>
        ) : (
          <div className="admin-list">
            {conversations.map((conv) => (
              <article className="admin-card" key={conv.id}>
                <div className="admin-card-top">
                  <div className="studio-badges">
                    <span className="profile-badge">{conv.kind}</span>
                    <span className="profile-badge profile-badge-muted">{conv.status}</span>
                    {conv.adminWarning && <span className="profile-badge profile-badge-danger">Warned</span>}
                    {conv.reportCount > 0 && (
                      <span className="profile-badge profile-badge-warn">{conv.reportCount} report{conv.reportCount === 1 ? "" : "s"}</span>
                    )}
                  </div>
                  <span className="studio-meta">
                    Chat #{conv.id} · {conv.messageCount} msgs · {conv.imageCount} photos
                  </span>
                </div>
                <p className="admin-report-parties">
                  <strong>{conv.memberName}</strong> ({conv.memberEmail}) ↔{" "}
                  <strong>{conv.companionName}</strong> ({conv.companionEmail})
                </p>
                {conv.adminWarning && (
                  <p className="form-error">Active warning: {conv.adminWarning}</p>
                )}
                <div className="studio-card-actions">
                  <button
                    type="button"
                    className="profile-chip-btn"
                    disabled={busyKey === `chat-${conv.id}`}
                    onClick={() => void openConversationInspector(conv)}
                  >
                    <Eye size={13} /> Open inbox & warn
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        <div className="admin-users-panel">
          <div className="admin-filters">
            <input
              type="search"
              placeholder="Search by name, email, or country…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <select
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value as typeof roleFilter)}
              aria-label="Filter users"
            >
              <option value="all">All accounts</option>
              <option value="pending_verification">Pending verification ({pendingVerificationCount})</option>
              <option value="creator">Creators</option>
              <option value="escort">Escorts</option>
              <option value="companion">Companions</option>
              <option value="banned">Banned only</option>
            </select>
          </div>
          {filteredUsers.length === 0 ? (
            <div className="empty-state">No accounts match this filter.</div>
          ) : (
            <div className="admin-list">
              {filteredUsers.map((item) => (
                <article className="admin-card" key={item.id}>
                  <div className="admin-card-top">
                    <div className="person-name-line">
                      <strong>{item.displayName}</strong>
                      {item.verificationStatus === "verified" && <VerifiedBadge />}
                      {item.isAdmin === 1 && <span className="profile-badge">Admin</span>}
                      {item.bannedAt && <span className="profile-badge profile-badge-danger">Banned</span>}
                    </div>
                    <span className="studio-meta">{item.country} · Joined {item.createdAt}</span>
                  </div>
                  <p className="admin-report-parties">
                    {item.email} · Role: <strong>{item.role}</strong>
                    {item.creatorEnabled === 1 ? " · Creator" : ""}
                    {item.escortEnabled === 1 ? " · Escort" : ""}
                    {" · "}{item.postCount} post{item.postCount === 1 ? "" : "s"}
                    {" · "}{item.reportCount} report{item.reportCount === 1 ? "" : "s"}
                  </p>
                  {item.bannedReason && (
                    <p className="form-error">Suspension note: {item.bannedReason}</p>
                  )}
                  <div className="studio-card-actions">
                    {item.hasProfilePhoto === 1 && (
                      <button
                        type="button"
                        className="profile-chip-btn"
                        onClick={() => setEvidenceUrl(`/api/admin/users/${item.id}/verification-photo`)}
                      >
                        <Eye size={13} /> View verification photo
                      </button>
                    )}
                    {item.verificationStatus !== "verified" ? (
                      <button
                        type="button"
                        className="profile-chip-btn"
                        disabled={busyKey === `verify-${item.id}`}
                        onClick={() => void handleVerify(item, "verified")}
                      >
                        <ShieldCheck size={13} /> Approve (orange tick)
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="profile-chip-btn"
                        disabled={busyKey === `verify-${item.id}`}
                        onClick={() => void handleVerify(item, "rejected")}
                      >
                        <ShieldX size={13} /> Revoke tick
                      </button>
                    )}
                    {item.verificationStatus === "pending" && (
                      <button
                        type="button"
                        className="profile-chip-btn profile-chip-danger"
                        disabled={busyKey === `verify-${item.id}`}
                        onClick={() => void handleVerify(item, "rejected")}
                      >
                        <ShieldX size={13} /> Reject
                      </button>
                    )}
                    {item.isAdmin !== 1 && (
                      <button
                        type="button"
                        className={`profile-chip-btn ${item.bannedAt ? "" : "profile-chip-danger"}`}
                        disabled={busyKey === `user-${item.id}`}
                        onClick={() => void handleBanToggle(item)}
                      >
                        {item.bannedAt ? (
                          <><UserCheck size={13} /> Unban account</>
                        ) : (
                          <><Ban size={13} /> Ban account</>
                        )}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {evidenceUrl && (
        <div
          className="creator-viewer"
          role="dialog"
          aria-modal="true"
          aria-label="Report screenshot evidence"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setEvidenceUrl(null); }}
        >
          <div className="creator-viewer-panel">
            <button className="creator-viewer-close" onClick={() => setEvidenceUrl(null)}>Close</button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={evidenceUrl} alt="Submitted report screenshot proof" />
          </div>
        </div>
      )}

      {mediaPreview && (
        <div
          className="creator-viewer"
          role="dialog"
          aria-modal="true"
          aria-label={mediaPreview.title}
          onMouseDown={(event) => { if (event.target === event.currentTarget) setMediaPreview(null); }}
        >
          <div className="creator-viewer-panel">
            <button className="creator-viewer-close" onClick={() => setMediaPreview(null)}>Close</button>
            {mediaPreview.mediaType === "video" ? (
              <video src={mediaPreview.url} controls autoPlay playsInline style={{ maxWidth: "100%", maxHeight: "75vh" }} />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={mediaPreview.url} alt={mediaPreview.title} />
            )}
          </div>
        </div>
      )}

      {inspectedChat && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setInspectedChat(null); }}
        >
          <div className="modal-panel" style={{ maxWidth: 640, maxHeight: "85vh", display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0 }}>
                {inspectedChat.conversation.memberName} ↔ {inspectedChat.conversation.companionName}
              </h2>
              <button type="button" className="profile-chip-btn" onClick={() => setInspectedChat(null)}>Close</button>
            </div>
            <div style={{ overflowY: "auto", maxHeight: "42vh", display: "flex", flexDirection: "column", gap: 8, padding: 10, border: "1px solid #e6e0d5", background: "#fffdf8" }}>
              {inspectedChat.messages.length === 0 ? (
                <p style={{ margin: 0, color: "#74746a" }}>No messages in this conversation yet.</p>
              ) : (
                inspectedChat.messages.map((msg) => (
                  <div key={msg.id} style={{ padding: "8px 10px", background: "#f4f0e8", borderRadius: 6, fontSize: 12.5 }}>
                    <div style={{ fontWeight: 700, fontSize: 11, color: "#54574e", marginBottom: 3 }}>
                      {msg.senderName} · {msg.createdAt}
                    </div>
                    {msg.imageKey && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={`/api/messages/${msg.id}/image`}
                        alt="Chat attachment"
                        style={{ maxWidth: 220, maxHeight: 180, borderRadius: 6, marginBottom: 4, display: "block" }}
                      />
                    )}
                    {msg.body && <div>{msg.body}</div>}
                  </div>
                ))
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label style={{ fontSize: 12, fontWeight: 600 }}>
                Admin moderation warning (shown in both participants’ inbox)
                <input
                  type="text"
                  maxLength={300}
                  placeholder="e.g. Do not share off-platform contact details or phone numbers."
                  value={warningDraft}
                  onChange={(event) => setWarningDraft(event.target.value)}
                  style={{ width: "100%", marginTop: 4, padding: "8px 10px", border: "1px solid #ded9cf" }}
                />
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="profile-chip-btn profile-chip-danger-solid"
                  disabled={busyKey === `warn-${inspectedChat.conversation.id}`}
                  onClick={() => void sendConversationWarning(inspectedChat.conversation.id, warningDraft)}
                >
                  <AlertTriangle size={13} /> {warningDraft.trim() ? "Send / update warning" : "Clear warning"}
                </button>
                {inspectedChat.conversation.adminWarning && (
                  <button
                    type="button"
                    className="profile-chip-btn"
                    disabled={busyKey === `warn-${inspectedChat.conversation.id}`}
                    onClick={() => {
                      setWarningDraft("");
                      void sendConversationWarning(inspectedChat.conversation.id, "");
                    }}
                  >
                    Clear warning
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
