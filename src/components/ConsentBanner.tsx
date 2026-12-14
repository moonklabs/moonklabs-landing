"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type RefObject } from "react";
import { configuredCategories, configuredCompanies, configuredTools, saveConsent } from "@/lib/analytics";
import { setConsentState, type ConsentState } from "@/lib/analytics/consent";
import { decideAll, effectiveConsent, isDecisionNeeded, type Category, type Consent, type RegionState } from "@/lib/analytics/consent-core";

const LABELS: Readonly<Record<Category, { readonly name: string; readonly purpose: string }>> = {
  analytics: { name: "분석", purpose: "방문 통계" },
  ads: { name: "광고", purpose: "광고 성과 측정·맞춤 광고" },
};

/** Ways to reach us that the banner must not sit on top of. The header button is never near the bottom. */
const CONTACT_CONTROLS = 'main a[href^="/contact/"], main form button[type="submit"], footer a[href^="/contact/"]';

/**
 * Keeps the fixed banner out of the way: it steps aside while a contact button is under it, and the page gets
 * room at the bottom so nothing stays hidden behind it.
 */
function useStayClear(ref: RefObject<HTMLElement | null>, yieldToContact: boolean, pathname: string): void {
  useEffect(() => {
    const banner = ref.current;
    if (!banner) return;
    let frame = 0;
    const update = () => {
      const box = banner.getBoundingClientRect();
      const covering =
        yieldToContact &&
        [...document.querySelectorAll(CONTACT_CONTROLS)].some((control) => {
          const r = control.getBoundingClientRect();
          return r.height > 0 && r.bottom > box.top && r.top < box.bottom && r.right > box.left && r.left < box.right;
        });
      banner.style.visibility = covering ? "hidden" : "";
      document.body.style.paddingBottom = `${box.height}px`;
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(banner);
    observer.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.body.style.paddingBottom = "";
    };
  }, [ref, yieldToContact, pathname]);
}

/**
 * Asks on the first visit in the banner region. The footer «측정 설정» opens it everywhere, to change or turn off.
 */
export default function ConsentBanner({ state }: { readonly state: ConsentState }) {
  const { consent, region, blockedByBrowser, settingsOpen } = state;
  const asking = !blockedByBrowser && region === "optin" && isDecisionNeeded(consent, configuredCategories);
  if (configuredCategories.length === 0 || (!asking && !settingsOpen)) return null;
  // Remounted when the region arrives, so the checkboxes start from what is actually running.
  return <Panel key={`${settingsOpen}-${region}`} consent={consent} region={region} blocked={blockedByBrowser} settingsOpen={settingsOpen} />;
}

interface PanelProps {
  readonly consent: Consent;
  readonly region: RegionState;
  readonly blocked: boolean;
  readonly settingsOpen: boolean;
}

function Panel({ consent, region, blocked, settingsOpen }: PanelProps) {
  const ref = useRef<HTMLElement>(null);
  const [choosing, setChoosing] = useState(settingsOpen);
  const applied = effectiveConsent(consent, region);
  const [draft, setDraft] = useState<Consent>(applied);
  // Opened on purpose from the footer: stay visible even over a button.
  useStayClear(ref, !settingsOpen, usePathname());
  const close = () => setConsentState({ settingsOpen: false });
  const purposes = configuredCategories.map((category) => LABELS[category].purpose).join(", ");
  const measuring = configuredCategories.some((category) => applied[category]);
  const status =
    region === "optin" && isDecisionNeeded(consent, configuredCategories)
      ? "동의하기 전에는 측정하지 않습니다."
      : measuring
        ? "지금 측정하고 있으며, «거부»를 누르면 멈춥니다."
        : "지금은 측정하지 않습니다.";

  return (
    <section ref={ref} aria-label="측정 설정" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink shadow-[0_-8px_24px_rgba(0,0,0,0.08)]">
      <div className="container-x flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between md:gap-8">
        <div className="text-sm leading-relaxed text-mute">
          {blocked ? (
            <p>브라우저의 ‘추적 안 함’ 또는 Global Privacy Control 신호가 켜져 있어 측정 도구를 불러오지 않습니다.</p>
          ) : (
            <>
              <p className="text-fg">
                {purposes}에 쿠키를 씁니다. {status}
              </p>
              <p>도구: {configuredTools.join(", ")}</p>
              <p>받는 회사: {configuredCompanies.join(", ")}</p>
              <p>철회: 화면 아래 «측정 설정»에서 언제든</p>
            </>
          )}
          <p>
            <Link href="/privacy/" className="underline underline-offset-2">
              개인정보 처리방침
            </Link>
            {blocked || choosing ? null : (
              <>
                {" · "}
                <button type="button" onClick={() => setChoosing(true)} className="underline underline-offset-2">
                  항목 고르기
                </button>
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 md:items-end">
          {!blocked && choosing ? (
            <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <legend className="sr-only">허용할 항목</legend>
              {configuredCategories.map((category) => (
                <label key={category} className="flex items-center gap-2 py-1">
                  <input
                    type="checkbox"
                    name={category}
                    checked={draft[category] === true}
                    onChange={(event) => setDraft({ ...draft, [category]: event.target.checked })}
                    className="size-5 accent-[var(--color-fg)]"
                  />
                  {LABELS[category].name}
                </label>
              ))}
              <button
                type="button"
                onClick={() => saveConsent(Object.fromEntries(configuredCategories.map((c) => [c, draft[c] === true])))}
                className="underline underline-offset-2"
              >
                선택 저장
              </button>
            </fieldset>
          ) : null}
          <div className="flex gap-2">
            {blocked ? null : (
              <>
                {/* Refusing and accepting look exactly alike on purpose. */}
                <button type="button" onClick={() => saveConsent(decideAll(configuredCategories, false))} className="btn-secondary flex-1 md:w-32 md:flex-none">
                  거부
                </button>
                <button type="button" onClick={() => saveConsent(decideAll(configuredCategories, true))} className="btn-secondary flex-1 md:w-32 md:flex-none">
                  동의
                </button>
              </>
            )}
            {settingsOpen ? (
              <button type="button" onClick={close} className="btn-secondary">
                닫기
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
