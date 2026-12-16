import { useState } from "react";
import { z } from "zod";
import { Badge, Button, Field, Heading, Notice, field, panel } from "../../components/ui";
import { useStore } from "../../services/store";
import { inviteValid } from "../auth/Auth";
import { pretty } from "../../lib/dates";
export default function Invitation() {
  const { state, update } = useStore();
  const invite = state.invitation;
  const [email, setEmail] = useState(invite?.email || ""),
    [message, setMessage] = useState("");
  const href = invite ? `${location.origin}/register?invite=${invite.token}` : "";
  return (
    <>
      <Heading
        title="Adviser access"
        description="Invite a practicum adviser to monitor attendance and export reports."
      />
      <section className={`${panel} grid max-w-2xl gap-4 p-5`}>
        <Notice>
          Invitations are simulated, single-use, and valid for seven days in this browser. No email
          is sent. The adviser cannot edit or approve attendance.
        </Notice>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const result = z.email().safeParse(email.trim().toLowerCase());
            if (!result.success) {
              setMessage("Enter a valid adviser email.");
              return;
            }
            if (invite && invite.status === "Accepted") {
              setMessage("Revoke existing access before issuing another invitation.");
              return;
            }
            const next = {
              email: result.data,
              token: crypto.randomUUID(),
              created: new Date().toISOString(),
              status: "Pending" as const,
            };
            update((s) => ({ ...s, invitation: next }), {
              action: "Invited",
              entity: "Invitation",
              record: next.email,
              summary: "Generated a simulated adviser invitation.",
              before: invite?.status,
              after: next.status,
            });
            setMessage("Invitation generated.");
          }}
        >
          <Field label="Adviser email">
            <input
              className={field}
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Button className="w-fit" type="submit" variant="primary">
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
            {inviteValid(invite) && (
              <Field label="Invitation link">
                <input
                  readOnly
                  className={field}
                  value={href}
                  onFocus={(e) => e.currentTarget.select()}
                />
              </Field>
            )}
            <div className="flex flex-wrap gap-2">
              {inviteValid(invite) && (
                <Button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(href);
                      setMessage("Invitation link copied.");
                    } catch {
                      setMessage("Select and copy the link manually.");
                    }
                  }}
                >
                  Copy invitation link
                </Button>
              )}
              {invite.status !== "Revoked" && (
                <Button
                  onClick={() => {
                    update((s) => ({ ...s, invitation: { ...invite, status: "Revoked" } }), {
                      action: "Revoked",
                      entity: "Invitation",
                      record: invite.email,
                      summary: "Revoked invited adviser access.",
                      before: invite.status,
                      after: "Revoked",
                    });
                    setMessage("Adviser access revoked.");
                  }}
                >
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
