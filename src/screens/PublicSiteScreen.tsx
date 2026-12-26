import { useEffect, useState, type FormEvent } from 'react';
import { Badge, Btn, Card, Field, Notice, inputCls } from '../components/ui';
import { fetchPublicAccess, submitContact } from '../lib/store';
import type { AccessInfo, Pricing } from '../types';

type PublicPage = 'welcome' | 'privacy' | 'terms' | 'support' | 'download';

const NAV: { page: PublicPage; label: string }[] = [
  { page: 'welcome', label: 'Overview' },
  { page: 'download', label: 'Download' },
  { page: 'support', label: 'Support' },
];

const FEATURES = [
  { title: 'Interactive 360° anatomy', text: 'Male and female muscular anatomy with separate selectable muscles, search, deep layers, skeleton and combined views. The female model includes separate volumetric breast tissue that you can hide to study the chest wall.' },
  { title: 'Complete exercise library', text: '149 exercises with primary and secondary muscles, equipment, difficulty, step-by-step execution, breathing guidance, common mistakes, safety notes and alternatives. Filter by region, muscle, equipment, difficulty and goal.' },
  { title: 'Workout planning and logging', text: 'Push / pull / legs, upper / lower, full body, bro split, home, bodyweight and custom routines. Log sets, reps, weight, RPE or reps in reserve, warm-up sets, notes and rest timers. Save, resume and finish sessions.' },
  { title: 'Offline-first logging', text: 'Log workouts without a connection. Unsynced sessions stay on your device and sync to your account when the connection returns, without duplicates.' },
  { title: 'Progress that uses real data', text: 'Body weight, measurements, estimated one-rep max, volume, personal records, calendar, streaks and muscle-group contributions. Every number comes from your own logs.' },
  { title: 'Muscle balance heatmap', text: 'A 3D training heatmap turns your logged sets into a clear view of trained, under-trained and neglected muscles. It is a training guide, not a medical diagnosis.' },
  { title: 'Adaptive coach and Pro analytics', text: 'Explainable recommendations from your own workouts, check-ins and body weight. Muscle intelligence, progressive overload advice, advanced recovery trends and weekly and monthly reports.' },
  { title: 'Nutrition and recovery tools', text: 'Food logging with macros, a budget meal planner, recovery check-ins and an honest estimated recovery score.' },
  { title: 'Gym Buddies and challenges', text: 'Find friends by username or invite link, share selected progress, join weekly challenges and leaderboards, send encouragement and control your privacy.' },
];

const FAQ = [
  { q: 'Is STRIVE free?', a: 'Yes. All Free and STRIVE Pro features are free for everyone during the initial launch (Open Access Mode). There are no ads, no payment details and no trial expiry date.' },
  { q: 'Do I need to create an account?', a: 'You can continue as a guest, but guest accounts stay in the current browser session. Register with an email to keep your data and connect with Gym Buddies.' },
  { q: 'Is the anatomy model medical-grade?', a: 'No. STRIVE is an educational fitness product. The models are study meshes, not expert-reviewed, and STRIVE does not give medical advice, diagnosis or treatment.' },
  { q: 'Can I use STRIVE offline?', a: 'Yes. Exercise instructions, saved routines, workout logging, rest timers and recent history work from your device. Pending workouts sync when you are back online.' },
  { q: 'Who can see my body data?', a: 'Nobody by default. Body weight, measurements, photos, nutrition and recovery logs are private. Gym Buddies only see the stats you choose to share.' },
  { q: 'How do I delete my account?', a: 'Open Profile and choose Delete account. This permanently removes your account and personal training data from STRIVE.' },
];

const COMPARE = [
  { label: '360° male and female anatomy', free: true, pro: true },
  { label: 'Exercise library and instructions', free: true, pro: true },
  { label: 'Workout logging, history and PRs', free: true, pro: true },
  { label: 'Basic progress graphs and calendar', free: true, pro: true },
  { label: 'Basic muscle balance heatmap', free: true, pro: true },
  { label: 'Up to 3 custom routines', free: true, pro: true },
  { label: 'Gym Buddies (1 free, unlimited Pro)', free: false, pro: true },
  { label: 'Adaptive coach plan changes', free: false, pro: true },
  { label: 'Advanced muscle intelligence', free: false, pro: true },
  { label: 'Budget meal planner', free: false, pro: true },
  { label: 'Detailed recovery trends', free: false, pro: true },
  { label: 'Private progress photos', free: false, pro: true },
  { label: 'Weekly and monthly reports', free: false, pro: true },
  { label: 'Custom challenge types', free: false, pro: true },
];

