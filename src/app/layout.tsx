import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import Script from "next/script";
import Analytics from "@/components/Analytics";
import {
  companyInfo,
  googleSiteVerification,
  naverSiteVerification,
  contactEmail,
  siteDescription,
  siteName,
  siteTitle,
  siteUrl,
} from "@/app/site-config";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const socialImage = `${siteUrl}/opengraph-image`;

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: siteName,
  alternateName: "Moonklabs",
  url: siteUrl,
  logo: `${siteUrl}/favicon.ico`,
  legalName: companyInfo.legalName,
  founder: { "@type": "Person", name: companyInfo.ceo },
  address: { "@type": "PostalAddress", streetAddress: "무궁화로 20-38(로데오탑빌딩) 502호", addressLocality: "고양시 일산동구", addressRegion: "경기도", addressCountry: "KR" },
  email: contactEmail,
  sameAs: ["https://github.com/moonklabs", "https://mkbot.ai", "https://beejet.ai", "https://sellerking.io", "https://sprintable.ai"],
  description: siteDescription,
};

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: siteName,
  alternateName: "Moonklabs",
  url: siteUrl,
  description: siteDescription,
  inLanguage: "ko-KR",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteTitle,
    template: "%s — 뭉클랩",
  },
  description: siteDescription,
  applicationName: siteName,
  category: "technology",
  creator: siteName,
  publisher: siteName,
  keywords: [
    "업무용 AI 에이전트",
    "AI 에이전트",
    "에이전트 커머스",
    "Agent Commerce",
    "커머스 AI 에이전트",
    "셀러킹",
    "장사왕",
    "Sellerking",
    "Sprintable",
    "스프린터블",
    "MKbot.ai",
    "업무 자동화 봇",
    "브라우저 자동화",
    "이커머스 순이익 자동화",
    "멀티채널 정산 관리",
    "뭉클랩",
    "Moonklabs",
  ],
  alternates: { canonical: siteUrl },
  verification: {
    ...(googleSiteVerification ? { google: googleSiteVerification } : {}),
    ...(naverSiteVerification ? { other: { "naver-site-verification": naverSiteVerification } } : {}),
  },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: siteUrl,
    siteName,
    title: siteTitle,
    description: siteDescription,
    images: [
      {
        url: socialImage,
        width: 1200,
        height: 630,
        alt: siteTitle,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
    images: [socialImage],
  },
};

export const viewport = {
  themeColor: "#ffffff",
  colorScheme: "light" as const,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Browser extensions add attributes to <html> before React loads.
    <html
      lang="ko"
      className={`${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-ink">
        <Script
          id="schema-organization"
          type="application/ld+json"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <Script
          id="schema-website"
          type="application/ld+json"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
        <Analytics />
        {children}
      </body>
    </html>
  );
}
