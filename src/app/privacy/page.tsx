import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy · Kolo" };

const SECTIONS: [string, string][] = [
  ["What Kolo stores", "Your Pi user ID, Pi username and Pi wallet address. The circles you create or join. The amount, time and transaction hash of payments you make in those circles. Whether you turned on payment reminders."],
  ["What Kolo doesn't collect", "Email, phone number, contacts, location, identity documents or wallet passphrase. Kolo will never ask for your passphrase."],
  ["Who can see it", "Anyone signed in with a circle's invite code can see its members' usernames and payment records. Only members can see wallet addresses and transaction links. Payments on the Pi blockchain are public whether or not you use Kolo."],
  ["How it's used", "To run your circles: setting turns, showing members where to pay, checking payments and showing how reliably people pay. Kolo doesn't sell data or show ads."],
  ["Your money", "Payments go directly between members' wallets. Kolo never holds your Pi, so it can't move, freeze or refund it."],
  ["Who processes it", "Pi Network handles sign-in. Kolo's hosting and database providers store the data on its behalf."],
];

export default function Page() {
  return (
    <article className="pt-4">
      <h1 className="font-display text-[28px] font-semibold tracking-[-0.02em]">Privacy</h1>
      <p className="mt-1 text-sm text-ink-3">Last updated 25 December 2026</p>
      {SECTIONS.map(([title, text]) => (
        <section key={title} className="mt-6">
          <h2 className="font-display text-base font-semibold">{title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">{text}</p>
        </section>
      ))}
    </article>
  );
}
