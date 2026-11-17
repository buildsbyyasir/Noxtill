import Script from "next/script";
import { CLARITY_ID, GA_MEASUREMENT_ID } from "@/lib/seo/site";

/**
 * GA4 (direct, no GTM) + Microsoft Clarity. Each loads only when its NEXT_PUBLIC_* id is set,
 * so dev/local builds send no analytics.
 */
export function Analytics() {
  return (
    <>
      {GA_MEASUREMENT_ID ? (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`} strategy="afterInteractive" />
          <Script id="ga4-init" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_MEASUREMENT_ID}');`}</Script>
        </>
      ) : null}
      {CLARITY_ID ? (
        <Script id="clarity-init" strategy="afterInteractive">{`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${CLARITY_ID}");`}</Script>
      ) : null}
    </>
  );
}
