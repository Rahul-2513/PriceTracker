import { Link } from "react-router-dom";
import { useEffect } from "react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

function LandingPage() {
  const scrollToFeatures = () => {
    const featuresSection = document.getElementById("features");
    if (featuresSection) {
      featuresSection.scrollIntoView({ behavior: "smooth" });
    }
  };

  useEffect(() => {
    const observerOptions = {
      threshold: 0.1,
      rootMargin: "0px 0px -80px 0px",
    };

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("animate-in");
        }
      });
    }, observerOptions);

    const elements = document.querySelectorAll(".fade-in-section");
    elements.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
    };
  }, []);

  const features = [
    {
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
        </svg>
      ),
      title: "Automated Price Tracking",
      description:
        "Paste any supported product URL and automatically monitor price changes and stock availability on a schedule.",
    },
    {
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
        </svg>
      ),
      title: "Target Price Alerts",
      description:
        "Set your ideal target price for any tracked item and see immediately when the price drops to or below it.",
    },
    {
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
        </svg>
      ),
      title: "Cross-Platform Matching",
      description:
        "Find the same product across Amazon, Flipkart, and eBay using text and image similarity matching to spot lower prices.",
    },
    {
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18 9 11.25l4.306 4.306a11.95 11.95 0 0 1 5.814-5.518l2.74-1.22m0 0-5.94-2.281m5.94 2.28-2.28 5.941" />
        </svg>
      ),
      title: "Price History Charts",
      description:
        "Track historical high, low, and average prices for monitored products so you buy with confidence.",
    },
  ];

  const platforms = [
    { name: "Amazon", description: "Automated product scraping & price monitoring" },
    { name: "Flipkart", description: "Real-time listing checks & alert matching" },
    { name: "eBay", description: "Cross-platform search & comparison" },
  ];

  const steps = [
    {
      number: "01",
      title: "Paste a product URL",
      description:
        "Drop a link from Amazon, Flipkart, or eBay. We extract the product details, current price, and image automatically.",
    },
    {
      number: "02",
      title: "Set your target price",
      description:
        "Define the price you want to pay and optionally compare matching listings on other supported stores.",
    },
    {
      number: "03",
      title: "Get notified on drops",
      description:
        "Our scheduler keeps checking prices in the background and surfaces triggered drops in your alerts feed.",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 text-zinc-900">
      <Navbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-zinc-200/80 bg-white">
        <div className="absolute inset-0 bg-grid-pattern [mask-image:radial-gradient(ellipse_at_top,white,transparent_75%)] pointer-events-none" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[720px] h-[340px] bg-indigo-500/8 blur-3xl rounded-full pointer-events-none" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-20 md:pt-28 md:pb-24">
          <div className="max-w-3xl mx-auto text-center animate-fade-in-up">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200/70 text-indigo-700 text-xs font-medium mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
              Automated monitoring across Amazon, Flipkart &amp; eBay
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-zinc-950 leading-[1.08] mb-5">
              Never overpay again with smart price tracking
            </h1>

            <p className="text-base sm:text-lg text-zinc-600 leading-relaxed max-w-2xl mx-auto mb-8">
              Monitor products across major e-commerce platforms, compare matching listings
              side by side, and receive alerts the moment prices hit your target.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center items-center">
              <Link
                to="/signup"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium rounded-lg shadow-sm transition-all"
              >
                Start tracking free
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
                </svg>
              </Link>
              <button
                onClick={scrollToFeatures}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-white hover:bg-zinc-50 text-zinc-700 text-sm font-medium rounded-lg border border-zinc-200 shadow-xs transition-all cursor-pointer"
              >
                Explore features
              </button>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-zinc-500">
              <span className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
                Free to get started
              </span>
              <span className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
                No credit card required
              </span>
              <span className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
                Cross-platform comparison
              </span>
            </div>
          </div>

          {/* Product Dashboard Preview Frame */}
          <div className="mt-14 max-w-5xl mx-auto animate-fade-in-up animation-delay-200">
            <div className="rounded-2xl border border-zinc-200 bg-white shadow-xl shadow-zinc-200/60 overflow-hidden">
              {/* Browser Window Bar */}
              <div className="h-10 px-4 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-300" />
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-300" />
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-300" />
                </div>
                <div className="px-3 py-0.5 rounded-md bg-white border border-zinc-200 text-[11px] text-zinc-500 font-medium">
                  Workspace Preview — Dashboard
                </div>
                <div className="w-10" />
              </div>

              {/* Preview Body */}
              <div className="grid grid-cols-1 md:grid-cols-12 bg-zinc-50/70">
                {/* Mini Sidebar */}
                <div className="hidden md:flex md:col-span-3 flex-col border-r border-zinc-200 bg-white p-4 space-y-1.5">
                  <div className="flex items-center gap-2 px-2 py-1.5 mb-2">
                    <div className="w-5 h-5 rounded bg-zinc-900" />
                    <div className="text-xs font-semibold text-zinc-900">Price Tracker</div>
                  </div>
                  <div className="px-2.5 py-2 rounded-lg bg-zinc-100 text-xs font-medium text-zinc-900 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-sm bg-indigo-600" /> Overview
                  </div>
                  <div className="px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-500 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-sm bg-zinc-300" /> Trackers
                  </div>
                  <div className="px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-500 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-sm bg-zinc-300" /> Notifications
                  </div>
                  <div className="px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-500 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-sm bg-zinc-300" /> Library
                  </div>
                </div>

                {/* Mini Main Content */}
                <div className="md:col-span-9 p-5 sm:p-6 space-y-5">
                  {/* Search Preview */}
                  <div className="flex gap-2">
                    <div className="flex-1 h-9 rounded-lg bg-white border border-zinc-200 px-3 flex items-center text-xs text-zinc-400">
                      Paste Amazon, Flipkart, or eBay product URL...
                    </div>
                    <div className="h-9 px-4 rounded-lg bg-zinc-900 text-white text-xs font-medium flex items-center">
                      Track URL
                    </div>
                  </div>

                  {/* Preview KPI Row */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl bg-white border border-zinc-200/80 p-3.5">
                      <div className="text-[11px] font-medium text-zinc-500">Tracked Items</div>
                      <div className="mt-1 text-lg font-semibold text-zinc-900">Automated</div>
                    </div>
                    <div className="rounded-xl bg-white border border-zinc-200/80 p-3.5">
                      <div className="text-[11px] font-medium text-zinc-500">Price Alerts</div>
                      <div className="mt-1 text-lg font-semibold text-emerald-600">Real-time</div>
                    </div>
                    <div className="rounded-xl bg-white border border-zinc-200/80 p-3.5">
                      <div className="text-[11px] font-medium text-zinc-500">Platforms</div>
                      <div className="mt-1 text-lg font-semibold text-indigo-600">3 Stores</div>
                    </div>
                  </div>

                  {/* Preview Feature Visual Row */}
                  <div className="rounded-xl bg-white border border-zinc-200/80 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-semibold text-zinc-900">Cross-Platform Price Comparison</span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Alert Ready
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {platforms.map((p) => (
                        <div key={p.name} className="rounded-lg bg-zinc-50 border border-zinc-200/70 p-3">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-semibold text-zinc-900">{p.name}</span>
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          </div>
                          <div className="h-2 w-2/3 rounded bg-zinc-200 mb-1.5" />
                          <div className="h-2 w-1/2 rounded bg-indigo-200" />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Platforms */}
      <section className="py-12 border-b border-zinc-200/80 bg-zinc-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-center text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-8">
            Supported E-Commerce Platforms
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-4xl mx-auto">
            {platforms.map((platform) => (
              <div
                key={platform.name}
                className="flex items-center gap-3.5 rounded-xl bg-white border border-zinc-200/80 px-5 py-4 shadow-xs"
              >
                <div className="w-9 h-9 rounded-lg bg-zinc-100 flex items-center justify-center text-sm font-bold text-zinc-800 shrink-0">
                  {platform.name[0]}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-900">{platform.name}</div>
                  <div className="text-xs text-zinc-500 truncate">{platform.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-20 md:py-24 bg-white border-b border-zinc-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-14 fade-in-section opacity-0 translate-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 mb-3">
              Features
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 mb-4">
              Everything you need to track prices and save smarter
            </h2>
            <p className="text-base text-zinc-600 leading-relaxed">
              Designed for clarity and speed — monitor products, compare stores, and act on real price drops without juggling tabs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {features.map((feature, index) => (
              <div
                key={index}
                className="group rounded-2xl bg-zinc-50/60 hover:bg-white border border-zinc-200/80 hover:border-zinc-300 p-6 transition-all duration-200 hover:shadow-md"
              >
                <div className="w-10 h-10 rounded-xl bg-white border border-zinc-200 shadow-xs flex items-center justify-center text-zinc-700 group-hover:text-indigo-600 group-hover:border-indigo-200 transition-colors mb-5">
                  {feature.icon}
                </div>
                <h3 className="text-base font-semibold text-zinc-900 mb-2">
                  {feature.title}
                </h3>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section className="py-20 md:py-24 bg-zinc-50 border-b border-zinc-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14 fade-in-section opacity-0 translate-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 mb-3">
              How it works
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 mb-4">
              Start tracking in three simple steps
            </h2>
            <p className="text-base text-zinc-600">
              No browser extensions or manual spreadsheets required.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {steps.map((step) => (
              <div
                key={step.number}
                className="rounded-2xl bg-white border border-zinc-200/80 p-7 shadow-xs"
              >
                <div className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 text-xs font-semibold mb-5">
                  Step {step.number}
                </div>
                <h3 className="text-lg font-semibold text-zinc-900 mb-2.5">
                  {step.title}
                </h3>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Value Proposition Section */}
      <section className="py-20 md:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-zinc-950 text-white px-8 py-14 sm:px-14 sm:py-16 relative overflow-hidden">
            <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-indigo-600/20 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-indigo-500/15 blur-3xl pointer-events-none" />

            <div className="relative max-w-2xl mx-auto text-center">
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight mb-4">
                Ready to stop checking prices manually?
              </h2>
              <p className="text-base text-zinc-400 leading-relaxed mb-8">
                Create a free account to monitor your favorite products, compare prices
                across Amazon, Flipkart, and eBay, and catch every drop in one dashboard.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Link
                  to="/signup"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-white hover:bg-zinc-100 text-zinc-950 text-sm font-medium rounded-lg shadow-sm transition-colors"
                >
                  Create free account
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
                  </svg>
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center px-6 py-3 bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium rounded-lg border border-zinc-800 transition-colors"
                >
                  Sign in
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}

export default LandingPage;
