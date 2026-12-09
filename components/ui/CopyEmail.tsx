"use client";

import { useRef, useState } from "react";
import { site } from "@/content/site";
import { CheckIcon, CopyIcon } from "./Icons";

export function CopyEmail({ className = "btn" }: { className?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(site.email);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.location.href = `mailto:${site.email}`; // no clipboard access: open the mail app instead
    }
  };

  return (
    <button type="button" className={className} onClick={copy}>
      {copied ? <CheckIcon /> : <CopyIcon />}
      <span aria-live="polite">{copied ? "Address copied" : "Copy address"}</span>
    </button>
  );
}
