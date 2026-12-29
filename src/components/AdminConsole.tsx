"use client";

import { useEffect, useState } from "react";
import { Ban, CheckCircle2, Eye, ShieldAlert, ShieldCheck, ShieldX, UserCheck } from "lucide-react";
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

export default function AdminConsole() {
  const [tab, setTab] = useState<"reports" | "users">("reports");
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "pending_verification" | "creator" | "escort" | "companion" | "banned">("all");
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [evidenceUrl, setEvidenceUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadOverview() {
    const response = await fetch("/api/admin/overview", { cache: "no-store" });
    const result = (await response.json()) as {
      reports?: AdminReport[];
      users?: AdminUser[];
      error?: string;
    };
    if (!response.ok) throw new Error(result.error ?? "Admin overview could not be loaded.");
    setReports(result.reports ?? []);
    setUsers(result.users ?? []);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/admin/overview", { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as {
          reports?: AdminReport[];
          users?: AdminUser[];
          error?: string;
        };
        if (!response.ok) throw new Error(result.error ?? "Admin overview could not be loaded.");
        if (active) {
          setReports(result.reports ?? []);
          setUsers(result.users ?? []);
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
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Test data could not be loaded.");
      await loadOverview();
      setNotice("Sample companions, creators, pending verification, report, and test chats loaded.");
    } catch (seedError) {
      setError(seedError instanceof Error ? seedError.message : "Test data could not be loaded.");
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

  return (
    <div className="admin-console">
      <div className="admin-stats">
        <div className="admin-stat-card">
          <span>Open reports</span>
          <strong>{openCount}</strong>
        </div>
        <div className="admin-stat-card">
          <span>Pending verification</span>
          <strong>{pendingVerificationCount}</strong>
        </div>
        <div className="admin-stat-card">
          <span>Banned accounts</span>
          <strong>{bannedCount}</strong>
        </div>
      </div>

      <div className="admin-tabs" role="tablist">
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

      {tab === "reports" ? (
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
    </div>
  );
}
