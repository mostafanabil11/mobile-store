import { env } from "cloudflare:workers";

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Sends transactional email through Brevo's API (https://developers.brevo.com/reference/sendtransacemail).
 * Needs BREVO_API_KEY and EMAIL_FROM (a sender verified in Brevo). Without a key (local development) the email is
 * printed to the API log instead, links included, so the flows can be tested without sending anything.
 */
export async function sendEmail(email: Email, fromName: string): Promise<void> {
  if (!env.BREVO_API_KEY || !env.EMAIL_FROM) {
    console.log(`\n[email not sent: BREVO_API_KEY/EMAIL_FROM not set]\nTo: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
    return;
  }
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: fromName, email: env.EMAIL_FROM },
      to: [{ email: email.to }],
      subject: email.subject,
      htmlContent: email.html,
      textContent: email.text,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    // Logged, not thrown: the caller's action (like a password change) already happened.
    console.error(`Brevo rejected the email to ${email.to}: ${res.status} ${await res.text().catch(() => "")}`);
  }
}
