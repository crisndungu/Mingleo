import { Check } from "lucide-react";

export default function VerifiedBadge({
  label = "Verified by Mingleo",
  showLabel = false,
}: {
  label?: string;
  showLabel?: boolean;
}) {
  return (
    <span className={showLabel ? "smile-verified-pill" : "smile-verified-tick"} title={label} aria-label={label}>
      <span className="smile-verified-circle">
        <Check size={11} strokeWidth={3} />
      </span>
      {showLabel && <span>{label}</span>}
    </span>
  );
}
