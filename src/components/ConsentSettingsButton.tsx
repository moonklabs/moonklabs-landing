"use client";

import { configuredCategories } from "@/lib/analytics";
import { openConsentSettings } from "@/lib/analytics/consent";

/** Footer entry to change or withdraw consent. Hidden when no measurement tool is configured. */
export default function ConsentSettingsButton() {
  if (configuredCategories.length === 0) return null;
  return (
    <button type="button" onClick={openConsentSettings} className="underline underline-offset-2 hover:text-white">
      측정 설정
    </button>
  );
}
