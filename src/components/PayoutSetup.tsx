"use client";

import { useEffect, useState, type FormEvent } from "react";

type PayoutOption = { name: string; code: string };
type PayoutState = { method: "mobile_money" | "nuban"; currency: "KES" | "NGN"; updatedAt: string } | null;

export default function PayoutSetup() {
  const [options, setOptions] = useState<PayoutOption[]>([]);
  const [saved, setSaved] = useState<PayoutState>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [optionsResponse, recipientResponse] = await Promise.all([
          fetch("/api/payouts/options"),
          fetch("/api/payouts/recipient"),
        ]);
        const optionsResult = await optionsResponse.json();
        const recipientResult = await recipientResponse.json();
        if (!optionsResponse.ok) throw new Error(optionsResult.error ?? "Payout options could not be loaded.");
        if (!recipientResponse.ok) throw new Error(recipientResult.error ?? "Payout status could not be loaded.");
        setOptions(optionsResult.options);
        setSaved(recipientResult.recipient);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Payout setup could not be loaded.");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function saveRecipient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const response = await fetch("/api/payouts/recipient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          legalName: form.get("legalName"),
          accountNumber: form.get("accountNumber"),
          bankCode: form.get("bankCode"),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Payout details could not be saved.");
      setSaved(result.recipient);
      setMessage(result.message);
      formElement.reset();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Payout details could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="payout-setup">
      <div className="product-kicker">WEEKLY PAYOUTS</div>
      {saved ? (
        <p className="payout-saved">
          <strong>IntaSend payout account saved</strong>
          <br />
          {saved.method === "mobile_money" ? "Mobile money" : "Bank transfer"} · {saved.currency}
        </p>
      ) : (
        <p>Connect your M-Pesa number. Payouts are processed weekly after your available earnings reach KES 1,500.</p>
      )}
      <p className="payout-privacy">Your account details are encrypted before storage and used only to send your payout through IntaSend.</p>
      {loading ? (
        <p>Loading payout options…</p>
      ) : (
        <form className="auth-form payout-form" onSubmit={saveRecipient}>
          <label>
            M-Pesa account holder’s name
            <input name="legalName" autoComplete="name" minLength={2} maxLength={100} required />
          </label>
          <label>
            M-Pesa phone number
            <input
              name="accountNumber"
              type="text"
              inputMode="tel"
              autoComplete="tel"
              required
            />
          </label>
          <label>
            Payout method
            <select name="bankCode" required defaultValue="">
              <option value="" disabled>Select payout method</option>
              {options.map((option) => <option key={option.code} value={option.code}>{option.name}</option>)}
            </select>
          </label>
          <button className="button button-dark dashboard-button" type="submit" disabled={saving || options.length === 0}>
            {saving ? "Saving…" : saved ? "Update payout account" : "Connect payout account"}
          </button>
        </form>
      )}
      {error && <p className="payout-message payout-error" role="alert">{error}</p>}
      {message && <p className="payout-message" role="status">{message}</p>}
    </div>
  );
}
