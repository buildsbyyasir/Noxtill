import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Sprout } from "lucide-react";

const TRUST_POINTS = ["Everything connected", "Save time with AI", "Built for businesses of all sizes"];

export function HeroSection() {
  return (
    <section aria-labelledby="home-hero-title" data-dc-native className="relative isolate overflow-hidden bg-[#f8f6f0]">
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(42% 70% at 76% 44%, rgba(170, 248, 220, .72), transparent 76%), radial-gradient(28% 54% at 100% 72%, rgba(118, 230, 186, .44), transparent 80%)",
        }}
        aria-hidden
      />

      <div className="mx-auto grid max-w-[1680px] items-center gap-x-10 px-5 py-9 sm:px-8 sm:py-12 lg:min-h-[650px] lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-x-6 lg:px-8 lg:py-10 xl:px-10">
        <div className="relative z-10 max-w-[690px]">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#d4e2db] bg-white/90 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.035em] text-[#0c4b3b] sm:text-[12px]">
            <Sprout className="h-4 w-4" aria-hidden strokeWidth={2} />
            AI-powered business operating system
          </div>

          <h1
            id="home-hero-title"
            className="mt-6 text-balance font-display text-[clamp(38px,4.2vw,60px)] font-extrabold leading-[1.06] tracking-[-0.045em] text-[#17211d]"
          >
            <span className="block">AI Business Operating</span>
            <span className="block">System</span>
            <span className="block">
              for <span className="text-[#0c5945]">Growing Businesses.</span>
            </span>
          </h1>

          <p className="mt-5 max-w-[620px] text-[16px] leading-[1.55] text-[#53635c] sm:text-[18px]">
            Run your entire business in one connected, intelligent operating system. AI-powered business management
            software for sales, customers, bookings, payments, inventory, staff and marketing — all in one place.
          </p>

          <ul className="mt-6 flex flex-col gap-3 text-[15px] font-medium text-[#17211d] sm:text-[16px]">
            {TRUST_POINTS.map((point) => (
              <li key={point} className="inline-flex items-center gap-3">
                <span className="inline-flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[#0c4b3b] text-white">
                  <Check className="h-4 w-4" aria-hidden strokeWidth={2.6} />
                </span>
                {point}
              </li>
            ))}
          </ul>

          <div className="mt-7">
            <Link
              href="/book-a-demo"
              className="inline-flex min-h-[54px] items-center justify-center gap-3 rounded-xl border border-[#d4e2db] bg-white px-8 text-[16px] font-semibold text-[#17211d] shadow-sm transition-colors hover:bg-[#f2f8f4]"
            >
              Book a Demo <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>

          <p className="mt-4 inline-flex items-center gap-2 text-[14px] text-[#53635c]">
            <Sprout className="h-4 w-4 text-[#0c4b3b]" aria-hidden />
            14-day free trial. No credit card required.
          </p>
        </div>

        <div className="relative mx-auto mt-6 w-full max-w-[900px] lg:mt-0">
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
