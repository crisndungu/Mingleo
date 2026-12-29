import Link from "next/link";
import { MessageCircle } from "lucide-react";

export default function MingleoLogo({ footer = false }: { footer?: boolean }) {
  return (
    <Link
      href="/"
      className={footer ? "wordmark wordmark-footer" : "wordmark"}
      aria-label="Mingleo home"
    >
      <span className="wordmark-mark">
        <MessageCircle size={19} strokeWidth={2.4} />
      </span>
      mingleo<span className="wordmark-period">.</span>
    </Link>
  );
}
