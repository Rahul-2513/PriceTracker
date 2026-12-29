import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

function Privacy() {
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
              Privacy Policy
            </h1>
            <p className="text-sm text-zinc-500">
              Last updated: January 12, 2026
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs p-6 sm:p-10 space-y-8">
            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                1. Information We Collect
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed mb-3">
                We collect information that you provide directly to us, including:
              </p>
              <ul className="space-y-2 text-sm text-zinc-600 list-disc pl-5">
                <li>Account information (name, email, password)</li>
                <li>Product tracking preferences and alerts</li>
                <li>Usage data and analytics</li>
                <li>Communication preferences</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                2. How We Use Your Information
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed mb-3">
                We use the information we collect to:
              </p>
              <ul className="space-y-2 text-sm text-zinc-600 list-disc pl-5">
                <li>Provide and maintain our price tracking services</li>
                <li>Send you price alerts and notifications</li>
                <li>Improve and personalize your experience</li>
                <li>Communicate with you about updates and features</li>
                <li>Analyze usage patterns to enhance our service</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                3. Information Sharing
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed mb-3">
                We do not sell your personal information. We may share your information only in the following circumstances:
              </p>
              <ul className="space-y-2 text-sm text-zinc-600 list-disc pl-5">
                <li>With your consent</li>
                <li>To comply with legal obligations</li>
                <li>To protect our rights and prevent fraud</li>
                <li>With service providers who assist in our operations</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                4. Data Security
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                We implement appropriate technical and organizational measures to protect your personal information against unauthorized access, alteration, disclosure, or destruction. However, no method of transmission over the Internet is 100% secure.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                5. Cookies and Tracking
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                We use cookies and similar tracking technologies to track activity on our service and store certain information. You can instruct your browser to refuse all cookies or to indicate when a cookie is being sent.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                6. Your Rights
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed mb-3">
                You have the right to:
              </p>
              <ul className="space-y-2 text-sm text-zinc-600 list-disc pl-5">
                <li>Access and receive a copy of your personal data</li>
                <li>Correct inaccurate or incomplete data</li>
                <li>Request deletion of your data</li>
                <li>Opt-out of marketing communications</li>
                <li>Lodge a complaint with a supervisory authority</li>
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                7. Children's Privacy
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Our Service is not intended for children under 13 years of age. We do not knowingly collect personal information from children under 13.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                8. Changes to This Policy
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                We may update our Privacy Policy from time to time. We will notify you of any changes by posting the new Privacy Policy on this page and updating the "Last Updated" date.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-semibold text-zinc-900 mb-3">
                9. Contact Us
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                If you have any questions about this Privacy Policy, please contact us through our Contact page.
              </p>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default Privacy;
