"use client";

import React from "react";
import type { ConnectorId } from "@/lib/types";

interface BrandIconProps {
  className?: string;
}

export function FigmaIcon({ className = "h-3.5 w-3.5" }: BrandIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M9 2h3v6H9a3 3 0 1 1 0-6Z" />
      <path d="M12 2h3a3 3 0 1 1 0 6h-3V2Z" />
      <path d="M9 8h3v6H9a3 3 0 1 1 0-6Z" />
      <circle cx="15" cy="11" r="3" />
      <path d="M9 14h3v3a3 3 0 1 1-3-3Z" />
    </svg>
  );
}

export function GitHubIcon({ className = "h-3.5 w-3.5" }: BrandIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

export function LinearIcon({ className = "h-3.5 w-3.5" }: BrandIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M2.886 14.375a9.766 9.766 0 0 1-.146-1.69l8.575 8.575a9.77 9.77 0 0 1-1.69-.146l-6.739-6.739Zm-.28-3.442 10.461 10.46a9.644 9.644 0 0 0 1.797-.434L3.04 9.136a9.64 9.64 0 0 0-.434 1.797Zm1.253-3.285L16.352 20.14a9.76 9.76 0 0 0 1.34-.967L4.826 6.308a9.76 9.76 0 0 0-.967 1.34ZM6.23 4.86l12.91 12.91C20.47 16.057 21.25 13.97 21.25 11.7c0-5.385-4.365-9.75-9.75-9.75-2.27 0-4.357.78-5.27 2.91ZM2.75 16.84c.842 2.025 2.385 3.568 4.41 4.41l-4.41-4.41Z" />
    </svg>
  );
}

export function StripeIcon({ className = "h-3.5 w-3.5" }: BrandIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.591-7.305Z" />
    </svg>
  );
}

export function PaystackIcon({ className = "h-3.5 w-3.5" }: BrandIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <rect x="2.5" y="3.5" width="19" height="2.8" rx="1.4" />
      <rect x="2.5" y="8.4" width="19" height="2.8" rx="1.4" />
      <rect x="2.5" y="13.3" width="19" height="2.8" rx="1.4" />
      <rect x="2.5" y="18.2" width="10.5" height="2.8" rx="1.4" />
    </svg>
  );
}

export function ResendIcon({ className = "h-3.5 w-3.5" }: BrandIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M4.5 3h9.1c3.4 0 5.9 2.15 5.9 5.45 0 2.6-1.5 4.45-3.85 5.15L20 21h-4.1l-3.8-6.8H8.4V21H4.5V3Zm3.9 3.35v4.65h4.85c1.55 0 2.55-.9 2.55-2.32 0-1.43-1-2.33-2.55-2.33H8.4Z" />
    </svg>
  );
}

export function ConnectorIcon({
  id,
  className = "h-4 w-4",
}: {
  id: ConnectorId;
  className?: string;
}) {
  switch (id) {
    case "github":
      return <GitHubIcon className={className} />;
    case "figma":
      return <FigmaIcon className={className} />;
    case "linear":
      return <LinearIcon className={className} />;
    case "stripe":
      return <StripeIcon className={className} />;
    case "paystack":
      return <PaystackIcon className={className} />;
    case "resend":
      return <ResendIcon className={className} />;
    default:
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <path d="M12 22v-5" />
          <path d="M9 8V2" />
          <path d="M15 8V2" />
          <path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" />
        </svg>
      );
  }
}
