"use client";

import Script from "next/script";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ShieldCheck, Trash2, Upload } from "lucide-react";

type CaptureImage = { image_type_id: number; image: string };
type VerificationProfile = {
  verificationStatus: string;
  verificationInProgress: boolean;
  hasProfilePhoto: boolean;
  verificationAvailable: boolean;
  privacyNoticeUrl: string | null;
};

function jpegFile(image: string, name: string) {
  const encoded = image.includes(",") ? image.slice(image.indexOf(",") + 1) : image;
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new File([bytes], name, { type: "image/jpeg" });
}

export default function EscortVerification({
  initialProfile,
}: {
  initialProfile: VerificationProfile;
}) {
  const [profile, setProfile] = useState(initialProfile);
  const [givenNames, setGivenNames] = useState("");
  const [lastName, setLastName] = useState("");
  const [consent, setConsent] = useState(false);
  const [reference, setReference] = useState("");
  const [sdkReady, setSdkReady] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDeletePhoto, setConfirmDeletePhoto] = useState(false);
  const [photoBust, setPhotoBust] = useState(() => String(Date.now()));
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const cameraHost = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = cameraHost.current;
    if (!reference || !sdkReady || !host) return;
    const camera = document.createElement("smart-camera-web");
    camera.setAttribute("theme-color", "#668263");
    host.replaceChildren(camera);

    const handleCapture = (event: Event) => {
      const detail = (event as CustomEvent<{ images?: CaptureImage[] }>).detail;
      const images = detail?.images ?? [];
      const selfie = images.find((image) => image.image_type_id === 2);
      const liveness = images.filter((image) => image.image_type_id === 6);
      if (!selfie || liveness.length < 6 || liveness.length > 8 || !consent) {
        setError("The live capture was incomplete. Please start verification again.");
        setReference("");
        return;
      }

      void (async () => {
        setError("");
        setMessage("Sending the live capture securely to Smile ID…");
        try {
          const form = new FormData();
          form.set("reference", reference);
          form.set("consent", "true");
          form.set("givenNames", givenNames);
          form.set("lastName", lastName);
          form.set("selfie", jpegFile(selfie.image, "selfie.jpg"));
          liveness.forEach((frame, index) => {
            form.append("liveness", jpegFile(frame.image, `liveness-${index + 1}.jpg`));
          });
          const response = await fetch("/api/verification/smile/submit", { method: "POST", body: form });
          const result = (await response.json()) as { message?: string; error?: string };
          if (!response.ok) throw new Error(result.error ?? "Verification could not be submitted.");
          setProfile((current) => ({ ...current, verificationInProgress: true }));
          setMessage(result.message ?? "Smile ID is checking your photo and live capture.");
          setReference("");
        } catch (submitError) {
          setError(submitError instanceof Error ? submitError.message : "Verification could not be submitted.");
          setMessage("");
          setReference("");
        }
      })();
    };
    const handleCancel = () => {
      setReference("");
      setMessage("Verification was cancelled. You can start again when ready.");
    };
    camera.addEventListener("smart-camera-web.publish", handleCapture);
    camera.addEventListener("smart-camera-web.cancelled", handleCancel);
    return () => {
      camera.removeEventListener("smart-camera-web.publish", handleCapture);
      camera.removeEventListener("smart-camera-web.cancelled", handleCancel);
      host.replaceChildren();
    };
  }, [consent, givenNames, lastName, reference, sdkReady]);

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
        verificationInProgress: false,
      }));
      setPhotoBust(String(Date.now()));
      setConfirmDeletePhoto(false);
      setMessage(result.message ?? "Your profile photo was saved securely.");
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
        verificationInProgress: false,
      }));
      setConfirmDeletePhoto(false);
      setReference("");
      setMessage(result.message ?? "Escort portrait deleted.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "The profile photo could not be deleted.");
    } finally {
      setUploading(false);
    }
  }

  async function beginVerification() {
    setError("");
    setMessage("");
    setStarting(true);
    try {
      const response = await fetch("/api/verification/smile/session", { method: "POST" });
      const result = (await response.json()) as { reference?: string; error?: string };
      if (!response.ok || !result.reference) {
        throw new Error(result.error ?? "A Smile ID session could not be started.");
      }
      setReference(result.reference);
      setMessage("Allow camera access and follow Smile ID’s live capture instructions.");
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : "A Smile ID session could not be started.");
    } finally {
      setStarting(false);
    }
  }

  return (
    <section className="escort-verification">
      <Script
        src="https://cdn.usesmileid.com/js/v12/smart-camera-web.js"
        strategy="afterInteractive"
        onReady={() => setSdkReady(true)}
      />
      <div className="product-kicker">SMILE ID PHOTO & LIVE CHECK</div>
      <h2>Verify your escort profile.</h2>
      {profile.verificationStatus === "verified" && (
        <p className="escort-verification-success"><ShieldCheck size={16} /> Smile ID confirmed your portrait matches a live selfie and liveness capture.</p>
      )}
      {profile.verificationStatus === "rejected" && (
        <p className="form-error">Smile ID could not confirm the match. Review your photo and try again.</p>
      )}
      {profile.verificationInProgress && (
        <p>Your Smile ID verification is being reviewed. Your profile remains private until verification is complete.</p>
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
            <p>Stored encrypted. Replacing or deleting it hides your listing until you complete a new Smile ID check.</p>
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
      {!profile.verificationAvailable ? (
        <p>Smile ID setup is incomplete. Profile photos and camera captures are not accepted until the server configuration and HTTPS privacy notice are ready.</p>
      ) : (
        <>
          <form className="escort-photo-form" onSubmit={savePhoto}>
            <p>
              {profile.hasProfilePhoto
                ? "Your portrait is encrypted at rest. Replacing it immediately hides your listing and requires a new Smile ID check."
                : "Upload the portrait you want shown on your verified escort profile. It is encrypted while stored and shown only to signed-in adults in Kenya."}
            </p>
            <label>
              {profile.hasProfilePhoto ? "Replace profile portrait (JPEG, up to 5 MB)" : "Profile portrait (JPEG, up to 5 MB)"}
              <input name="file" type="file" accept="image/jpeg" required />
            </label>
            <button className="button button-dark" type="submit" disabled={uploading}>
              <Upload size={15} /> {uploading ? "Saving securely…" : profile.hasProfilePhoto ? "Replace photo & re-verify" : "Save encrypted portrait"}
            </button>
          </form>
          {profile.hasProfilePhoto &&
            profile.verificationStatus !== "verified" &&
            !profile.verificationInProgress && (
              <>
                <p>Your encrypted profile portrait is ready. Smile ID will compare it with a live selfie and liveness frames.</p>
                <label className="profile-field">
                  Given names for Smile ID
                  <input value={givenNames} onChange={(event) => setGivenNames(event.target.value)} maxLength={100} required disabled={Boolean(reference)} />
                </label>
                <label className="profile-field">
                  Last name for Smile ID
                  <input value={lastName} onChange={(event) => setLastName(event.target.value)} maxLength={100} required disabled={Boolean(reference)} />
                </label>
                <label className="escort-verification-consent">
                  <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} disabled={Boolean(reference)} />
                  <span>
                    I consent to Smile ID processing my portrait, live selfie, and liveness frames for face matching and verification. Mingleo stores my portrait encrypted and displays it to signed-in adults in Kenya after verification; Mingleo does not retain the live camera frames.
                    {profile.privacyNoticeUrl && <> Read the <a href={profile.privacyNoticeUrl} target="_blank" rel="noreferrer">Smile ID privacy notice</a>.</>}
                  </span>
                </label>
                {!reference && (
                  <button
                    className="button button-dark"
                    type="button"
                    onClick={() => void beginVerification()}
                    disabled={starting || !sdkReady || !consent || !givenNames.trim() || !lastName.trim()}
                  >
                    {starting ? "Preparing secure session…" : sdkReady ? "Start live verification" : "Loading secure camera…"}
                  </button>
                )}
                {reference && <div className="smile-camera-host" ref={cameraHost} />}
              </>
            )}
        </>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="payout-message" role="status">{message}</p>}
      {profile.verificationStatus === "pending" && !profile.verificationInProgress && (
        <p className="escort-verification-footnote">Verification status is finalized by a signed Smile ID webhook and checked against Smile ID’s job-status API.</p>
      )}
    </section>
  );
}
