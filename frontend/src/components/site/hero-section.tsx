import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Sprout } from "lucide-react";

const TRUST_POINTS = ["Everything connected", "Save time with AI", "Built for businesses of all sizes"];

export function HeroSection() {
  return (
    <section aria-labelledby="home-hero-title" data-dc-native className="relative isolate overflow-hidden bg-[#e7f8f0]">
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(42% 70% at 76% 44%, rgba(170, 248, 220, .72), transparent 76%), radial-gradient(28% 54% at 100% 72%, rgba(118, 230, 186, .44), transparent 80%)",
        }}
        aria-hidden
      />

      <div className="mx-auto grid max-w-[1536px] items-center gap-6 px-5 py-6 sm:px-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:py-4">
        <div className="relative z-10 max-w-[620px]">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#d4e2db] bg-white/90 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.035em] text-[#0c4b3b] sm:text-[12px]">
            <Sprout className="h-4 w-4" aria-hidden strokeWidth={2} />
            AI-powered business operating system
          </div>

          <h1
            id="home-hero-title"
            className="mt-4 font-display text-[clamp(32px,3.35vw,52px)] font-extrabold leading-[1.1] tracking-[-0.035em] text-[#17211d]"
          >
            Run Your Entire Business in{" "}
            <span className="text-[#08764e]">One Connected Intelligent Operating System.</span>
          </h1>

          <p className="mt-4 max-w-[520px] text-[16px] leading-[1.55] text-[#40554d]">
            AI-powered business management software for sales, customers, bookings, payments, inventory,
            staff and marketing — all in one place.
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/book-a-demo"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#08764e] px-6 text-[14px] font-semibold text-white! transition-colors hover:bg-[#0c5945]"
            >
              Book a Free Demo <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href="/platform"
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#d4e2db] bg-white px-6 text-[14px] font-semibold text-[#17211d] transition-colors hover:bg-[#f2f8f4]"
            >
              Explore the Platform
            </Link>
          </div>

          <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-[12px] font-medium text-[#17211d]">
            {TRUST_POINTS.map((point) => (
              <li key={point} className="inline-flex items-center gap-1.5">
                <span className="inline-flex h-5 w-5 flex-none items-center justify-center rounded-full bg-[#08764e] text-white">
                  <Check className="h-3 w-3" aria-hidden strokeWidth={2.6} />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto w-full max-w-[900px] lg:mt-0">
          <Image
            src="/marketing/hb/assets/home/noxtill-business-management-software-dashboard.webp"
            alt="Noxtill business dashboard on a laptop and phone, showing sales, bookings, products and AI insights"
            width={1600}
            height={1010}
            priority
            sizes="(max-width: 1023px) 100vw, 56vw"
            className="h-auto w-full object-contain"
            style={{
              maskImage:
                "linear-gradient(90deg, transparent 0%, #000 7%, #000 95%, transparent 100%), linear-gradient(180deg, transparent 0%, #000 7%, #000 95%, transparent 100%)",
              maskComposite: "intersect",
            }}
          />
        </div>
      </div>
    </section>
  );
}
