"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import CreatorContentStudio from "@/components/CreatorContentStudio";
import EscortVerification from "@/components/EscortVerification";

type ProfileData = {
  creatorEnabled: boolean;
  escortEnabled: boolean;
  city: string;
  creatorPriceKes: number | null;
  verificationStatus: string;
  verificationInProgress: boolean;
  escortFeePaid: boolean;
  hasPrivateContact: boolean;
  hasProfilePhoto: boolean;
  verificationAvailable: boolean;
  privacyNoticeUrl: string | null;
};

export default function CreatorProfileForm() {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [creatorEnabled, setCreatorEnabled] = useState(false);
  const [escortEnabled, setEscortEnabled] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/profile/creator")
      .then(async (response) => {
        const result = (await response.json()) as {
          profile?: Omit<ProfileData, "verificationAvailable" | "privacyNoticeUrl"> | null;
          verificationAvailable?: boolean;
          privacyNoticeUrl?: string | null;
          error?: string;
        };
        if (!response.ok) throw new Error(result.error ?? "Profile settings could not be loaded.");
        setProfile(result.profile
          ? {
              ...result.profile,
              verificationAvailable: Boolean(result.verificationAvailable),
              privacyNoticeUrl: result.privacyNoticeUrl ?? null,
            }
          : null);
        setCreatorEnabled(Boolean(result.profile?.creatorEnabled));
        setEscortEnabled(Boolean(result.profile?.escortEnabled));
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "Profile settings could not be loaded.");
      })
      .finally(() => setLoading(false));
  }, []);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/profile/creator", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorEnabled,
          escortEnabled,
          city: form.get("city"),
          creatorPriceKes: form.get("creatorPriceKes"),
          escortContact: form.get("escortContact"),
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Profile settings could not be saved.");

      if (escortEnabled && !profile?.escortFeePaid) {
        const checkout = await fetch("/api/payments/initialize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ purpose: "escort_signup" }),
        });
        const checkoutResult = (await checkout.json()) as { authorizationUrl?: string; error?: string };
        if (!checkout.ok || !checkoutResult.authorizationUrl) {
          throw new Error(checkoutResult.error ?? "Escort signup checkout could not be started.");
        }
        window.location.assign(checkoutResult.authorizationUrl);
        return;
      }

      setNotice("Your profile options have been saved.");
      const refreshed = await fetch("/api/profile/creator");
      const refreshedResult = (await refreshed.json()) as {
        profile?: Omit<ProfileData, "verificationAvailable" | "privacyNoticeUrl"> | null;
        verificationAvailable?: boolean;
        privacyNoticeUrl?: string | null;
        error?: string;
      };
      if (!refreshed.ok) throw new Error(refreshedResult.error ?? "Saved profile status could not be loaded.");
      setProfile(refreshedResult.profile
        ? {
            ...refreshedResult.profile,
            verificationAvailable: Boolean(refreshedResult.verificationAvailable),
            privacyNoticeUrl: refreshedResult.privacyNoticeUrl ?? null,
          }
        : null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Profile settings could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p>Loading profile settings…</p>;

  return (
    <>
    <form className="creator-profile-form" onSubmit={saveProfile}>
      <fieldset className="profile-mode-choices">
        <legend>Choose how people can discover you</legend>
        <label>
          <input
            type="checkbox"
            checked={creatorEnabled}
            onChange={(event) => setCreatorEnabled(event.target.checked)}
          />
          <span><strong>Creator</strong><small>Offer paid content and set your price.</small></span>
        </label>
        <label>
          <input
            type="checkbox"
            checked={escortEnabled}
            onChange={(event) => setEscortEnabled(event.target.checked)}
          />
          <span><strong>Escort</strong><small>KES 500 signup fee. Your details stay private until a verified adult pays KES 300 to reveal them.</small></span>
        </label>
      </fieldset>
      <label className="profile-field">
        Public city
        <input name="city" defaultValue={profile?.city ?? ""} maxLength={60} required />
      </label>
      {creatorEnabled && (
        <label className="profile-field">
          Creator content price (KES)
          <input
            name="creatorPriceKes"
            type="number"
            min={10}
            max={100000}
            step={1}
            defaultValue={profile?.creatorPriceKes ?? 100}
            required
          />
          <small>Mingleo retains 30%; you receive 70% after a paid unlock.</small>
        </label>
      )}
      {escortEnabled && (
        <label className="profile-field">
          Private contact number
          <input
            name="escortContact"
            type="tel"
            autoComplete="tel"
            minLength={7}
            maxLength={40}
            placeholder={profile?.hasPrivateContact ? "Saved privately; enter a new number to replace" : "Only shared after a paid details unlock"}
            required={!profile?.hasPrivateContact}
          />
        </label>
      )}
      {escortEnabled && (
        <div className="verification-notice">
          <ShieldCheck size={17} />
          <p>
            {profile?.verificationStatus === "verified"
              ? "Your listing is verified."
              : profile?.escortFeePaid
                ? "Your listing stays private until Smile ID confirms the portrait-to-live-selfie and liveness check."
                : "After the signup fee, Smile ID will compare your profile portrait with a live selfie and liveness capture."}
            {" "}The profile portrait is encrypted at rest; Mingleo does not retain live camera frames.
          </p>
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="payout-message" role="status">{notice}</p>}
      <button className="button button-dark" type="submit" disabled={saving}>
        {saving ? "Saving…" : escortEnabled && !profile?.escortFeePaid ? "Save & pay KES 500" : "Save profile options"}
        <ArrowRight size={15} />
      </button>
    </form>
    {profile?.creatorEnabled && <CreatorContentStudio />}
    {profile?.escortEnabled && profile.escortFeePaid && <EscortVerification initialProfile={profile} />}
    </>
  );
}
