"use client";

import { useState, type FormEvent } from "react";
import { ShieldCheck, Trash2, Upload } from "lucide-react";
import VerifiedBadge from "@/components/VerifiedBadge";

type VerificationProfile = {
  verificationStatus: string;
  hasProfilePhoto: boolean;
};

export default function EscortVerification({
  initialProfile,
}: {
  initialProfile: VerificationProfile;
}) {
  const [profile, setProfile] = useState(initialProfile);
  const [consent, setConsent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeletePhoto, setConfirmDeletePhoto] = useState(false);
  const [photoBust, setPhotoBust] = useState(() => String(Date.now()));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function savePhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");
    setMessage("");
    setUploading(true);
    try {
      const response = await fetch("/api/profile/escort-photo", {
        method: "POST",
        body: new FormData(form),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) throw new Error(result.error ?? "The profile photo could not be saved.");
      setProfile((current) => ({
        ...current,
        hasProfilePhoto: true,
        verificationStatus: "pending",
      }));
      setPhotoBust(String(Date.now()));
      setConfirmDeletePhoto(false);
      setMessage(result.message ?? "Your profile portrait was saved and queued for admin review.");
      form.reset();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The profile photo could not be saved.");
    } finally {
      setUploading(false);
    }
  }

  async function deletePhoto() {
    setError("");
    setMessage("");
    setUploading(true);
    try {
      const response = await fetch("/api/profile/escort-photo", { method: "DELETE" });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) throw new Error(result.error ?? "The profile photo could not be deleted.");
      setProfile((current) => ({
        ...current,
        hasProfilePhoto: false,
        verificationStatus: "not_started",
      }));
      setConfirmDeletePhoto(false);
      setMessage(result.message ?? "Escort portrait deleted.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "The profile photo could not be deleted.");
    } finally {
      setUploading(false);
    }
  }

  async function submitForReview() {
    setError("");
    setMessage("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/verification/request", { method: "POST" });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Verification request could not be submitted.");
      setProfile((current) => ({ ...current, verificationStatus: "pending" }));
      setMessage(result.message ?? "Submitted for admin verification.");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Verification request could not be submitted.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="escort-verification">
      <div className="product-kicker">ADMIN VERIFICATION</div>
      <h2>Verify your escort profile.</h2>

      {profile.verificationStatus === "verified" && (
        <div className="escort-verification-success">
          <VerifiedBadge showLabel label="Verified by Mingleo" />
          <span>Your profile is approved and visible to signed-in adults in Kenya.</span>
        </div>
      )}
      {profile.verificationStatus === "pending" && profile.hasProfilePhoto && (
        <p className="verification-notice">
          <ShieldCheck size={16} /> Your portrait is pending admin review. Once approved, your profile will display an orange verified tick and appear in Adult Discovery.
        </p>
      )}
      {profile.verificationStatus === "rejected" && (
        <p className="form-error">Your previous verification portrait was not approved. Upload a clear new portrait and resubmit.</p>
      )}

      {profile.hasProfilePhoto && (
        <div className="escort-current-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/profile/escort-photo?v=${photoBust}`}
            alt="Your saved escort verification portrait"
            className="escort-current-photo-img"
          />
          <div className="escort-current-photo-meta">
            <strong>Current verification portrait</strong>
            <p>Stored encrypted. Replacing or deleting it hides your listing until an admin approves the new portrait.</p>
            {!confirmDeletePhoto ? (
              <button
                type="button"
                className="profile-chip-btn profile-chip-danger"
                disabled={uploading}
                onClick={() => setConfirmDeletePhoto(true)}
              >
                <Trash2 size={13} /> Delete portrait
              </button>
            ) : (
              <div className="inline-confirm">
                <button
                  type="button"
                  className="profile-chip-btn profile-chip-danger-solid"
                  disabled={uploading}
                  onClick={() => void deletePhoto()}
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  className="profile-chip-btn"
                  disabled={uploading}
                  onClick={() => setConfirmDeletePhoto(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <form className="escort-photo-form" onSubmit={savePhoto}>
        <p>
          {profile.hasProfilePhoto
            ? "Upload a new JPEG portrait to replace your current one."
            : "Upload a clear JPEG portrait photo (up to 5 MB). It is stored encrypted and reviewed by Mingleo admins before your listing goes live."}
        </p>
        <label>
          {profile.hasProfilePhoto ? "Replace profile portrait (JPEG, up to 5 MB)" : "Profile portrait (JPEG, up to 5 MB)"}
          <input name="file" type="file" accept="image/jpeg" required />
        </label>
        <button className="button button-dark" type="submit" disabled={uploading}>
          <Upload size={15} /> {uploading ? "Saving securely…" : profile.hasProfilePhoto ? "Replace portrait" : "Upload encrypted portrait"}
        </button>
      </form>

      {profile.hasProfilePhoto && profile.verificationStatus !== "verified" && (
        <>
          <label className="escort-verification-consent">
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
            <span>
              I confirm I am 18 or older and this portrait is my genuine photo. Mingleo stores it encrypted and admins review it before awarding the orange verified tick.
            </span>
          </label>
          <button
            className="button button-coral"
            type="button"
            onClick={() => void submitForReview()}
            disabled={submitting || !consent}
          >
            {submitting ? "Submitting…" : "Submit for admin verification"}
          </button>
        </>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="payout-message" role="status">{message}</p>}
    </section>
  );
}
