import { useId } from "react";

export default function VerifiedBadge({
  label = "Verified by Mingleo",
  showLabel = false,
}: {
  label?: string;
  showLabel?: boolean;
}) {
  const gradId = useId();
  return (
    <span
      className={showLabel ? "smile-verified-pill" : "smile-verified-tick"}
      title={label}
      aria-label={label}
    >
      <svg
        className="smile-verified-seal"
        viewBox="0 0 24 24"
        width={showLabel ? 14 : 15}
        height={showLabel ? 14 : 15}
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ff9447" />
            <stop offset="100%" stopColor="#e24d18" />
          </linearGradient>
        </defs>
        <path
          d="M12 1.6l2.35 1.88 2.98-.32 1.15 2.77 2.77 1.15-.32 2.98L22.4 12l-1.88 2.35.32 2.98-2.77 1.15-1.15 2.77-2.98-.32L12 22.4l-2.35-1.88-2.98.32-1.15-2.77-2.77-1.15.32-2.98L1.6 12l1.88-2.35-.32-2.98 2.77-1.15 1.15-2.77 2.98.32L12 1.6z"
          fill={`url(#${gradId})`}
        />
        <circle cx="12" cy="12" r="7.4" stroke="#fff6ee" strokeOpacity="0.32" strokeWidth="0.9" />
        <path
          d="M8.7 12.2l2.15 2.15 4.45-4.55"
          stroke="#ffffff"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showLabel && <span>{label}</span>}
    </span>
  );
}
