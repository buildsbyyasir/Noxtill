import Script from "next/script";

/**
 * Analytics for Noxtill — GA4 + Google Tag Manager + Microsoft Clarity.
 * Drop-in: components/seo/Analytics.tsx
 * Render ONCE in the root layout (see app/layout.example.tsx).
 *
 * Security / privacy rules:
 *  - Every ID comes from a server-side env var (NEXT_PUBLIC_* is
 *    intentionally used ONLY for the public measurement IDs — these
 *    IDs are not secrets, they are visible in page source by design).
 *    NEVER put an API key / secret / IndexNow key here.
 *  - If an ID is not set, that integration renders NOTHING. No
 *    placeholder ID, no hardcoded "G-XXXX" — a missing ID fails silent
 *    and safe, and the validation script flags it.
 *  - GA4 and GTM: use ONE of them as the primary tag, not both firing
 *    duplicate pageviews. Recommended: GTM as the container, GA4
 *    configured inside GTM. If you load GA4 directly AND via GTM,
 *    you will double-count. This component loads GA4 directly ONLY
 *    when GTM is NOT configured; when GTM is set, GA4 must be
 *    configured inside GTM and NEXT_PUBLIC_GA_MEASUREMENT_ID must
 *    be left unset.
 *  - Clarity: loads after interactive, respects the same consent
 *    flow as the rest of the site. If Noxtill adds a cookie-consent
 *    banner, gate all three behind consent — do not change this file
 *    to bypass consent.
 *  - No PII is sent by this component. Do not add user IDs, emails,
 *    or order values to these tags without a privacy review.
 */
export default function Analytics() {
  const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID; // e.g. G-XXXXXXXXXX
  const gtmId = process.env.NEXT_PUBLIC_GTM_ID; // e.g. GTM-XXXXXXX
  const clarityId = process.env.NEXT_PUBLIC_CLARITY_ID; // e.g. abcdef1234

  return (
    <>
      {/* Google Tag Manager — preferred container. GA4 lives inside GTM. */}
      {gtmId ? (
        <>
          <Script
            id="gtm"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`,
            }}
          />
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${gtmId}`}
              height="0"
              width="0"
              style={{ display: "none", visibility: "hidden" }}
            />
          </noscript>
        </>
      ) : null}

      {/* GA4 direct — ONLY when GTM is not configured (avoids double pageviews). */}
      {gaId && !gtmId ? (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
            strategy="afterInteractive"
          />
          <Script
            id="ga4"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}',{anonymize_ip:true});`,
            }}
          />
        </>
      ) : null}

      {/* Microsoft Clarity */}
      {clarityId ? (
        <Script
          id="clarity"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarityId}");`,
          }}
        />
      ) : null}
    </>
  );
}
