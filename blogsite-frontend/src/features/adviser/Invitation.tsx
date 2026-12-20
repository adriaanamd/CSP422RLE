import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Badge, Button, Field, Heading, Notice, field, panel } from "../../components/ui";
import { pretty } from "../../lib/dates";
import { backendApi } from "../../services/api";
import { useStore } from "../../services/store";
import { inviteValid } from "../auth/Auth";
import { buildAdviserInvitationEmailHtml } from "./invitationEmail";

export default function Invitation() {
  const { state, mutateState } = useStore();
  const invite = state.invitation;

  const [adviserName, setAdviserName] = useState(state.profile.adviser || "");
  const [email, setEmail] = useState(invite?.email || "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const activeInvite = Boolean(invite && inviteValid(invite) && invite.token);
  const href = invite?.token ? `${location.origin}/register?invite=${invite.token}` : "";
  const expiresAtIso =
    invite?.expiresAt ||
    (invite?.created ? new Date(Date.parse(invite.created) + 7 * 86_400_000).toISOString() : "");
  const emailHtml =
    activeInvite && invite && href
      ? buildAdviserInvitationEmailHtml({
          adviserName: adviserName.trim() || state.profile.adviser,
          adviserEmail: invite.email,
          studentName: state.profile.student,
          program: state.profile.program,
          invitationUrl: href,
          expiresAtLabel: expiresAtIso ? pretty(expiresAtIso) : "7 days from issue",
        })
      : "";

  async function persistAdviserName(nextAdviser: string): Promise<void> {
    const res = await backendApi.settings.updateProfile({
      ...state.profile,
      adviser: nextAdviser,
    });
    mutateState((current) => ({
      ...current,
      profile: res.profile,
      audit: [res.auditEvent, ...current.audit],
    }));
  }

  async function saveAdviser(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy) return;

    const trimmed = adviserName.trim();
    if (trimmed.length < 3 || trimmed.length > 150) {
      setMessage("Practicum adviser name must be between 3 and 150 characters.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      await persistAdviserName(trimmed);
      setMessage("Adviser name saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save adviser name.");
    } finally {
      setBusy(false);
    }
  }

  async function submitInvitation(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy) return;

    const result = z.email().safeParse(email.trim().toLowerCase());

    if (!result.success) {
      setMessage("Enter a valid adviser email.");
      return;
    }

    const trimmedAdviser = adviserName.trim();
    if (trimmedAdviser && trimmedAdviser.length < 3) {
      setMessage("Practicum adviser name must be at least 3 characters.");
      return;
    }

    if (invite?.status === "Accepted") {
      setMessage("Revoke existing access before issuing another invitation.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      if (trimmedAdviser && trimmedAdviser !== state.profile.adviser) {
        await persistAdviserName(trimmedAdviser);
      }

      const res = await backendApi.settings.inviteAdviser(result.data);
      mutateState((current) => ({
        ...current,
        invitation: res.invitation,
        audit: [res.auditEvent, ...current.audit],
      }));
      setMessage("Invitation generated.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to generate invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function copyText(value: string, successMessage: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(successMessage);
    } catch {
      setMessage("Select and copy the content manually.");
    }
  }

  function downloadEmailHtml(): void {
    if (!emailHtml) return;
    const blob = new Blob([emailHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "adviser-invitation-email.html";
    link.click();
    URL.revokeObjectURL(url);
    setMessage("Invitation email HTML downloaded.");
  }

  async function revokeInvitation(): Promise<void> {
    if (!invite || busy) {
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const res = await backendApi.settings.revokeAdviser();
      mutateState((current) => ({
        ...current,
        invitation: res.invitation,
        adviserAccount: undefined,
        audit: [res.auditEvent, ...current.audit],
      }));
      setMessage("Adviser access revoked.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to revoke invitation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Heading
        title="Adviser access"
        description="Manage your practicum adviser details and issue a single-use monitoring invitation."
      />

      <div className="grid max-w-2xl gap-4">
        <section className={`${panel} grid gap-4 p-4 sm:p-5`}>
          <form className="grid gap-3" onSubmit={(e) => void saveAdviser(e)}>
            <Field label="Practicum adviser">
              <input
                className={field}
                required
                value={adviserName}
                onChange={(event) => setAdviserName(event.target.value)}
              />
            </Field>

            <Button className="w-full sm:w-fit" type="submit" disabled={busy}>
              Save adviser name
            </Button>
          </form>
        </section>

        <section className={`${panel} grid gap-4 p-4 sm:p-5`}>
          <Notice>
            Invitations are email-bound, single-use, and valid for seven days. The adviser cannot
            edit or approve attendance.
          </Notice>

          <form className="grid gap-3" onSubmit={(e) => void submitInvitation(e)}>
            <Field label="Adviser email">
              <input
                className={field}
                required
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>

            <Button className="w-full sm:w-fit" type="submit" variant="primary" disabled={busy}>
              Generate invitation
            </Button>
          </form>

          {invite && (
            <div className="grid gap-3 border-t border-line pt-4">
              <div className="flex flex-wrap items-center gap-3">
                <Badge>
                  {invite.status === "Pending" && !inviteValid(invite) ? "Expired" : invite.status}
                </Badge>
                <p className="break-all">
                  {invite.email} · {pretty(invite.created)}
                </p>
              </div>

              {activeInvite && href && (
                <Field label="Invitation link">
                  <input
                    readOnly
                    className={field}
                    value={href}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </Field>
              )}

              <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                {activeInvite && href && (
                  <>
                    <Button onClick={() => void copyText(href, "Invitation link copied.")}>
                      Copy invitation link
                    </Button>
                    <Button
                      onClick={() => void copyText(emailHtml, "Invitation email HTML copied.")}
                    >
                      Copy email HTML
                    </Button>
                    <Button onClick={downloadEmailHtml}>Download email HTML</Button>
                  </>
                )}

                {invite.status !== "Revoked" && (
                  <Button disabled={busy} onClick={() => void revokeInvitation()}>
                    Revoke access
                  </Button>
                )}
              </div>

              {activeInvite && emailHtml && (
                <details className="rounded-xl border border-line bg-paper p-3">
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-ink">
                    Preview invitation email HTML
                  </summary>
                  <iframe
                    title="Adviser invitation email preview"
                    sandbox=""
                    srcDoc={emailHtml}
                    className="mt-3 h-[380px] w-full rounded-lg border border-line bg-white sm:h-[520px]"
                  />
                </details>
              )}
            </div>
          )}

          {message && <Notice>{message}</Notice>}
        </section>
      </div>
    </>
  );
}
