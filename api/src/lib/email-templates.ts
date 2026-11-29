import type { Email } from "./email.js";

/** Minimal, mostly-monochrome transactional emails that match the store's look. Inline styles for email clients. */

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

interface Layout {
  store: string;
  heading: string;
  paragraphs: string[];
  button?: { label: string; url: string };
  note?: string;
}

function render({ store, heading, paragraphs, button, note }: Layout): { html: string; text: string } {
  const font = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#f5f5f7;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f7;padding:40px 16px;font-family:${font};">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;">
<tr><td style="padding:0 8px 20px;font-size:15px;font-weight:600;letter-spacing:-0.01em;color:#1d1d1f;">${esc(store)}</td></tr>
<tr><td style="background:#ffffff;border-radius:20px;padding:36px 32px;">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;font-weight:600;letter-spacing:-0.02em;color:#1d1d1f;">${esc(heading)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#424245;">${esc(p)}</p>`).join("")}
${
  button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 8px;"><tr><td style="border-radius:980px;background:#1d1d1f;">
<a href="${esc(button.url)}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:500;color:#ffffff;text-decoration:none;border-radius:980px;">${esc(button.label)}</a>
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#86868b;">Or paste this link into your browser:<br><a href="${esc(button.url)}" style="color:#0066cc;word-break:break-all;">${esc(button.url)}</a></p>`
    : ""
}
</td></tr>
${note ? `<tr><td style="padding:20px 8px 0;font-size:12px;line-height:1.6;color:#86868b;">${esc(note)}</td></tr>` : ""}
</table>
</td></tr>
</table>
</body></html>`;
  const text = [
    store,
    "",
    heading,
    "",
    ...paragraphs.flatMap((p) => [p, ""]),
    ...(button ? [`${button.label}: ${button.url}`, ""] : []),
    ...(note ? [note] : []),
  ].join("\n");
  return { html, text };
}

export function resetPasswordEmail(to: string, store: string, url: string, minutes: number): Email {
  return {
    to,
    subject: `Reset your ${store} admin password`,
    ...render({
      store,
      heading: "Reset your password",
      paragraphs: [
        "We received a request to reset the password for your store admin account.",
        `The link below works once and expires in ${minutes} minutes.`,
      ],
      button: { label: "Choose a new password", url },
      note: "If you didn't ask for this, you can ignore this email. Your password stays the same.",
    }),
  };
}

export function passwordChangedEmail(to: string, store: string, loginUrl: string, when: Date): Email {
  return {
    to,
    subject: `Your ${store} admin password was changed`,
    ...render({
      store,
      heading: "Your password was changed",
      paragraphs: [
        `The password for your store admin account was changed on ${when.toUTCString()}.`,
        "Other devices that were signed in have been signed out.",
      ],
      button: { label: "Sign in", url: loginUrl },
      note: "If this wasn't you, reset your password right away from the sign-in page using “Forgot password?”.",
    }),
  };
}

export function emailChangedEmail(to: string, store: string, newEmail: string): Email {
  return {
    to,
    subject: `Your ${store} admin email was changed`,
    ...render({
      store,
      heading: "Your sign-in email was changed",
      paragraphs: [
        `Your store admin account now signs in with ${newEmail}.`,
        "This message was sent to your previous address so you know about the change.",
      ],
      note: "If this wasn't you, contact whoever manages the store's Cloudflare account.",
    }),
  };
}
