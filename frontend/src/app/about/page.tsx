import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "About Noxtill | AI-Powered Business Operating System",
  description: "About Noxtill LLC and the connected Business Operating System for sales, customers, bookings, inventory, payments, messaging, AI and operations.",
  robots: {
    index: true,
    follow: true,
    "max-image-preview": "large",
    "max-snippet": -1,
    "max-video-preview": -1,
  },
  alternates: {
    canonical: "",
  },
  openGraph: {
    type: "website",
    siteName: "Noxtill",
    locale: "en_US",
    url: "",
    title: "About Noxtill | AI-Powered Business Operating System",
    description: "About Noxtill LLC and the connected Business Operating System for sales, customers, bookings, inventory, payments, messaging, AI and operations.",
    images: [
      {
        url: "https://noxtill.com/brand/og-image.png?v=2",
        width: 1200,
        height: 630,
        alt: "About Noxtill | AI-Powered Business Operating System",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "About Noxtill | AI-Powered Business Operating System",
    description: "About Noxtill LLC and the connected Business Operating System for sales, customers, bookings, inventory, payments, messaging, AI and operations.",
    images: ["https://noxtill.com/brand/og-image.png?v=2"],
  },
};

const MAIN_HTML = `
<section data-screen-label="Hero" aria-labelledby="hero-title" style="padding:clamp(28px,3.6vw,48px) 0 clamp(18px,2.2vw,28px)">
  <div style="width:100%;max-width:1320px;margin:0 auto;padding:0 clamp(20px,3vw,40px);display:flex;flex-wrap:wrap;align-items:center;gap:32px clamp(24px,3vw,40px)">
    <div style="flex:1 1 380px;max-width:510px;min-width:0">
      <span style="display:inline-flex;align-items:center;height:26px;padding:0 12px;border-radius:999px;background:#DBF5EC;color:#03271B;font-size:13px;font-weight:700">About Noxtill</span>
      <h1 id="hero-title" style="margin-top:16px;max-width:10.6em;font-size:clamp(32px,3.2vw + 8px,52px);line-height:1.06;font-weight:800;letter-spacing:-0.035em;color:#111A17">A Business Operating System for <span style="color:#084D3B">Modern Businesses</span></h1>
      <p style="margin-top:20px;max-width:26em;font-size:clamp(16px,0.4vw + 13px,19px);line-height:1.55;font-weight:500;color:#24302B">Noxtill brings your operations, customers, teams, finances and growth tools together in one connected, AI-powered platform.</p>
      <div style="margin-top:30px;display:flex;flex-wrap:wrap;gap:14px 16px">
        <a href="/platform" style="display:inline-flex;align-items:center;gap:10px;height:54px;padding:0 26px;border-radius:11px;background:linear-gradient(180deg,#0A5A44 0%,#084D3B 100%);color:#fff;font-size:16px;font-weight:700;box-shadow:inset 0 1px 0 rgba(255,255,255,0.14),0 14px 26px -14px rgba(8,77,59,0.9);transition:background .18s,transform .18s">Explore the Platform<svg viewBox="0 0 24 24" aria-hidden="true" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg></a>
        <a href="/book-a-demo" style="display:inline-flex;align-items:center;gap:10px;height:54px;padding:0 24px;border-radius:11px;background:#fff;border:1.5px solid rgba(15,122,78,0.45);color:#084D3B;font-size:16px;font-weight:700;box-shadow:0 8px 18px -14px rgba(3,39,27,0.4);transition:background .18s,border-color .18s,transform .18s"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M8 2v4"></path><path d="M16 2v4"></path><rect width="18" height="18" x="3" y="4" rx="2"></rect><path d="M3 10h18"></path><path d="M8 14h.01"></path><path d="M12 14h.01"></path><path d="M16 14h.01"></path><path d="M8 18h.01"></path><path d="M12 18h.01"></path></svg>Book a Demo</a>
      </div>
      <ul style="list-style:none;padding:0;margin-top:28px;display:flex;flex-wrap:wrap;gap:12px 26px">
        <li style="display:flex;align-items:center;gap:8px;font-size:14.5px;font-weight:600;color:#24302B"><span style="color:#0F7A4E;display:flex"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><circle cx="12" cy="12" r="10"></circle><path d="m8.5 12 2.5 2.5 4.5-5"></path></svg></span>All-in-one platform</li>
        <li style="display:flex;align-items:center;gap:8px;font-size:14.5px;font-weight:600;color:#24302B"><span style="color:#0F7A4E;display:flex"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><circle cx="12" cy="12" r="10"></circle><path d="m8.5 12 2.5 2.5 4.5-5"></path></svg></span>AI-powered</li>
        <li style="display:flex;align-items:center;gap:8px;font-size:14.5px;font-weight:600;color:#24302B"><span style="color:#0F7A4E;display:flex"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><circle cx="12" cy="12" r="10"></circle><path d="m8.5 12 2.5 2.5 4.5-5"></path></svg></span>Flexible &amp; scalable</li>
      </ul>
    </div>
    <div style="flex:1.4 1 440px;min-width:0;max-width:820px;margin-left:auto;margin-right:calc(-1 * clamp(0px,(100vw - 1320px) / 2,72px))">
      <div role="img" aria-label="Noxtill dashboard on a laptop, with the Noxtill app open on a phone" style="position:relative;width:100%;aspect-ratio:100/66;container-type:inline-size">
        <div style="position:absolute;left:-6cqw;top:15cqw;width:44cqw;height:44cqw;border-radius:50%;background:radial-gradient(circle at 38% 32%,#ECF8F1 0%,#DEF3E8 62%,#D3EEDF 100%)"></div>
        <div style="position:absolute;left:3cqw;right:1cqw;bottom:2.6cqw;height:5.5cqw;border-radius:50%;background:radial-gradient(closest-side,rgba(3,39,27,0.26),rgba(3,39,27,0))"></div>
        <div style="position:absolute;left:4cqw;top:1.5cqw;width:88cqw;transform:;transform-origin:58% 62%">
          <div style="position:relative;padding:0.3cqw;border-radius:2.6cqw 2.6cqw 1.3cqw 1.3cqw;background:linear-gradient(160deg,#EEF0EF 0%,#C3C8C5 40%,#9DA39F 100%);box-shadow:0 4cqw 6cqw -3.2cqw rgba(3,39,27,0.5),0 1cqw 2cqw -1cqw rgba(3,39,27,0.25)">
            <div style="position:relative;padding:1.15cqw 1.15cqw 1.35cqw;border-radius:2.35cqw 2.35cqw 1.05cqw 1.05cqw;background:#0B0E0D;box-shadow:inset 0 0 0 0.1cqw #262C2A">
              <div style="position:absolute;top:0.38cqw;left:50%;width:0.45cqw;height:0.45cqw;border-radius:50%;background:radial-gradient(circle at 35% 35%,#4A6670,#0A0E0F);transform:translateX(-50%)"></div>
              <div style="position:relative;aspect-ratio:16/10;border-radius:0.55cqw;overflow:hidden;background:#F6F8F7;font-size:1.48cqw;line-height:1.25;color:#111A17">
              <div style="display:grid;grid-template-columns:13.6em minmax(0,1fr);height:100%">
                <div style="background:#fff;border-right:0.08em solid #EBEFEC;padding:1.5em 0.9em;display:flex;flex-direction:column;gap:1.6em">
                  <div style="display:flex;align-items:center;gap:0.5em;padding:0 0.35em"><span style="position:relative;display:block;flex:none;width:2.75em;aspect-ratio:368/235;overflow:hidden"><img src="/assets/noxtill-logo-under-512kb.png" alt="" style="position:absolute;left:-19.02%;top:-60%;width:139.13%;max-width:none;height:auto"></span><span style="font-size:1.4em;font-weight:800;letter-spacing:-0.04em">Noxtill</span></div>
                  <div style="display:flex;flex-direction:column;gap:0.3em;font-size:0.9em;font-weight:600;color:#3E4A45;white-space:nowrap">
                    <div style="display:flex;align-items:center;gap:0.7em;padding:0.7em 0.85em;border-radius:0.65em;background:linear-gradient(180deg,#14935F,#0F7A4E);color:#fff;font-weight:700;box-shadow:0 0.4em 0.9em -0.4em rgba(15,122,78,0.7)"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.3em;height:1.3em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><rect width="7" height="9" x="3" y="3" rx="1"></rect><rect width="7" height="5" x="14" y="3" rx="1"></rect><rect width="7" height="9" x="14" y="12" rx="1"></rect><rect width="7" height="5" x="3" y="16" rx="1"></rect></svg>Dashboard</div>
                    <div style="display:flex;align-items:center;gap:0.7em;padding:0.7em 0.85em"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.3em;height:1.3em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"></path><path d="M3 6h18"></path><path d="M16 10a4 4 0 0 1-8 0"></path></svg>Sales (POS)</div>
                    <div style="display:flex;align-items:center;gap:0.7em;padding:0.7em 0.85em"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.3em;height:1.3em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>Customers (CRM)</div>
                    <div style="display:flex;align-items:center;gap:0.7em;padding:0.7em 0.85em"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.3em;height:1.3em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M8 2v4"></path><path d="M16 2v4"></path><rect width="18" height="18" x="3" y="4" rx="2"></rect><path d="M3 10h18"></path></svg>Bookings</div>
                    <div style="display:flex;align-items:center;gap:0.7em;padding:0.7em 0.85em"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.3em;height:1.3em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"></path><path d="m3.3 7 8.7 5 8.7-5"></path><path d="M12 22V12"></path></svg>Inventory</div>
                    <div style="display:flex;align-items:center;gap:0.7em;padding:0.7em 0.85em"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.3em;height:1.3em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="m3 11 18-5v12L3 14v-3z"></path><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"></path></svg>Marketing</div>
                    <div style="display:flex;align-items:center;gap:0.7em;padding:0.7em 0.85em"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.3em;height:1.3em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"></path><path d="M14 2v4a2 2 0 0 0 2 2h4"></path><path d="M16 13H8"></path><path d="M16 17H8"></path></svg>Reports</div>
                    <div style="display:flex;align-items:center;gap:0.7em;padding:0.7em 0.85em"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.3em;height:1.3em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><rect width="8" height="8" x="3" y="3" rx="2"></rect><path d="M7 11v4a2 2 0 0 0 2 2h4"></path><rect width="8" height="8" x="13" y="13" rx="2"></rect></svg>Automations</div>
                    <div style="display:flex;align-items:center;gap:0.7em;padding:0.7em 0.85em"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.3em;height:1.3em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M12 3c.5 5.5 3.5 8.5 9 9-5.5.5-8.5 3.5-9 9-.5-5.5-3.5-8.5-9-9 5.5-.5 8.5-3.5 9-9Z"></path></svg>AI Assistant</div>
                  </div>
                </div>
                <div style="padding:1.6em 1.8em;display:flex;flex-direction:column;gap:1.3em;min-width:0;background:linear-gradient(180deg,#F8FAF9,#F3F6F4)">
                  <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:1em">
                    <div>
                      <div style="font-size:1.9em;font-weight:800;letter-spacing:-0.03em;line-height:1.15">Good morning!</div>
                      <div style="margin-top:0.3em;font-size:0.82em;font-weight:500;color:#66736E">Here's what's happening in your business today.</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:0.7em;flex:none">
                      <div style="width:2.4em;height:2.4em;border-radius:50%;background:#fff;border:0.08em solid #E6EBE8;display:flex;align-items:center;justify-content:center;color:#3E4A45"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.15em;height:1.15em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg></div>
                      <div style="position:relative;width:2.4em;height:2.4em;border-radius:50%;background:#fff;border:0.08em solid #E6EBE8;display:flex;align-items:center;justify-content:center;color:#3E4A45"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.15em;height:1.15em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"></path></svg><span style="position:absolute;top:0.45em;right:0.5em;width:0.45em;height:0.45em;border-radius:50%;background:#14935F;box-shadow:0 0 0 0.15em #fff"></span></div>
                      <div style="width:2.6em;height:2.6em;border-radius:50%;background:linear-gradient(135deg,#DBF5EC,#B9E6CE);color:#084D3B;display:flex;align-items:center;justify-content:center;font-size:0.9em;font-weight:800;box-shadow:inset 0 0 0 0.1em rgba(255,255,255,0.8)">JC</div>
                      <div style="line-height:1.25;white-space:nowrap">
                        <div style="font-size:0.86em;font-weight:800">James Carter</div>
                        <div style="font-size:0.72em;font-weight:500;color:#66736E">Business Owner</div>
                      </div>
                    </div>
                  </div>
                  <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0.9em">
                    <div style="background:#fff;border:0.08em solid #E7ECE9;border-radius:0.95em;padding:1em 1.1em 1.05em;box-shadow:0 0.1em 0.2em rgba(3,39,27,0.04),0 0.7em 1.4em -0.9em rgba(3,39,27,0.16)">
                      <div style="font-size:1.7em;font-weight:800;letter-spacing:-0.03em;line-height:1.1">$24,860</div>
                      <div style="margin-top:0.25em;font-size:0.8em;font-weight:600;color:#5B6863">Revenue</div>
                      <div style="margin-top:0.55em;display:inline-flex;align-items:center;gap:0.15em;padding:0.2em 0.55em 0.2em 0.4em;border-radius:1em;background:#E4F6EC;font-size:0.72em;font-weight:700;color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.05em;height:1.05em;flex:none;fill:none;stroke:currentColor;stroke-width:2.8;stroke-linecap:round;stroke-linejoin:round"><path d="M12 19V5"></path><path d="m5 12 7-7 7 7"></path></svg>+12.4%</div>
                    </div>
                    <div style="background:#fff;border:0.08em solid #E7ECE9;border-radius:0.95em;padding:1em 1.1em 1.05em;box-shadow:0 0.1em 0.2em rgba(3,39,27,0.04),0 0.7em 1.4em -0.9em rgba(3,39,27,0.16)">
                      <div style="font-size:1.7em;font-weight:800;letter-spacing:-0.03em;line-height:1.1">312</div>
                      <div style="margin-top:0.25em;font-size:0.8em;font-weight:600;color:#5B6863">Orders</div>
                      <div style="margin-top:0.55em;display:inline-flex;align-items:center;gap:0.15em;padding:0.2em 0.55em 0.2em 0.4em;border-radius:1em;background:#E4F6EC;font-size:0.72em;font-weight:700;color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.05em;height:1.05em;flex:none;fill:none;stroke:currentColor;stroke-width:2.8;stroke-linecap:round;stroke-linejoin:round"><path d="M12 19V5"></path><path d="m5 12 7-7 7 7"></path></svg>+6.1%</div>
                    </div>
                    <div style="background:#fff;border:0.08em solid #E7ECE9;border-radius:0.95em;padding:1em 1.1em 1.05em;box-shadow:0 0.1em 0.2em rgba(3,39,27,0.04),0 0.7em 1.4em -0.9em rgba(3,39,27,0.16)">
                      <div style="font-size:1.7em;font-weight:800;letter-spacing:-0.03em;line-height:1.1">89</div>
                      <div style="margin-top:0.25em;font-size:0.8em;font-weight:600;color:#5B6863">Bookings</div>
                      <div style="margin-top:0.55em;display:inline-flex;align-items:center;gap:0.15em;padding:0.2em 0.55em 0.2em 0.4em;border-radius:1em;background:#E4F6EC;font-size:0.72em;font-weight:700;color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1.05em;height:1.05em;flex:none;fill:none;stroke:currentColor;stroke-width:2.8;stroke-linecap:round;stroke-linejoin:round"><path d="M12 19V5"></path><path d="m5 12 7-7 7 7"></path></svg>+14.7%</div>
                    </div>
                    <div style="background:#fff;border:0.08em solid #E7ECE9;border-radius:0.95em;padding:1em 1.1em 1.05em;box-shadow:0 0.1em 0.2em rgba(3,39,27,0.04),0 0.7em 1.4em -0.9em rgba(3,39,27,0.16)">
                      <div style="font-size:1.7em;font-weight:800;letter-spacing:-0.03em;line-height:1.1">97%</div>
                      <div style="margin-top:0.25em;font-size:0.8em;font-weight:600;color:#5B6863">Customer</div>
                      <div style="margin-top:0.55em;font-size:0.76em;font-weight:700;color:#0F7A4E">Satisfaction</div>
                    </div>
                  </div>
                  <div style="flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:0.9em;align-items:start">
                    <div style="height:100%;background:#fff;border:0.08em solid #E7ECE9;border-radius:0.95em;padding:1.1em 1.2em 0.9em;display:flex;flex-direction:column;box-shadow:0 0.1em 0.2em rgba(3,39,27,0.04),0 0.7em 1.4em -0.9em rgba(3,39,27,0.16)">
                      <div style="display:flex;align-items:center;justify-content:space-between"><span style="font-size:0.98em;font-weight:800">Sales Overview</span><span style="font-size:0.66em;font-weight:700;color:#0F7A4E;background:#E4F6EC;padding:0.25em 0.6em;border-radius:1em">This week</span></div>
                      <div style="margin-top:0.9em;flex:1;min-height:0;display:grid;grid-template-columns:2.6em minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;column-gap:0.4em;row-gap:0.4em">
                        <div style="position:relative;font-size:0.66em;font-weight:600;color:#8A9590">
                          <span style="position:absolute;top:4.2%;transform:translateY(-50%)">$30K</span>
                          <span style="position:absolute;top:34.7%;transform:translateY(-50%)">$20K</span>
                          <span style="position:absolute;top:65.3%;transform:translateY(-50%)">$10K</span>
                          <span style="position:absolute;top:95.8%;transform:translateY(-50%)">$0</span>
                        </div>
                        <div style="position:relative">
                          <svg viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible">
                            <defs><linearGradient id="nxArea2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:#14935F;stop-opacity:0.3"></stop><stop offset="1" style="stop-color:#14935F;stop-opacity:0"></stop></linearGradient></defs>
                            <path d="M0 5H300M0 41.7H300M0 78.3H300M0 115H300" style="fill:none;stroke:#E6ECE8;stroke-width:1;stroke-dasharray:3 3;vector-effect:non-scaling-stroke"></path>
                            <path d="M0 94.8C4.2 93.4 16.7 87.3 25 86.4C33.3 85.5 41.7 91 50 89.3C58.3 87.6 66.7 77.8 75 76.1C83.3 74.4 91.7 81.1 100 79.1C108.3 77.1 116.7 66.3 125 64.4C133.3 62.5 141.7 69.5 150 67.7C158.3 65.9 166.7 55.2 175 53.4C183.3 51.6 191.7 59 200 56.7C208.3 54.4 216.7 41.9 225 39.5C233.3 37.1 241.7 44.9 250 42.4C258.3 39.9 266.7 29.9 275 24.8C283.3 19.7 295.8 13.8 300 11.6L300 115L0 115Z" style="fill:url(#nxArea2);stroke:none"></path>
                            <path d="M0 94.8C4.2 93.4 16.7 87.3 25 86.4C33.3 85.5 41.7 91 50 89.3C58.3 87.6 66.7 77.8 75 76.1C83.3 74.4 91.7 81.1 100 79.1C108.3 77.1 116.7 66.3 125 64.4C133.3 62.5 141.7 69.5 150 67.7C158.3 65.9 166.7 55.2 175 53.4C183.3 51.6 191.7 59 200 56.7C208.3 54.4 216.7 41.9 225 39.5C233.3 37.1 241.7 44.9 250 42.4C258.3 39.9 266.7 29.9 275 24.8C283.3 19.7 295.8 13.8 300 11.6" style="fill:none;stroke:#0F7A4E;stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke"></path>
                          </svg>
                          <span style="position:absolute;right:0;top:9.7%;width:0.7em;height:0.7em;border-radius:50%;background:#fff;border:0.2em solid #0F7A4E;transform:translate(50%,-50%);box-shadow:0 0 0 0.35em rgba(15,122,78,0.15)"></span>
                        </div>
                        <div></div>
                        <div style="display:flex;justify-content:space-between;font-size:0.66em;font-weight:600;color:#8A9590"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
                      </div>
                    </div>
                    <div style="background:linear-gradient(180deg,#FFFFFF,#F3FBF7);border:0.08em solid #DDEFE5;border-radius:0.95em;padding:1.1em 1.2em 1.2em;box-shadow:0 0.1em 0.2em rgba(3,39,27,0.04),0 0.7em 1.4em -0.9em rgba(3,39,27,0.16)">
                      <div style="display:flex;align-items:center;gap:0.45em;font-size:0.98em;font-weight:800"><span style="display:flex;align-items:center;justify-content:center;width:1.6em;height:1.6em;border-radius:0.45em;background:#E4F6EC;color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:1em;height:1em;flex:none;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round"><path d="M12 3c.5 5.5 3.5 8.5 9 9-5.5.5-8.5 3.5-9 9-.5-5.5-3.5-8.5-9-9 5.5-.5 8.5-3.5 9-9Z"></path></svg></span>AI Assistant</div>
                      <div style="margin-top:0.65em;font-size:0.82em;font-weight:700">Business insight</div>
                      <div style="margin-top:0.4em;font-size:0.78em;font-weight:500;line-height:1.5;color:#4A5752">Sales are up 12.4% this week. Consider a new campaign to keep the momentum.</div>
                    </div>
                  </div>
                </div>
              </div>
                <div style="position:absolute;inset:0;pointer-events:none;background:linear-gradient(120deg,rgba(255,255,255,0.3) 0%,rgba(255,255,255,0) 28%)"></div>
              </div>
            </div>
          </div>
          <div style="margin:0 2.5%;height:0.45cqw;background:linear-gradient(#141817,#3B403E)"></div>
          <div style="position:relative;margin:0 -5.5%;height:1.45cqw;border-radius:0 0 1.8cqw 1.8cqw / 0 0 1.2cqw 1.2cqw;background:linear-gradient(180deg,#F6F7F6 0%,#DDE0DE 40%,#B7BBB8 100%);box-shadow:inset 0 0.12cqw 0 #fff,0 1.4cqw 2.2cqw -0.9cqw rgba(3,39,27,0.38)">
            <div style="position:absolute;left:50%;top:0;width:14%;height:0.55cqw;transform:translateX(-50%);border-radius:0 0 0.9cqw 0.9cqw;background:linear-gradient(#BFC3C0,#D9DCDA)"></div>
          </div>
        </div>
        <div style="position:absolute;right:-0.5cqw;bottom:1.2cqw;width:15cqw;height:30.5cqw;transform:rotate(6deg)">
          <div style="position:absolute;left:-0.32cqw;top:6.2cqw;width:0.4cqw;height:2.6cqw;border-radius:0.3cqw;background:linear-gradient(90deg,#1E2321,#5C625F)"></div><div style="position:absolute;left:-0.32cqw;top:9.6cqw;width:0.4cqw;height:2.6cqw;border-radius:0.3cqw;background:linear-gradient(90deg,#1E2321,#5C625F)"></div><div style="position:absolute;right:-0.32cqw;top:8cqw;width:0.4cqw;height:4.2cqw;border-radius:0.3cqw;background:linear-gradient(270deg,#1E2321,#5C625F)"></div>
          <div style="position:absolute;inset:0;border-radius:2.9cqw;padding:0.26cqw;background:linear-gradient(150deg,#7A807D 0%,#2C3130 28%,#161A19 62%,#555B58 100%);box-shadow:0 3cqw 4.5cqw -1.6cqw rgba(3,39,27,0.55),0 1cqw 1.6cqw -0.6cqw rgba(3,39,27,0.3)">
            <div style="width:100%;height:100%;border-radius:2.65cqw;padding:0.5cqw;background:#0A0C0B">
              <div style="position:relative;width:100%;height:100%;border-radius:2.15cqw;overflow:hidden;background:radial-gradient(120% 70% at 50% 40%,#FFFFFF 0%,#F6F4EE 58%,#ECE9E1 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.4cqw">
                <div style="position:absolute;top:0.85cqw;left:50%;transform:translateX(-50%);width:4.2cqw;height:1.15cqw;border-radius:1cqw;background:#0A0C0B"></div>
                <span style="position:relative;display:block;flex:none;width:8.6cqw;aspect-ratio:368/235;overflow:hidden"><img src="/assets/noxtill-logo-under-512kb.png" alt="" style="position:absolute;left:-19.02%;top:-60%;width:139.13%;max-width:none;height:auto"></span>
                <div style="font-size:1.9cqw;font-weight:800;letter-spacing:-0.04em;color:#111A17">Noxtill</div>
                <div style="position:absolute;bottom:0.75cqw;left:50%;transform:translateX(-50%);width:5cqw;height:0.32cqw;border-radius:1cqw;background:rgba(17,26,23,0.75)"></div>
                <div style="position:absolute;inset:0;pointer-events:none;background:linear-gradient(125deg,rgba(255,255,255,0.55) 0%,rgba(255,255,255,0) 38%)"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>

<section data-screen-label="Product architecture" aria-label="Noxtill at a glance">
  <div style="width:100%;max-width:1320px;margin:0 auto;padding:0 clamp(20px,3vw,40px)">
    <div style="background:linear-gradient(180deg,#F2F8F4 0%,#E9F3ED 100%);border:1px solid #DFEAE3;border-radius:22px;padding:4px clamp(8px,1.5vw,20px);box-shadow:inset 0 1px 0 rgba(255,255,255,0.85),0 18px 40px -34px rgba(3,39,27,0.5)">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(clamp(clamp(24.5%,(960px - 100%) * 999,49.5%),(440px - 100%) * 999,100%),1fr));overflow:hidden">
        <div style="position:relative;display:flex;align-items:center;justify-content:center;gap:14px;padding:20px 10px">
          <span style="display:flex;align-items:center;justify-content:center;width:52px;height:52px;flex:none;border-radius:15px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"></path><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"></path><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"></path></svg></span>
          <div><div style="font-size:27px;font-weight:800;letter-spacing:-0.03em;line-height:1.15">40</div><div style="margin-top:3px;font-size:14.5px;font-weight:600;color:#24302B">Business Modules</div></div>
        </div>
        <div style="position:relative;display:flex;align-items:center;justify-content:center;gap:14px;padding:20px 10px">
          <span style="display:flex;align-items:center;justify-content:center;width:52px;height:52px;flex:none;border-radius:15px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><rect width="7.5" height="7.5" x="2.5" y="2.5" rx="1.8"></rect><rect width="7.5" height="7.5" x="14" y="2.5" rx="1.8"></rect><rect width="7.5" height="7.5" x="2.5" y="14" rx="1.8"></rect><rect width="7.5" height="7.5" x="14" y="14" rx="1.8"></rect></svg></span>
          <div><div style="font-size:27px;font-weight:800;letter-spacing:-0.03em;line-height:1.15">375+</div><div style="margin-top:3px;font-size:14.5px;font-weight:600;color:#24302B">Product Screens</div></div>
        </div>
        <div style="position:relative;display:flex;align-items:center;justify-content:center;gap:14px;padding:20px 10px">
          <span style="display:flex;align-items:center;justify-content:center;width:52px;height:52px;flex:none;border-radius:15px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:26px;height:26px;fill:currentColor;stroke:none"><path d="M10 5.5Q10.9 12.1 17.5 13Q10.9 13.9 10 20.5Q9.1 13.9 2.5 13Q9.1 12.1 10 5.5Z"></path><path d="M18.5 1.5Q19 5 22.5 5.5Q19 6 18.5 9.5Q18 6 14.5 5.5Q18 5 18.5 1.5Z"></path><path d="M19.5 15.5Q19.8 17.7 22 18Q19.8 18.3 19.5 20.5Q19.2 18.3 17 18Q19.2 17.7 19.5 15.5Z"></path></svg></span>
          <div><div style="font-size:18px;font-weight:800;letter-spacing:-0.03em;line-height:1.15">AI-Powered</div><div style="margin-top:3px;font-size:14.5px;font-weight:600;color:#24302B">Operations</div></div>
        </div>
        <div style="position:relative;display:flex;align-items:center;justify-content:center;gap:14px;padding:20px 10px">
          <span style="display:flex;align-items:center;justify-content:center;width:52px;height:52px;flex:none;border-radius:15px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"></path><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"></path><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"></path><path d="M10 6h4"></path><path d="M10 10h4"></path><path d="M10 14h4"></path><path d="M10 18h4"></path></svg></span>
          <div><div style="font-size:18px;font-weight:800;letter-spacing:-0.03em;line-height:1.15">Multi-Location</div><div style="margin-top:3px;font-size:14.5px;font-weight:600;color:#24302B">&amp; Enterprise Ready</div></div>
        </div>
      </div>
    </div>
  </div>
</section>

<section id="story" data-screen-label="Why We Built Noxtill" aria-labelledby="story-title" style="padding-top:clamp(40px,5vw,64px)">
  <div style="width:100%;max-width:1320px;margin:0 auto;padding:0 clamp(20px,3vw,40px);display:flex;flex-wrap:wrap;align-items:center;gap:32px clamp(32px,5vw,64px)">
    <div style="flex:1.1 1 400px;max-width:640px;min-width:0;container-type:inline-size">
      <div style="position:relative;aspect-ratio:2.5/1;border-radius:22px;overflow:hidden;box-shadow:0 30px 60px -38px rgba(3,39,27,0.55)">
        <image-slot id="about-building-v2" src="/assets/about-building.jpg" shape="rounded" radius="22" placeholder="Noxtill office exterior photo" style="width:100%;height:100%"></image-slot>
      </div>
    </div>
    <div style="flex:1 1 360px;min-width:0">
      <span style="display:inline-flex;align-items:center;height:26px;padding:0 12px;border-radius:999px;background:#DBF5EC;color:#03271B;font-size:13px;font-weight:700">Our Story</span>
      <h2 id="story-title" style="margin-top:14px;font-size:clamp(28px,1.4vw + 16px,38px);line-height:1.1;font-weight:800;letter-spacing:-0.035em">Why We Built Noxtill</h2>
      <p style="margin-top:16px;font-size:16px;line-height:1.65;color:#34413C;text-wrap:pretty">Running a business today often means juggling multiple tools, disconnected data and manual processes. Information gets scattered, teams repeat work and it becomes harder to get a clear view of the business.</p>
      <p style="margin-top:14px;font-size:16px;line-height:1.65;color:#34413C;text-wrap:pretty">We built Noxtill to solve this — a single, connected system that brings your operations, customers and business data together, so you can run, manage and grow with more clarity and control.</p>
    </div>
  </div>
</section>

<section id="approach" data-screen-label="One Connected System" aria-labelledby="approach-title" style="padding-top:clamp(36px,4.5vw,56px)">
  <div style="width:100%;max-width:1320px;margin:0 auto;padding:0 clamp(20px,3vw,40px);display:flex;flex-wrap:wrap;align-items:center;gap:24px 48px">
    <div style="flex:1 1 340px;max-width:480px;min-width:0">
      <span style="display:inline-flex;align-items:center;height:26px;padding:0 12px;border-radius:999px;background:#DBF5EC;color:#03271B;font-size:13px;font-weight:700">Our Approach</span>
      <h2 id="approach-title" style="margin-top:14px;font-size:clamp(26px,1.2vw + 16px,34px);line-height:1.12;font-weight:800;letter-spacing:-0.035em">One Connected System.<br>One Clearer View.</h2>
      <p style="margin-top:16px;max-width:29em;font-size:16px;line-height:1.65;color:#34413C;text-wrap:pretty">Noxtill connects your key business operations through shared records and intelligent workflows. From customers and sales to inventory, finance and reporting, everything works together in one platform.</p>
    </div>
    <div style="flex:1.5 1 440px;min-width:0;container-type:inline-size">
      <div role="img" aria-label="Customers, sales, bookings, finance, inventory and reports connected around Noxtill" style="position:relative;width:100%;height:max(370px,46cqw)">
        <div style="position:absolute;left:50%;top:54%;width:78%;height:96%;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(closest-side,rgba(219,245,236,0.95),rgba(219,245,236,0.4) 55%,rgba(219,245,236,0))"></div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible;fill:none">
          <ellipse cx="50" cy="54" rx="48.5" ry="40" style="stroke:#CFE5D8;stroke-width:1;vector-effect:non-scaling-stroke;opacity:0.6"></ellipse>
          <ellipse cx="50" cy="54" rx="36" ry="30" style="stroke:#C4E0CF;stroke-width:1;vector-effect:non-scaling-stroke;opacity:0.8"></ellipse>
          <ellipse cx="50" cy="54" rx="23" ry="19" style="stroke:#B7D9C5;stroke-width:1;stroke-dasharray:2 5;vector-effect:non-scaling-stroke"></ellipse>
          <path d="M50 54L29.5 15" style="stroke:#8CCBA9;stroke-width:1.5;stroke-dasharray:4 5;stroke-linecap:round;vector-effect:non-scaling-stroke"></path><path d="M50 54L70.5 21" style="stroke:#8CCBA9;stroke-width:1.5;stroke-dasharray:4 5;stroke-linecap:round;vector-effect:non-scaling-stroke"></path><path d="M50 54L9.5 49" style="stroke:#8CCBA9;stroke-width:1.5;stroke-dasharray:4 5;stroke-linecap:round;vector-effect:non-scaling-stroke"></path><path d="M50 54L90.5 49" style="stroke:#8CCBA9;stroke-width:1.5;stroke-dasharray:4 5;stroke-linecap:round;vector-effect:non-scaling-stroke"></path><path d="M50 54L27 84" style="stroke:#8CCBA9;stroke-width:1.5;stroke-dasharray:4 5;stroke-linecap:round;vector-effect:non-scaling-stroke"></path><path d="M50 54L74 84" style="stroke:#8CCBA9;stroke-width:1.5;stroke-dasharray:4 5;stroke-linecap:round;vector-effect:non-scaling-stroke"></path>
        </svg>
        <div style="position:absolute;left:50%;top:54%;transform:translate(-50%,-50%);width:clamp(116px,21cqw,152px);aspect-ratio:1;border-radius:30%;padding:2px;background:linear-gradient(150deg,#3DDC93 0%,#14935F 45%,#084D3B 100%);box-shadow:0 0 0 12px rgba(15,122,78,0.07),0 0 0 26px rgba(15,122,78,0.04),0 30px 50px -20px rgba(3,39,27,0.55)">
          <div style="width:100%;height:100%;border-radius:29%;background:radial-gradient(120% 120% at 30% 10%,#FFFFFF 0%,#F3FBF7 55%,#DFF5EA 100%);display:flex;align-items:center;justify-content:center;box-shadow:inset 0 1px 0 #fff"><span style="position:relative;display:block;flex:none;width:64%;aspect-ratio:368/235;overflow:hidden"><img src="/assets/noxtill-logo-under-512kb.png" alt="" style="position:absolute;left:-19.02%;top:-60%;width:139.13%;max-width:none;height:auto"></span></div>
        </div>
        <div style="position:absolute;left:29.5%;top:15%;transform:translate(-50%,-50%);width:clamp(104px,18cqw,128px);padding:14px 8px 13px;display:flex;flex-direction:column;align-items:center;gap:9px;background:rgba(255,255,255,0.94);border:1px solid rgba(17,26,23,0.06);border-radius:20px;box-shadow:0 1px 2px rgba(3,39,27,0.05),0 18px 36px -16px rgba(3,39,27,0.24);font-size:14px;font-weight:700;color:#111A17"><span style="display:flex;align-items:center;justify-content:center;width:42px;height:42px;flex:none;border-radius:13px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg></span>Customers</div>
        <div style="position:absolute;left:70.5%;top:21%;transform:translate(-50%,-50%);width:clamp(104px,18cqw,128px);padding:14px 8px 13px;display:flex;flex-direction:column;align-items:center;gap:9px;background:rgba(255,255,255,0.94);border:1px solid rgba(17,26,23,0.06);border-radius:20px;box-shadow:0 1px 2px rgba(3,39,27,0.05),0 18px 36px -16px rgba(3,39,27,0.24);font-size:14px;font-weight:700;color:#111A17"><span style="display:flex;align-items:center;justify-content:center;width:42px;height:42px;flex:none;border-radius:13px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><circle cx="8" cy="21" r="1"></circle><circle cx="19" cy="21" r="1"></circle><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"></path></svg></span>Sales</div>
        <div style="position:absolute;left:max(58px,9.5%);top:49%;transform:translate(-50%,-50%);width:clamp(104px,18cqw,128px);padding:14px 8px 13px;display:flex;flex-direction:column;align-items:center;gap:9px;background:rgba(255,255,255,0.94);border:1px solid rgba(17,26,23,0.06);border-radius:20px;box-shadow:0 1px 2px rgba(3,39,27,0.05),0 18px 36px -16px rgba(3,39,27,0.24);font-size:14px;font-weight:700;color:#111A17"><span style="display:flex;align-items:center;justify-content:center;width:42px;height:42px;flex:none;border-radius:13px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M8 2v4"></path><path d="M16 2v4"></path><rect width="18" height="18" x="3" y="4" rx="2"></rect><path d="M3 10h18"></path><path d="m9 16 2 2 4-4"></path></svg></span>Bookings</div>
        <div style="position:absolute;left:min(calc(100% - 58px),90.5%);top:49%;transform:translate(-50%,-50%);width:clamp(104px,18cqw,128px);padding:14px 8px 13px;display:flex;flex-direction:column;align-items:center;gap:9px;background:rgba(255,255,255,0.94);border:1px solid rgba(17,26,23,0.06);border-radius:20px;box-shadow:0 1px 2px rgba(3,39,27,0.05),0 18px 36px -16px rgba(3,39,27,0.24);font-size:14px;font-weight:700;color:#111A17"><span style="display:flex;align-items:center;justify-content:center;width:42px;height:42px;flex:none;border-radius:13px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><rect width="20" height="14" x="2" y="5" rx="2"></rect><path d="M2 10h20"></path><path d="M6 15h4"></path></svg></span>Finance</div>
        <div style="position:absolute;left:27%;top:84%;transform:translate(-50%,-50%);width:clamp(104px,18cqw,128px);padding:14px 8px 13px;display:flex;flex-direction:column;align-items:center;gap:9px;background:rgba(255,255,255,0.94);border:1px solid rgba(17,26,23,0.06);border-radius:20px;box-shadow:0 1px 2px rgba(3,39,27,0.05),0 18px 36px -16px rgba(3,39,27,0.24);font-size:14px;font-weight:700;color:#111A17"><span style="display:flex;align-items:center;justify-content:center;width:42px;height:42px;flex:none;border-radius:13px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"></path><path d="m3.3 7 8.7 5 8.7-5"></path><path d="M12 22V12"></path></svg></span>Inventory</div>
        <div style="position:absolute;left:74%;top:84%;transform:translate(-50%,-50%);width:clamp(104px,18cqw,128px);padding:14px 8px 13px;display:flex;flex-direction:column;align-items:center;gap:9px;background:rgba(255,255,255,0.94);border:1px solid rgba(17,26,23,0.06);border-radius:20px;box-shadow:0 1px 2px rgba(3,39,27,0.05),0 18px 36px -16px rgba(3,39,27,0.24);font-size:14px;font-weight:700;color:#111A17"><span style="display:flex;align-items:center;justify-content:center;width:42px;height:42px;flex:none;border-radius:13px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><rect x="3" y="12" width="4.5" height="9" rx="2.25"></rect><rect x="9.75" y="7" width="4.5" height="14" rx="2.25"></rect><rect x="16.5" y="3" width="4.5" height="18" rx="2.25"></rect></svg></span>Reports</div>
      </div>
    </div>
  </div>
</section>

<section id="ai" data-screen-label="AI and Intelligence" aria-labelledby="ai-title" style="padding-top:clamp(36px,4.5vw,56px)">
  <div style="width:100%;max-width:1320px;margin:0 auto;padding:0 clamp(20px,3vw,40px)">
    <div style="background:linear-gradient(180deg,#F2F8F4 0%,#E8F2EC 100%);border:1px solid #DFEAE3;border-radius:28px;padding:clamp(18px,2.2vw,26px);display:flex;flex-wrap:wrap;align-items:center;gap:24px;box-shadow:inset 0 1px 0 rgba(255,255,255,0.85)">
      <h2 id="ai-title" style="flex:1 1 250px;padding:0 clamp(4px,1.4vw,20px);font-size:clamp(28px,1.3vw + 16px,36px);line-height:1.1;font-weight:800;letter-spacing:-0.035em">Intelligence<br>That Works for<br><span style="color:#084D3B">Your Business</span></h2>
      <div style="flex:3.2 1 560px;min-width:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:16px">
        <a href="/ai/phone-receptionist" style="position:relative;display:block;background:#fff;border:1px solid rgba(17,26,23,0.06);border-radius:20px;padding:22px 20px 24px;color:#111A17;box-shadow:0 1px 2px rgba(3,39,27,0.04),0 14px 30px -20px rgba(3,39,27,0.3);transition:transform .2s,box-shadow .2s,border-color .2s">
          <span style="display:flex;align-items:center;justify-content:center;width:48px;height:48px;flex:none;border-radius:14px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Zm0 0a9 9 0 1 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z"></path><path d="M21 16v2a4 4 0 0 1-4 4h-5"></path></svg></span>
          <span style="position:absolute;top:22px;right:20px;display:flex;color:#9AADA4"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M7 17 17 7"></path><path d="M8 7h9v9"></path></svg></span>
          <h3 style="margin-top:18px;font-size:16px;font-weight:800;letter-spacing:-0.01em">AI Receptionist</h3>
          <p style="margin-top:6px;font-size:14.5px;line-height:1.5;color:#34413C">Answer calls, book appointments and capture leads.</p>
        </a>
        <a href="/platform/automations-workflows" style="position:relative;display:block;background:#fff;border:1px solid rgba(17,26,23,0.06);border-radius:20px;padding:22px 20px 24px;color:#111A17;box-shadow:0 1px 2px rgba(3,39,27,0.04),0 14px 30px -20px rgba(3,39,27,0.3);transition:transform .2s,box-shadow .2s,border-color .2s">
          <span style="display:flex;align-items:center;justify-content:center;width:48px;height:48px;flex:none;border-radius:14px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"></path></svg></span>
          <span style="position:absolute;top:22px;right:20px;display:flex;color:#9AADA4"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M7 17 17 7"></path><path d="M8 7h9v9"></path></svg></span>
          <h3 style="margin-top:18px;font-size:16px;font-weight:800;letter-spacing:-0.01em">Automations</h3>
          <p style="margin-top:6px;font-size:14.5px;line-height:1.5;color:#34413C">Automate tasks, follow-ups and workflows.</p>
        </a>
        <a href="/ai/business-intelligence" style="position:relative;display:block;background:#fff;border:1px solid rgba(17,26,23,0.06);border-radius:20px;padding:22px 20px 24px;color:#111A17;box-shadow:0 1px 2px rgba(3,39,27,0.04),0 14px 30px -20px rgba(3,39,27,0.3);transition:transform .2s,box-shadow .2s,border-color .2s">
          <span style="display:flex;align-items:center;justify-content:center;width:48px;height:48px;flex:none;border-radius:14px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><rect x="3" y="12" width="4.5" height="9" rx="2.25"></rect><rect x="9.75" y="7" width="4.5" height="14" rx="2.25"></rect><rect x="16.5" y="3" width="4.5" height="18" rx="2.25"></rect></svg></span>
          <span style="position:absolute;top:22px;right:20px;display:flex;color:#9AADA4"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M7 17 17 7"></path><path d="M8 7h9v9"></path></svg></span>
          <h3 style="margin-top:18px;font-size:16px;font-weight:800;letter-spacing:-0.01em">Business Insights</h3>
          <p style="margin-top:6px;font-size:14.5px;line-height:1.5;color:#34413C">Understand performance and find growth opportunities.</p>
        </a>
        <a href="/ai/assistant" style="position:relative;display:block;background:#fff;border:1px solid rgba(17,26,23,0.06);border-radius:20px;padding:22px 20px 24px;color:#111A17;box-shadow:0 1px 2px rgba(3,39,27,0.04),0 14px 30px -20px rgba(3,39,27,0.3);transition:transform .2s,box-shadow .2s,border-color .2s">
          <span style="display:flex;align-items:center;justify-content:center;width:48px;height:48px;flex:none;border-radius:14px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M12 3c.5 5.5 3.5 8.5 9 9-5.5.5-8.5 3.5-9 9-.5-5.5-3.5-8.5-9-9 5.5-.5 8.5-3.5 9-9Z"></path></svg></span>
          <span style="position:absolute;top:22px;right:20px;display:flex;color:#9AADA4"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M7 17 17 7"></path><path d="M8 7h9v9"></path></svg></span>
          <h3 style="margin-top:18px;font-size:16px;font-weight:800;letter-spacing:-0.01em">AI Assistant</h3>
          <p style="margin-top:6px;font-size:14.5px;line-height:1.5;color:#34413C">Get answers, drafts and recommendations in your business context.</p>
        </a>
      </div>
    </div>
  </div>
</section>

<section id="industries" data-screen-label="Industries We Serve" aria-labelledby="ind-title" style="padding-top:clamp(36px,4.5vw,52px)">
  <div style="width:100%;max-width:1320px;margin:0 auto;padding:0 clamp(20px,3vw,40px);display:flex;flex-wrap:wrap;align-items:center;gap:24px 40px">
    <div style="flex:1 1 300px;max-width:440px;min-width:0">
      <span style="display:inline-flex;align-items:center;height:26px;padding:0 12px;border-radius:999px;background:#DBF5EC;color:#03271B;font-size:13px;font-weight:700">Who We Serve</span>
      <h2 id="ind-title" style="margin-top:12px;font-size:clamp(24px,0.8vw + 16px,30px);line-height:1.15;font-weight:800;letter-spacing:-0.035em">For Growing Businesses<br>to Established Enterprises</h2>
      <p style="margin-top:12px;font-size:15px;line-height:1.6;color:#34413C;text-wrap:pretty">Noxtill is designed for a wide range of industries and business sizes, from single-location businesses to multi-location teams and enterprises.</p>
    </div>
    <div style="flex:2.3 1 560px;min-width:0">
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(94px,1fr));gap:12px">
        <a href="/industries/retail-local-commerce" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:11px;min-height:118px;padding:16px 6px 14px;background:#fff;border:1px solid rgba(17,26,23,0.07);border-radius:18px;box-shadow:0 1px 2px rgba(3,39,27,0.04),0 12px 24px -18px rgba(3,39,27,0.35);color:#111A17;text-align:center;font-size:13.5px;font-weight:700;line-height:1.25;transition:transform .2s,border-color .2s,box-shadow .2s"><span style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;flex:none;border-radius:13px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"></path><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"></path><path d="M2 7h20"></path><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"></path></svg></span><span>Retail</span></a>
        <a href="/industries/restaurants-food" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:11px;min-height:118px;padding:16px 6px 14px;background:#fff;border:1px solid rgba(17,26,23,0.07);border-radius:18px;box-shadow:0 1px 2px rgba(3,39,27,0.04),0 12px 24px -18px rgba(3,39,27,0.35);color:#111A17;text-align:center;font-size:13.5px;font-weight:700;line-height:1.25;transition:transform .2s,border-color .2s,box-shadow .2s"><span style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;flex:none;border-radius:13px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"></path><path d="M7 2v20"></path><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"></path></svg></span><span>Restaurants</span></a>
        <a href="/industries/beauty-personal-care" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:11px;min-height:118px;padding:16px 6px 14px;background:#fff;border:1px solid rgba(17,26,23,0.07);border-radius:18px;box-shadow:0 1px 2px rgba(3,39,27,0.04),0 12px 24px -18px rgba(3,39,27,0.35);color:#111A17;text-align:center;font-size:13.5px;font-weight:700;line-height:1.25;transition:transform .2s,border-color .2s,box-shadow .2s"><span style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;flex:none;border-radius:13px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><circle cx="6" cy="6" r="3"></circle><path d="M8.12 8.12 12 12"></path><path d="M20 4 8.12 15.88"></path><circle cx="6" cy="18" r="3"></circle><path d="M14.8 14.8 20 20"></path></svg></span><span>Salons &amp;<br>Beauty</span></a>
        <a href="/industries/healthcare-clinics" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:11px;min-height:118px;padding:16px 6px 14px;background:#fff;border:1px solid rgba(17,26,23,0.07);border-radius:18px;box-shadow:0 1px 2px rgba(3,39,27,0.04),0 12px 24px -18px rgba(3,39,27,0.35);color:#111A17;text-align:center;font-size:13.5px;font-weight:700;line-height:1.25;transition:transform .2s,border-color .2s,box-shadow .2s"><span style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;flex:none;border-radius:13px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M11 2v2"></path><path d="M5 2v2"></path><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1"></path><path d="M8 15a6 6 0 0 0 12 0v-3"></path><circle cx="20" cy="10" r="2"></circle></svg></span><span>Healthcare<br>&amp; Clinics</span></a>
        <a href="/industries/home-field-services" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:11px;min-height:118px;padding:16px 6px 14px;background:#fff;border:1px solid rgba(17,26,23,0.07);border-radius:18px;box-shadow:0 1px 2px rgba(3,39,27,0.04),0 12px 24px -18px rgba(3,39,27,0.35);color:#111A17;text-align:center;font-size:13.5px;font-weight:700;line-height:1.25;transition:transform .2s,border-color .2s,box-shadow .2s"><span style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;flex:none;border-radius:13px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"></path><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path></svg></span><span>Home<br>Services</span></a>
        <a href="/industries/automotive" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:11px;min-height:118px;padding:16px 6px 14px;background:#fff;border:1px solid rgba(17,26,23,0.07);border-radius:18px;box-shadow:0 1px 2px rgba(3,39,27,0.04),0 12px 24px -18px rgba(3,39,27,0.35);color:#111A17;text-align:center;font-size:13.5px;font-weight:700;line-height:1.25;transition:transform .2s,border-color .2s,box-shadow .2s"><span style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;flex:none;border-radius:13px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8"></path><path d="M7 14h.01"></path><path d="M17 14h.01"></path><rect width="18" height="8" x="3" y="10" rx="2"></rect><path d="M5 18v2"></path><path d="M19 18v2"></path></svg></span><span>Automotive<br>Services</span></a>
        <a href="/industries" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:11px;min-height:118px;padding:16px 6px 14px;background:linear-gradient(180deg,#FFF9EF,#FFF1DC);border:1px solid #F3D9AE;border-radius:18px;box-shadow:0 1px 2px rgba(3,39,27,0.04),0 12px 24px -18px rgba(3,39,27,0.35);color:#111A17;text-align:center;font-size:13.5px;font-weight:700;line-height:1.25;transition:transform .2s,border-color .2s,box-shadow .2s"><span style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;flex:none;border-radius:13px;background:linear-gradient(180deg,#FFFFFF 0%,#FDE9C8 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(217,119,6,0.2),0 8px 16px -10px rgba(217,119,6,0.45);color:#D97706"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg></span><span>More<br>Industries</span></a>
      </div>
      <div style="margin-top:26px;height:1px;background:#E5EBE7"></div>
    </div>
  </div>
</section>

<section id="principles" data-screen-label="Our Principles" aria-labelledby="pr-title" style="padding-top:clamp(22px,2.6vw,30px)">
  <div style="width:100%;max-width:1320px;margin:0 auto;padding:0 clamp(20px,3vw,40px)">
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:20px 40px;padding-bottom:clamp(26px,3vw,36px);border-bottom:1px solid #E5EBE7">
      <div style="flex:1 1 220px;max-width:300px">
        <span style="display:inline-flex;align-items:center;height:26px;padding:0 12px;border-radius:999px;background:#DBF5EC;color:#03271B;font-size:13px;font-weight:700">Our Principles</span>
        <h2 id="pr-title" style="margin-top:12px;font-size:clamp(24px,0.8vw + 16px,30px);line-height:1.15;font-weight:800;letter-spacing:-0.035em">What Guides<br>Our Approach</h2>
      </div>
      <ul style="flex:3 1 540px;min-width:0;list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(clamp(clamp(19.9%,(540px - 100%) * 999,33.3%),(300px - 100%) * 999,100%),1fr));row-gap:20px;overflow:hidden">
        <li style="position:relative;display:flex;flex-direction:column;align-items:center;gap:12px;padding:8px 8px;text-align:center;font-size:14.5px;font-weight:700;line-height:1.3"><span style="display:flex;align-items:center;justify-content:center;width:52px;height:52px;flex:none;border-radius:16px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"></path><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"></path><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"></path></svg></span><span>One Source<br>of Truth</span></li>
        <li style="position:relative;display:flex;flex-direction:column;align-items:center;gap:12px;padding:8px 8px;text-align:center;font-size:14.5px;font-weight:700;line-height:1.3"><span style="display:flex;align-items:center;justify-content:center;width:52px;height:52px;flex:none;border-radius:16px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"></path><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"></path></svg></span><span>Simplicity<br>Without Compromise</span></li>
        <li style="position:relative;display:flex;flex-direction:column;align-items:center;gap:12px;padding:8px 8px;text-align:center;font-size:14.5px;font-weight:700;line-height:1.3"><span style="display:flex;align-items:center;justify-content:center;width:52px;height:52px;flex:none;border-radius:16px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"></path><path d="m9 12 2 2 4-4"></path></svg></span><span>Responsible<br>Intelligence</span></li>
        <li style="position:relative;display:flex;flex-direction:column;align-items:center;gap:12px;padding:8px 8px;text-align:center;font-size:14.5px;font-weight:700;line-height:1.3"><span style="display:flex;align-items:center;justify-content:center;width:52px;height:52px;flex:none;border-radius:16px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><circle cx="12" cy="7" r="3"></circle><path d="M6.5 20v-1.5A4.5 4.5 0 0 1 11 14h2a4.5 4.5 0 0 1 4.5 4.5V20"></path><circle cx="4.5" cy="9.5" r="2"></circle><path d="M1.5 18.5V18a3 3 0 0 1 3-3h.5"></path><circle cx="19.5" cy="9.5" r="2"></circle><path d="M22.5 18.5V18a3 3 0 0 0-3-3H19"></path></svg></span><span>Accountability<br>by Design</span></li>
        <li style="position:relative;display:flex;flex-direction:column;align-items:center;gap:12px;padding:8px 8px;text-align:center;font-size:14.5px;font-weight:700;line-height:1.3"><span style="display:flex;align-items:center;justify-content:center;width:52px;height:52px;flex:none;border-radius:16px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round"><path d="M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4Zm0 0c2 2.67 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.33-6 4Z"></path></svg></span><span>Built<br>to Adapt</span></li>
      </ul>
    </div>
  </div>
</section>

<section id="company" data-screen-label="Company Information" aria-labelledby="co-title" style="padding-top:clamp(28px,3.4vw,40px)">
  <div style="width:100%;max-width:1320px;margin:0 auto;padding:0 clamp(20px,3vw,40px)">
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:28px 48px;overflow:hidden">
      <div style="flex:1 1 300px;max-width:440px;min-width:0;container-type:inline-size">
        <div style="position:relative;aspect-ratio:2.75/1;border-radius:18px;overflow:hidden;box-shadow:0 22px 44px -32px rgba(3,39,27,0.5)">
          <image-slot id="company-phoenix-v2" src="/assets/phoenix-skyline.jpg" shape="rounded" radius="18" placeholder="Phoenix, Arizona skyline photo" style="width:100%;height:100%"></image-slot>
        </div>
      </div>
      <div style="flex:1.15 1 320px;min-width:0">
        <span style="display:inline-flex;align-items:center;height:26px;padding:0 12px;border-radius:999px;background:#DBF5EC;color:#03271B;font-size:13px;font-weight:700">Company Information</span>
        <h2 id="co-title" style="margin-top:12px;font-size:clamp(20px,0.5vw + 15px,24px);line-height:1.25;font-weight:800;letter-spacing:-0.025em">Noxtill LLC — Arizona, United States</h2>
        <p style="margin-top:10px;max-width:30em;font-size:15px;line-height:1.6;color:#34413C">Noxtill is a Domestic Limited Liability Company organized in Arizona, United States.</p>
      </div>
      <address style="position:relative;flex:1 1 300px;min-width:0;font-style:normal;display:grid;gap:12px;font-size:14.5px;font-weight:600;color:#111A17">
        <div style="display:flex;align-items:center;gap:12px"><span style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;flex:none;border-radius:10px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"></path><circle cx="12" cy="10" r="3"></circle></svg></span>4539 N 22ND ST STE R, Phoenix, AZ 85016, US</div>
        <a href="mailto:contact@noxtill.com" style="display:flex;align-items:center;gap:12px;color:#111A17"><span style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;flex:none;border-radius:10px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><rect width="20" height="16" x="2" y="4" rx="2"></rect><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path></svg></span>contact@noxtill.com</a>
        <a href="tel:+18089985302" style="display:flex;align-items:center;gap:12px;color:#111A17"><span style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;flex:none;border-radius:10px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg></span>+1 808 998 5302</a>
        <div style="display:flex;align-items:center;gap:12px"><span style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;flex:none;border-radius:10px;background:linear-gradient(180deg,#F4FCF8 0%,#DBF5EC 100%);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(15,122,78,0.13),0 8px 16px -10px rgba(15,122,78,0.5);color:#0F7A4E"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"></path><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"></path><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"></path><path d="M10 6h4"></path><path d="M10 10h4"></path><path d="M10 14h4"></path><path d="M10 18h4"></path></svg></span>Arizona ACC Business ID: 25117457</div>
      </address>
    </div>
  </div>
</section>

<section data-screen-label="Closing CTA" aria-labelledby="cta-title" style="margin-top:clamp(44px,5.5vw,68px);background-color:#03271B;background-image:radial-gradient(62% 100% at 100% 0%,rgba(20,147,95,0.45),rgba(20,147,95,0) 75%),radial-gradient(40% 90% at 70% 0%,rgba(8,77,59,0.6),rgba(8,77,59,0) 80%),repeating-linear-gradient(115deg,rgba(255,255,255,0.025) 0 1px,rgba(255,255,255,0) 1px 22px);border-radius:clamp(24px,3vw,40px) clamp(24px,3vw,40px) 0 0;color:#fff">
  <div style="width:100%;max-width:1320px;margin:0 auto;padding:0 clamp(20px,3vw,40px);padding-top:clamp(32px,4vw,48px);padding-bottom:clamp(32px,4vw,48px);display:flex;flex-wrap:wrap;align-items:center;gap:24px clamp(24px,3vw,40px)">
    <a href="/" aria-label="Noxtill home" style="display:flex;align-items:center;gap:12px;flex:none;padding-right:clamp(20px,3vw,40px);border-right:1px solid rgba(255,255,255,0.18);color:#fff">
      <span style="display:flex;align-items:center;justify-content:center;width:54px;height:54px;border-radius:16px;background:linear-gradient(180deg,#FFFFFF 0%,#E8F8F0 100%);box-shadow:0 10px 24px -10px rgba(0,0,0,0.55),inset 0 -1px 0 rgba(8,77,59,0.12)"><span style="position:relative;display:block;flex:none;width:36px;aspect-ratio:368/235;overflow:hidden"><img src="/assets/noxtill-logo-under-512kb.png" alt="" style="position:absolute;left:-19.02%;top:-60%;width:139.13%;max-width:none;height:auto"></span></span>
      <span style="font-size:31px;font-weight:800;letter-spacing:-0.04em;line-height:1">Noxtill</span>
    </a>
    <div style="flex:1 1 340px;min-width:0">
      <h2 id="cta-title" style="font-size:clamp(21px,0.7vw + 15px,27px);line-height:1.2;font-weight:800;letter-spacing:-0.025em;color:#fff">A More Connected Way to Run Your Business</h2>
      <p style="margin-top:8px;font-size:15px;line-height:1.55;color:rgba(255,255,255,0.86)">Explore Noxtill and see how it can bring your operations, teams and growth together.</p>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:12px 16px">
      <a href="/platform" style="display:inline-flex;align-items:center;gap:10px;height:52px;padding:0 24px;border-radius:11px;background:#fff;color:#084D3B;font-size:15.5px;font-weight:700;box-shadow:0 12px 26px -14px rgba(0,0,0,0.6);transition:background .18s,transform .18s">Explore the Platform<svg viewBox="0 0 24 24" aria-hidden="true" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg></a>
      <a href="/book-a-demo" style="display:inline-flex;align-items:center;gap:10px;height:52px;padding:0 22px;border-radius:11px;border:1.5px solid rgba(255,255,255,0.55);color:#fff;font-size:15.5px;font-weight:700;transition:background .18s,border-color .18s"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M8 2v4"></path><path d="M16 2v4"></path><rect width="18" height="18" x="3" y="4" rx="2"></rect><path d="M3 10h18"></path><path d="M8 14h.01"></path><path d="M12 14h.01"></path><path d="M16 14h.01"></path><path d="M8 18h.01"></path><path d="M12 18h.01"></path></svg>Book a Demo</a>
    </div>
  </div>
</section>
`;

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main id="main" dangerouslySetInnerHTML={{ __html: MAIN_HTML }} />
      <SiteFooter />
    </>
  );
}
