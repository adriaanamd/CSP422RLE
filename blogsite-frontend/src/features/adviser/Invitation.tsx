import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Badge, Button, Field, Heading, Notice, field, panel } from "../../components/ui";
import { pretty } from "../../lib/dates";
import { backendApi } from "../../services/api";
import { useStore } from "../../services/store";
import { inviteValid } from "../auth/Auth";

export default function Invitation() {
  const { state, mutateState } = useStore();
  const invite = state.invitation;

  const [email, setEmail] = useState(invite?.email || "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const href = invite?.token ? `${location.origin}/register?invite=${invite.token}` : "";

  async function submitInvitation(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy) return;

    const result = z.email().safeParse(email.trim().toLowerCase());

    if (!result.success) {
      setMessage("Enter a valid adviser email.");
      return;
    }

    if (invite?.status === "Accepted") {
      setMessage("Revoke existing access before issuing another invitation.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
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

  async function copyInvitation(): Promise<void> {
    try {
      await navigator.clipboard.writeText(href);
      setMessage("Invitation link copied.");
    } catch {
      setMessage("Select and copy the link manually.");
    }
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
        description="Invite a practicum adviser to monitor attendance and export reports."
      />

      <section className={`${panel} grid max-w-2xl gap-4 p-5`}>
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

          <Button className="w-fit" type="submit" variant="primary" disabled={busy}>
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

            {inviteValid(invite) && href && (
              <Field label="Invitation link">
                <input
                  readOnly
                  className={field}
                  value={href}
                  onFocus={(event) => event.currentTarget.select()}
                />
              </Field>
            )}

            <div className="flex flex-wrap gap-2">
              {inviteValid(invite) && href && (
                <Button onClick={copyInvitation}>Copy invitation link</Button>
              )}

              {invite.status !== "Revoked" && (
                <Button disabled={busy} onClick={() => void revokeInvitation()}>
                  Revoke access
                </Button>
              )}
            </div>
          </div>
        )}

        {message && <Notice>{message}</Notice>}
      </section>
    </>
  );
}