const WP = 'mx-auto w-full max-w-5xl px-4 py-8 sm:px-6';

function SiteChrome({ page, children }: { page: PublicPage; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-ink text-bone">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-ink/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
          <a href="#/welcome" className="flex items-center gap-2">
            <img src="/strive-logo.webp" alt="" className="h-9 w-9 rounded-lg object-cover" />
            <span className="font-display text-2xl font-extrabold tracking-wide">STRIVE</span>
          </a>
          <nav className="ml-auto hidden items-center gap-1 sm:flex" aria-label="Website navigation">
            {NAV.map((n) => (
              <a key={n.page} href={`#/${n.page}`} className={`rounded-lg px-3 py-2 text-xs font-semibold ${page === n.page ? 'bg-lime/15 text-lime' : 'text-silver hover:text-bone'}`}>{n.label}</a>
            ))}
          </nav>
          <a href="#/home" className="ml-auto rounded-xl bg-lime px-3 py-2 text-xs font-bold text-ink sm:ml-2">Open app</a>
        </div>
      </header>
      <main>{children}</main>
      <footer className="mt-10 border-t border-line/70 bg-carbon">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-6 text-xs text-steel sm:flex-row sm:items-center sm:px-6">
          <div>
            <p className="font-display text-lg font-extrabold tracking-wide text-bone">STRIVE</p>
            <p className="text-lime">No More Excuses.</p>
          </div>
          <nav className="flex flex-wrap gap-x-4 gap-y-2 sm:ml-auto" aria-label="Footer">
            <a className="hover:text-bone" href="#/welcome">Overview</a>
            <a className="hover:text-bone" href="#/download">Download</a>
            <a className="hover:text-bone" href="#/privacy">Privacy policy</a>
            <a className="hover:text-bone" href="#/terms">Terms of service</a>
            <a className="hover:text-bone" href="#/support">Support</a>
            <a className="hover:text-bone" href="#/home">Open app</a>
          </nav>
        </div>
        <p className="mx-auto max-w-5xl px-4 pb-6 text-[11px] leading-relaxed text-steel sm:px-6">STRIVE gives general fitness and educational information, not medical advice. Stop any exercise that causes sharp pain and speak to a health professional when needed.</p>
      </footer>
    </div>
  );
}

function LegalNote() {
  return <Notice tone="info">This page describes how the STRIVE web application works today. It is a product policy, not legal advice. The owner should have a lawyer review it before commercial launch.</Notice>;
}

