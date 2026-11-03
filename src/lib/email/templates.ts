import { appName } from "../env";

export type EmailLocale = "en" | "fr";

export type EmailContent = { subject: string; text: string; html: string };

function localeOf(value: string | null | undefined): EmailLocale {
  return value === "fr" ? "fr" : "en";
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function layout(
  locale: EmailLocale,
  title: string,
  body: string,
  footer?: string,
): string {
  const dir = locale === "fr" ? "ltr" : "ltr";
  return `<!doctype html>
<html lang="${locale}" dir="${dir}">
  <body style="margin:0;padding:0;background:#f3f6fa;color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6fa;padding:32px 16px">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #dbe2ec;border-radius:16px;overflow:hidden">
          <tr><td style="padding:28px 32px 12px">
            <div style="font-size:18px;font-weight:700;color:#047857">${escapeHtml(appName)}</div>
            <h1 style="margin:12px 0 0;font-size:22px;line-height:1.3">${escapeHtml(title)}</h1>
          </td></tr>
          <tr><td style="padding:8px 32px 28px;font-size:15px;line-height:1.6;color:#334155">${body}</td></tr>
          <tr><td style="padding:16px 32px;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.5;color:#64748b">${footer ?? escapeHtml(appName)}</td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

function button(url: string, label: string): string {
  return `<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="display:inline-block;background:#047857;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 18px;border-radius:10px">${escapeHtml(label)}</a></p>`;
}

export function verificationEmail(
  locale: string | null | undefined,
  name: string,
  url: string,
): EmailContent {
  const l = localeOf(locale);
  const subject =
    l === "fr"
      ? `Vérifiez votre adresse e-mail — ${appName}`
      : `Verify your email address — ${appName}`;
  const text =
    l === "fr"
      ? `Bonjour ${name},\n\nConfirmez votre adresse e-mail pour ${appName} en ouvrant ce lien :\n${url}\n\nCe lien expire dans 24 heures. Si vous n'êtes pas à l'origine de cette inscription, ignorez cet e-mail.`
      : `Hi ${name},\n\nConfirm your email address for ${appName} by opening this link:\n${url}\n\nThis link expires in 24 hours. If you did not create this account, ignore this email.`;
  const html = layout(
    l,
    l === "fr" ? "Confirmez votre adresse" : "Confirm your email",
    `<p>${escapeHtml(l === "fr" ? `Bonjour ${name},` : `Hi ${name},`)}</p>
     <p>${escapeHtml(l === "fr" ? `Confirmez votre adresse e-mail pour ${appName}.` : `Confirm your email address for ${appName}.`)}</p>
     ${button(url, l === "fr" ? "Vérifier mon adresse" : "Verify my email")}
     <p style="font-size:13px;color:#64748b">${escapeHtml(l === "fr" ? "Ce lien expire dans 24 heures." : "This link expires in 24 hours.")}</p>`,
  );
  return { subject, text, html };
}

export function passwordResetEmail(
  locale: string | null | undefined,
  name: string,
  url: string,
): EmailContent {
  const l = localeOf(locale);
  const subject =
    l === "fr"
      ? `Réinitialisation de votre mot de passe — ${appName}`
      : `Reset your password — ${appName}`;
  const text =
    l === "fr"
      ? `Bonjour ${name},\n\nUne réinitialisation de mot de passe a été demandée pour votre compte ${appName}. Ouvrez ce lien :\n${url}\n\nCe lien expire dans 1 heure et ne peut être utilisé qu'une fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.`
      : `Hi ${name},\n\nA password reset was requested for your ${appName} account. Open this link:\n${url}\n\nThis link expires in 1 hour and can be used once. If you did not request it, ignore this email.`;
  const html = layout(
    l,
    l === "fr" ? "Réinitialiser le mot de passe" : "Reset your password",
    `<p>${escapeHtml(l === "fr" ? `Bonjour ${name},` : `Hi ${name},`)}</p>
     <p>${escapeHtml(l === "fr" ? "Une réinitialisation de mot de passe a été demandée." : "A password reset was requested.")}</p>
     ${button(url, l === "fr" ? "Choisir un nouveau mot de passe" : "Choose a new password")}
     <p style="font-size:13px;color:#64748b">${escapeHtml(l === "fr" ? "Ce lien expire dans 1 heure et ne peut être utilisé qu'une fois." : "This link expires in 1 hour and can be used once.")}</p>`,
  );
  return { subject, text, html };
}

export function invitationEmail(
  locale: string | null | undefined,
  url: string,
  days: number,
): EmailContent {
  const l = localeOf(locale);
  const subject =
    l === "fr"
      ? `Invitation à rejoindre ${appName}`
      : `Invitation to join ${appName}`;
  const text =
    l === "fr"
      ? `Vous êtes invité à rejoindre ${appName}. Ouvrez ce lien pour créer votre compte :\n${url}\n\nCette invitation expire dans ${days} jour(s).`
      : `You are invited to join ${appName}. Open this link to create your account:\n${url}\n\nThis invitation expires in ${days} day(s).`;
  const html = layout(
    l,
    l === "fr" ? "Rejoignez l'instance" : "Join the instance",
    `<p>${escapeHtml(l === "fr" ? `Vous êtes invité à rejoindre ${appName}.` : `You are invited to join ${appName}.`)}</p>
     ${button(url, l === "fr" ? "Créer mon compte" : "Create my account")}
     <p style="font-size:13px;color:#64748b">${escapeHtml(l === "fr" ? `Cette invitation expire dans ${days} jour(s).` : `This invitation expires in ${days} day(s).`)}</p>`,
  );
  return { subject, text, html };
}

export type FailureKind = "sync" | "import" | "backup";

export function failureEmail(
  locale: string | null | undefined,
  name: string,
  kind: FailureKind,
  message: string,
  connection?: string | null,
): EmailContent {
  const l = localeOf(locale);
  const labels: Record<FailureKind, { fr: string; en: string }> = {
    sync: { fr: "synchronisation", en: "sync" },
    import: { fr: "import", en: "import" },
    backup: { fr: "sauvegarde", en: "backup" },
  };
  const label = labels[kind][l];
  const subject =
    l === "fr"
      ? `Échec de ${label} — ${appName}`
      : `${label[0].toUpperCase()}${label.slice(1)} failed — ${appName}`;
  const detail = message.slice(0, 800);
  const text =
    l === "fr"
      ? `Bonjour ${name},\n\nUne erreur est survenue pendant ${label}${connection ? ` de « ${connection} »` : ""}.\n\n${detail}\n\nVous pouvez consulter les journaux dans l'administration.`
      : `Hi ${name},\n\nAn error occurred during ${label}${connection ? ` for “${connection}”` : ""}.\n\n${detail}\n\nYou can review the logs in the admin area.`;
  const html = layout(
    l,
    l === "fr"
      ? `Échec de ${label}`
      : `${label[0].toUpperCase()}${label.slice(1)} failed`,
    `<p>${escapeHtml(l === "fr" ? `Bonjour ${name},` : `Hi ${name},`)}</p>
     <p>${escapeHtml(l === "fr" ? `Une erreur est survenue pendant ${label}${connection ? ` de « ${connection} »` : ""}.` : `An error occurred during ${label}${connection ? ` for “${connection}”` : ""}.`)}</p>
     <pre style="white-space:pre-wrap;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;font-size:13px;color:#334155">${escapeHtml(detail)}</pre>`,
  );
  return { subject, text, html };
}

export function testEmail(locale: string | null | undefined): EmailContent {
  const l = localeOf(locale);
  return {
    subject: l === "fr" ? `Test SMTP — ${appName}` : `SMTP test — ${appName}`,
    text:
      l === "fr"
        ? `Cet e-mail confirme que la configuration SMTP de ${appName} fonctionne.`
        : `This email confirms that the ${appName} SMTP configuration works.`,
    html: layout(
      l,
      l === "fr" ? "Test SMTP réussi" : "SMTP test successful",
      `<p>${escapeHtml(l === "fr" ? `La configuration SMTP de ${appName} fonctionne.` : `The ${appName} SMTP configuration works.`)}</p>`,
    ),
  };
}
