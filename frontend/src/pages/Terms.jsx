import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

function Terms() {
  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 text-zinc-900">
      <Navbar />

      <main className="grow py-16 md:py-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-10">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 mb-3">
              Legal
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 mb-2">
              Terms &amp; Conditions
            </h1>
            <p className="text-sm text-zinc-500">
              Last updated: January 12, 2026
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs p-6 sm:p-10 space-y-8">
            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                1. Acceptance of Terms
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                By accessing and using Smart Price Tracker ("the Service"), you accept and agree to be bound by the terms and provision of this agreement. If you do not agree to these terms, please do not use our service.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                2. Description of Service
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Smart Price Tracker provides price tracking and comparison services for various online retailers. We monitor product prices and send alerts when prices change based on user preferences.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                3. User Accounts
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed mb-3">
                To use certain features of the Service, you must register for an account. You agree to:
              </p>
              <ul className="space-y-2 text-sm text-zinc-600 list-disc pl-5">
                <li>Provide accurate and complete information</li>
                <li>Maintain the security of your password</li>
                <li>Accept responsibility for all activities under your account</li>
                <li>Notify us immediately of any unauthorized use</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                4. Acceptable Use
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed mb-3">
                You agree not to:
              </p>
              <ul className="space-y-2 text-sm text-zinc-600 list-disc pl-5">
                <li>Use the Service for any illegal purpose</li>
                <li>Attempt to gain unauthorized access to any portion of the Service</li>
                <li>Interfere with or disrupt the Service or servers</li>
                <li>Use automated systems to access the Service excessively</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                5. Price Accuracy
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                While we strive to provide accurate price information, we cannot guarantee that all prices displayed are current or error-free. Users should verify prices directly with retailers before making purchases.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                6. Limitation of Liability
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Smart Price Tracker shall not be liable for any indirect, incidental, special, consequential, or punitive damages resulting from your use of or inability to use the Service.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                7. Changes to Terms
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                We reserve the right to modify these terms at any time. Continued use of the Service after changes constitutes acceptance of the modified terms.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                8. Contact Information
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                If you have any questions about these Terms &amp; Conditions, please contact us through our Contact page.
              </p>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default Terms;