export default function PublicSiteScreen({ page }: { page: PublicPage }) {
  const [access, setAccess] = useState<AccessInfo | null>(null);
  const [pricing, setPricing] = useState<Pricing | null>(null);

  useEffect(() => {
    let live = true;
    fetchPublicAccess().then((res) => { if (live) { setAccess(res.access); setPricing(res.pricing); } }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  if (page === 'privacy') {
    return (
      <SiteChrome page={page}>
        <div className={WP}>
          <h1 className="font-display text-4xl font-extrabold uppercase tracking-wide">Privacy policy</h1>
          <p className="mt-2 text-sm text-silver">Last updated: 26 December 2026</p>
          <div className="mt-5 space-y-4" />
          <div className="mt-4 grid gap-4">
            <Card><h2 className="font-display text-xl font-bold uppercase">1. What STRIVE stores</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-silver">
                <li>Account details: name, username, email address and a one-way password hash. Guest accounts have no email.</li>
                <li>Profile and preferences you enter: age, gender, height, weight, goal, experience, equipment, training days, session length, limitations and nutrition preferences.</li>
                <li>Training records: workout sessions, exercises, sets, weights, reps, RPE, personal records, body weight, measurements, nutrition and recovery check-ins.</li>
                <li>Optional progress photos and Gym Buddy connections, challenges and activity you choose to share.</li>
                <li>Basic feature usage counters and feedback you send, for product improvement.</li>
              </ul>
            </Card>
            <Card><h2 className="font-display text-xl font-bold uppercase">2. How the data is used</h2>
              <p className="mt-2 text-xs leading-relaxed text-silver">Your data is used only to run STRIVE for you: to show your history, calculate progress and muscle balance estimates, generate your plan, sync between devices and show your own stats. STRIVE does not sell personal data and does not use it for third-party advertising.</p>
            </Card>
            <Card><h2 className="font-display text-xl font-bold uppercase">3. What other people can see</h2>
              <p className="mt-2 text-xs leading-relaxed text-silver">Body weight, body measurements, progress photos, nutrition and recovery notes are private. Only you can read them. Gym Buddies see shared summaries only when you allow activity sharing: workout count, consistency, estimated strength improvement, muscle coverage and personal-record count. You can turn sharing off and hide your profile from search at any time in Profile and Settings. You can block other users.</p>
            </Card>
            <Card><h2 className="font-display text-xl font-bold uppercase">4. Storage, security and retention</h2>
              <p className="mt-2 text-xs leading-relaxed text-silver">Account data is stored in a Cloudflare D1 database and reached over HTTPS. Session cookies are HttpOnly and SameSite=Lax. Passwords are stored as salted PBKDF2 hashes. The application also keeps a copy of your recent data in your browser so offline features work. You can export your data at any time from Profile. Deleting your account removes your account, training records, photos, feedback you sent and usage records associated with your account, except messages sent from the public contact form without an account.</p>
            </Card>
            <Card><h2 className="font-display text-xl font-bold uppercase">5. Data deletion and contact</h2>
              <p className="mt-2 text-xs leading-relaxed text-silver">Deleting an account is permanent and is available in Profile in the app. For data questions or requests, use the Support page. This policy will be updated before any new commercial feature, such as paid subscriptions or advertising, is turned on.</p>
            </Card>
          </div>
          <div className="mt-4"><LegalNote /></div>
        </div>
      </SiteChrome>
    );
  }

  if (page === 'terms') {
    return (
      <SiteChrome page={page}>
        <div className={WP}>
          <h1 className="font-display text-4xl font-extrabold uppercase tracking-wide">Terms of service</h1>
          <p className="mt-2 text-sm text-silver">Last updated: 26 December 2026</p>
          <div className="mt-4 grid gap-4">
            <Card><h2 className="font-display text-xl font-bold uppercase">1. The service</h2>
              <p className="mt-2 text-xs leading-relaxed text-silver">STRIVE is a fitness education and training log product. It provides anatomy visualisations, an exercise library, workout planning and logging, progress tracking, Gym Buddy features and optional analytical tools. All training statistics are calculated from records you enter.</p>
            </Card>
            <Card><h2 className="font-display text-xl font-bold uppercase">2. Not medical advice</h2>
              <p className="mt-2 text-xs leading-relaxed text-silver">STRIVE is not a medical device and does not diagnose, treat or cure any condition. Anatomy models are educational study models and are not expert-reviewed for clinical use. Recovery and muscle balance indicators are estimates, not measurements of your body. Speak to a qualified health professional before you start a new programme, especially if you have an injury, are pregnant or have a health condition. Stop any exercise that causes sharp pain or dizziness.</p>
            </Card>
            <Card><h2 className="font-display text-xl font-bold uppercase">3. Accounts</h2>
              <p className="mt-2 text-xs leading-relaxed text-silver">Keep your login details and recovery code safe. You are responsible for activity under your account. Guest accounts are temporary and stay in the current browser session. You may delete your account at any time in Profile. Do not abuse, harass or impersonate other users. You can block and report other users.</p>
            </Card>
            <Card><h2 className="font-display text-xl font-bold uppercase">4. Pricing and subscriptions</h2>
              <p className="mt-2 text-xs leading-relaxed text-silver">During the initial launch all Free and STRIVE Pro features are free for everyone. No payment is collected and no card details are requested. Paid subscriptions are not active. If the owner later introduces paid plans, users will be notified in advance, and existing accounts, history, routines and connections stay intact. Checkout will only be enabled after a verified payment provider is connected. STRIVE does not use fake purchases or simulated payments.</p>
            </Card>
            <Card><h2 className="font-display text-xl font-bold uppercase">5. Acceptable use and content</h2>
              <p className="mt-2 text-xs leading-relaxed text-silver">Use STRIVE for lawful personal fitness purposes. Do not try to bypass access controls, scrape data, disrupt the service or upload illegal or harmful content. Study anatomy assets remain under their recorded open licences (CC BY-SA and CC BY); the STRIVE brand, code and design belong to the project owner.</p>
            </Card>
            <Card><h2 className="font-display text-xl font-bold uppercase">6. Availability and changes</h2>
              <p className="mt-2 text-xs leading-relaxed text-silver">STRIVE is an evolving product. Features may change, and the service may be interrupted for maintenance or connectivity problems. Offline logging keeps recent workouts on your device until sync is possible. These terms will be updated when the business model changes.</p>
            </Card>
          </div>
          <div className="mt-4"><LegalNote /></div>
        </div>
      </SiteChrome>
    );
  }

  if (page === 'support') return <SupportPage />;

  if (page === 'download') {
    return (
      <SiteChrome page={page}>
        <div className={WP}>
          <h1 className="font-display text-4xl font-extrabold uppercase tracking-wide">Download STRIVE</h1>
          <p className="mt-2 max-w-2xl text-sm text-silver">STRIVE is a mobile-first web application today. It installs to your phone home screen and works offline for workouts.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Card className="border-lime/50">
              <Badge tone="good">Available now</Badge>
              <h2 className="mt-2 font-display text-2xl font-bold uppercase">STRIVE Web App</h2>
              <p className="mt-1 text-xs leading-relaxed text-silver">Open STRIVE in any modern phone or computer browser. On Android Chrome or iPhone Safari choose "Add to Home screen" for an app-like launch and offline access to recent workouts.</p>
              <a href="#/home" className="mt-4 inline-block rounded-xl bg-lime px-4 py-2 text-sm font-bold text-ink">Open STRIVE</a>
            </Card>
            <Card>
              <Badge>Release preparation</Badge>
              <h2 className="mt-2 font-display text-2xl font-bold uppercase">Android and iOS apps</h2>
              <p className="mt-1 text-xs leading-relaxed text-silver">An installable Android APK and App Bundle need an Android signing key and release account. The iOS build needs an Apple Developer account. No store download links are active yet, and STRIVE does not show placeholder store badges. The web app shares the same account, backend and data as a future native build.</p>
              <p className="mt-2 text-[11px] leading-relaxed text-steel">Requirements for release: Android SDK and a signing keystore, Google Play Console access, an Apple Developer account, and push credentials (Firebase Cloud Messaging and Apple Push Notification Service).</p>
            </Card>
          </div>
        </div>
      </SiteChrome>
    );
  }

  // Overview / landing page.
  return (
    <SiteChrome page={page}>
      <section className={WP + ' pb-4 pt-10 text-center sm:pt-14'}>
        <img src="/strive-logo.webp" alt="STRIVE — No More Excuses." className="mx-auto w-52 rounded-2xl" />
        <p className="mt-5 font-display text-xs font-bold uppercase tracking-[0.35em] text-lime">No More Excuses.</p>
        <h1 className="mx-auto mt-2 max-w-3xl font-display text-4xl font-extrabold uppercase leading-tight tracking-wide sm:text-6xl">Your anatomy. Your training. Your progress.</h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-silver sm:text-base">STRIVE is a premium fitness, muscular anatomy and workout intelligence platform. Explore a 360° muscular model, learn every exercise, plan and log real workouts, and see your own training reflected on the body.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <a href="#/home" className="rounded-xl bg-lime px-5 py-3 text-sm font-bold text-ink">Open STRIVE</a>
          <a href="#/support" className="rounded-xl border border-line px-5 py-3 text-sm font-semibold text-bone">Contact support</a>
        </div>
        {access?.mode === 'open' && (
          <div className="mx-auto mt-5 max-w-xl rounded-2xl border border-lime/40 bg-lime/10 px-4 py-3 text-xs text-silver">
            <strong className="text-lime">Open Access launch:</strong> every Free and STRIVE Pro feature is free for everyone right now. No ads, no payment details and no trial expiry.
          </div>
        )}
      </section>

      <section className={WP}>
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide">What is inside</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <Card key={f.title}>
              <h3 className="font-display text-lg font-bold uppercase tracking-wide text-lime">{f.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-silver">{f.text}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className={WP}>
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide">Free and STRIVE Pro</h2>
        <p className="mt-1 text-sm text-silver">{access?.mode === 'open' ? 'All rows are unlocked for every account during the Open Access launch.' : 'STRIVE Free covers complete training tracking. STRIVE Pro adds deeper analysis and automation.'}</p>
        {pricing && (
          <p className="mt-2 text-xs text-steel">Reference pricing: ₹{pricing.monthlyInr} per month or ₹{pricing.yearlyInr} per year{pricing.trialDays ? `, with a ${pricing.trialDays}-day free trial` : ''}. {pricing.note}</p>
        )}
        <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-graphite">
          <table className="w-full min-w-[460px] text-left text-xs">
            <thead className="border-b border-line text-[10px] uppercase tracking-widest text-steel">
              <tr><th className="px-4 py-3">Feature</th><th className="px-4 py-3">Free</th><th className="px-4 py-3">STRIVE Pro</th></tr>
            </thead>
            <tbody>
              {COMPARE.map((row) => (
                <tr key={row.label} className="border-b border-line/50 last:border-0">
                  <td className="px-4 py-2.5 text-silver">{row.label}</td>
                  <td className="px-4 py-2.5">{access?.mode === 'open' || row.free ? <span className="text-lime">✓</span> : <span className="text-steel">—</span>}</td>
                  <td className="px-4 py-2.5"><span className="text-lime">✓</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {access && access.features.length > 0 && (
          <p className="mt-2 text-[11px] text-steel">Feature allocation is controlled by the owner from a secure dashboard and can change without an app update.</p>
        )}
      </section>

      <section className={WP}>
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide">Frequently asked questions</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {FAQ.map((item) => (
            <Card key={item.q}>
              <h3 className="text-sm font-bold text-bone">{item.q}</h3>
              <p className="mt-1 text-xs leading-relaxed text-silver">{item.a}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className={WP}>
        <Card className="flex flex-col items-start gap-3 border-lime/40 sm:flex-row sm:items-center">
          <div className="flex-1">
            <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide">Start training with STRIVE</h2>
            <p className="mt-1 text-xs text-silver">Open the app in your browser, or read the download options for Android and iOS.</p>
          </div>
          <div className="flex gap-2">
            <a href="#/home" className="rounded-xl bg-lime px-4 py-2.5 text-xs font-bold text-ink">Open app</a>
            <a href="#/download" className="rounded-xl border border-line px-4 py-2.5 text-xs font-semibold text-bone">Download options</a>
          </div>
        </Card>
      </section>
    </SiteChrome>
  );
}

function SupportPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await submitContact({ name: name.trim(), email: email.trim(), message: message.trim() });
      setDone(true); setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send your message.');
    } finally { setBusy(false); }
  };

  return (
    <SiteChrome page="support">
      <div className={WP}>
        <h1 className="font-display text-4xl font-extrabold uppercase tracking-wide">Support and contact</h1>
        <p className="mt-2 max-w-2xl text-sm text-silver">Need help with your account, a workout, the anatomy model or a privacy request? Send a message. Messages go to the STRIVE owner's support inbox in the owner dashboard.</p>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <Card>
            <h2 className="font-display text-xl font-bold uppercase">Send a message</h2>
            {done ? (
              <div className="mt-3 space-y-3">
                <Notice tone="success">Thank you. Your message was received. Replies go to the email address you entered.</Notice>
                <Btn variant="outline" onClick={() => setDone(false)}>Send another message</Btn>
              </div>
            ) : (
              <form className="mt-3 space-y-3" onSubmit={(e) => void send(e)}>
                {error && <Notice tone="error">{error}</Notice>}
                <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="name" /></Field>
                <Field label="Email"><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={120} autoComplete="email" /></Field>
                <Field label="Message" hint="5 to 2000 characters. Do not include passwords or recovery codes."><textarea className={inputCls} rows={5} value={message} onChange={(e) => setMessage(e.target.value)} required minLength={5} maxLength={2000} /></Field>
                <Btn type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</Btn>
              </form>
            )}
          </Card>
          <div className="space-y-4">
            <Card>
              <h2 className="font-display text-xl font-bold uppercase">Common answers</h2>
              <ul className="mt-2 space-y-2 text-xs leading-relaxed text-silver">
                <li><strong className="text-bone">Forgot password:</strong> STRIVE does not send email links. Use the one-time recovery code shown when you registered on the Sign in screen under Reset.</li>
                <li><strong className="text-bone">Delete account:</strong> Open Profile and choose Delete account. This removes your account and personal training data.</li>
                <li><strong className="text-bone">Sync:</strong> Keep the app open and connected. The "to sync" badge in the top bar shows pending workouts; tap it to retry.</li>
                <li><strong className="text-bone">Payments:</strong> STRIVE does not collect payments during launch. No one should ask you to pay for STRIVE Pro right now.</li>
                <li><strong className="text-bone">Privacy:</strong> Read the <a className="text-lime underline" href="#/privacy">privacy policy</a> and <a className="text-lime underline" href="#/terms">terms of service</a>.</li>
              </ul>
            </Card>
            <Card>
              <h2 className="font-display text-xl font-bold uppercase">Owner access</h2>
              <p className="mt-1 text-xs leading-relaxed text-silver">The owner dashboard is only available to the account whose email is set as the owner. Sign in with that account and open the Owner Admin item in the app menu.</p>
            </Card>
          </div>
        </div>
      </div>
    </SiteChrome>
  );
}
