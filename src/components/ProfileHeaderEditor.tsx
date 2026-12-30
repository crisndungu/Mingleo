"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, Camera, Check, ExternalLink, Pencil, Trash2, X } from "lucide-react";
import VerifiedBadge from "@/components/VerifiedBadge";

type InitialAccount = {
  id: number;
  displayName: string;
  email: string;
  country: string;
  role: "member" | "companion";
  gender: string;
  bio: string;
  interests: string;
  ageConfirmed: boolean;
  membershipActive: boolean;
  hasAvatar: boolean;
  avatarKey: string | null;
  creatorPublic: boolean;
  smileVerified: boolean;
};

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function ProfileHeaderEditor({
  initial,
}: {
  initial: InitialAccount;
}) {
  const [account, setAccount] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [saving, setSaving] = useState(false);
  const [avatarBust, setAvatarBust] = useState(() => initial.avatarKey ?? "0");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setNotice("");
    setUploading(true);
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch("/api/profile/avatar", { method: "POST", body: form });
      const result = (await response.json()) as { avatarKey?: string; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Photo could not be uploaded.");
      setAccount((prev) => ({ ...prev, hasAvatar: true, avatarKey: result.avatarKey ?? null }));
      setAvatarBust(result.avatarKey ?? String(Date.now()));
      setConfirmRemove(false);
      setNotice("Profile photo updated.");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Photo could not be uploaded.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleRemoveAvatar() {
    setError("");
    setNotice("");
    setUploading(true);
    try {
      const response = await fetch("/api/profile/avatar", { method: "DELETE" });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Photo could not be removed.");
      setAccount((prev) => ({ ...prev, hasAvatar: false, avatarKey: null }));
      setConfirmRemove(false);
      setNotice("Profile photo removed.");
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Photo could not be removed.");
    } finally {
      setUploading(false);
    }
  }

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/profile/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: form.get("displayName"),
          gender: form.get("gender"),
          bio: form.get("bio"),
          interests: form.get("interests"),
        }),
      });
      const result = (await response.json()) as {
        account?: { displayName: string; gender: string; bio: string; interests: string };
        error?: string;
      };
      if (!response.ok || !result.account) {
        throw new Error(result.error ?? "Profile details could not be saved.");
      }
      setAccount((prev) => ({
        ...prev,
        displayName: result.account!.displayName,
        gender: result.account!.gender,
        bio: result.account!.bio,
        interests: result.account!.interests,
      }));
      setEditing(false);
      setNotice("Profile details saved.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Profile details could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const interestsList = account.interests
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  return (
    <section className="profile-hero-card">
      <div className="profile-hero-top">
        <div className="profile-avatar-block">
          <div className="profile-avatar-frame">
            {account.hasAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/users/${account.id}/avatar?v=${encodeURIComponent(avatarBust)}`}
                alt={`${account.displayName} profile photo`}
                className="profile-avatar-img"
              />
            ) : (
              <span className="profile-avatar-fallback">{getInitials(account.displayName)}</span>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(event) => void handleAvatarChange(event)}
          />
          <div className="profile-avatar-actions">
            <button
              type="button"
              className="profile-chip-btn"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera size={13} /> {uploading ? "Working…" : account.hasAvatar ? "Change photo" : "Add photo"}
            </button>
            {account.hasAvatar && !confirmRemove && (
              <button
                type="button"
                className="profile-chip-btn profile-chip-danger"
                disabled={uploading}
                onClick={() => setConfirmRemove(true)}
              >
                <Trash2 size={13} /> Remove
              </button>
            )}
            {account.hasAvatar && confirmRemove && (
              <div className="inline-confirm">
                <button
                  type="button"
                  className="profile-chip-btn profile-chip-danger-solid"
                  disabled={uploading}
                  onClick={() => void handleRemoveAvatar()}
                >
                  Confirm remove
                </button>
                <button
                  type="button"
                  className="profile-chip-btn"
                  disabled={uploading}
                  onClick={() => setConfirmRemove(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="profile-hero-info">
          <div className="profile-role-badges">
            <span className="profile-badge">{account.role === "companion" ? "Companion" : "Member"}</span>
            <span className="profile-badge profile-badge-muted">{account.country}</span>
            {account.role === "companion" && (
              <span className={`profile-badge ${account.membershipActive ? "profile-badge-ok" : "profile-badge-warn"}`}>
                {account.membershipActive ? "Active membership" : "Membership inactive"}
              </span>
            )}
          </div>
          <div className="person-name-line">
            <h2>{account.displayName}</h2>
            {account.smileVerified && <VerifiedBadge showLabel label="Smile ID verified" />}
          </div>
          <p className="profile-hero-email">{account.email}</p>
          <p className="profile-hero-bio">{account.bio || "Add a short bio so people know what makes you great company."}</p>
          {interestsList.length > 0 && (
            <div className="interest-list">
              {interestsList.map((item) => <span key={item}>{item}</span>)}
            </div>
          )}
          <div className="profile-hero-links">
            <button
              type="button"
              className="button button-small button-dark"
              onClick={() => { setError(""); setNotice(""); setEditing((prev) => !prev); }}
            >
              {editing ? <><X size={13} /> Close editor</> : <><Pencil size={13} /> Edit profile</>}
            </button>
            <Link href="/dashboard" className="profile-quick-link">
              My space <ArrowUpRight size={13} />
            </Link>
            <Link href="/inbox" className="profile-quick-link">
              Inbox <ArrowUpRight size={13} />
            </Link>
            {account.creatorPublic && (
              <Link href={`/creators/${account.id}`} className="profile-quick-link profile-quick-link-accent">
                View public page <ExternalLink size={13} />
              </Link>
            )}
          </div>
        </div>
      </div>

      {editing && (
        <form className="profile-inline-editor" onSubmit={saveDetails}>
          <div className="profile-editor-grid">
            <label className="profile-field">
              Display name
              <input
                name="displayName"
                defaultValue={account.displayName}
                minLength={2}
                maxLength={50}
                required
              />
            </label>
            <label className="profile-field">
              I am
              <select name="gender" defaultValue={account.gender || "unspecified"}>
                <option value="male">Man</option>
                <option value="female">Woman</option>
                <option value="unspecified">Prefer not to say</option>
              </select>
            </label>
            <label className="profile-field">
              Interests (comma-separated)
              <input
                name="interests"
                defaultValue={account.interests}
                placeholder="Music, travel, coffee, cinema"
                maxLength={160}
              />
            </label>
          </div>
          <label className="profile-field">
            Short bio
            <textarea
              name="bio"
              defaultValue={account.bio}
              placeholder="Tell visitors a little about you and what kind of content or conversation you enjoy."
              maxLength={240}
              rows={3}
            />
          </label>
          <div className="profile-editor-actions">
            <button type="submit" className="button button-small button-coral" disabled={saving}>
              <Check size={14} /> {saving ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              className="profile-chip-btn"
              disabled={saving}
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="payout-message" role="status">{notice}</p>}
    </section>
  );
}
