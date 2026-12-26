import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  failureEmail,
  invitationEmail,
  passwordResetEmail,
  verificationEmail,
} from "@/lib/email/templates";

describe("e-mail templates", () => {
  it("échappe le HTML et conserve l'URL dans le texte", () => {
    expect(escapeHtml('<a href="x">Tom & Jerry</a>')).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&lt;/a&gt;",
    );
    const mail = verificationEmail(
      "fr",
      "Ada",
      "https://example.com/verify-email?token=a&b=c",
    );
    expect(mail.subject).toContain("Statisfy");
    expect(mail.text).toContain("https://example.com/verify-email?token=a&b=c");
    expect(mail.html).toContain("token=a&amp;b=c");
  });

  it("localise le reset et l'invitation", () => {
    const reset = passwordResetEmail("en", "Ada", "https://example.com/r");
    expect(reset.subject).toContain("Reset");
    expect(reset.text).toContain("1 hour");
    const invite = invitationEmail("fr", "https://example.com/i", 7);
    expect(invite.subject).toContain("Invitation");
    expect(invite.text).toContain("7 jour");
  });

  it("inclut le détail d'échec sans interpréter le HTML", () => {
    const mail = failureEmail("en", "Ada", "sync", "<bad> & broken", "Spotify");
    expect(mail.text).toContain("<bad> & broken");
    expect(mail.html).toContain("&lt;bad&gt; &amp; broken");
    expect(mail.html).not.toContain("<bad>");
  });
});
