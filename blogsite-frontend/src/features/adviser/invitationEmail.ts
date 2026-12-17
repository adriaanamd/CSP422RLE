export interface AdviserInvitationEmailData {
  adviserName: string;
  adviserEmail: string;
  studentName: string;
  program: string;
  invitationUrl: string;
  expiresAtLabel: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildAdviserInvitationEmailHtml(data: AdviserInvitationEmailData): string {
  const adviserName = escapeHtml(data.adviserName.trim() || "Practicum Adviser");
  const adviserEmail = escapeHtml(data.adviserEmail.trim());
  const studentName = escapeHtml(data.studentName.trim() || "Student");
  const program = escapeHtml(data.program.trim() || "CS Practicum II");
  const invitationUrl = escapeHtml(data.invitationUrl.trim());
  const expiresAtLabel = escapeHtml(data.expiresAtLabel.trim() || "7 days from issue");

  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge" />
    <meta name="x-apple-disable-message-reformatting" content="true" />
    <title>OJT Journey — Adviser Workspace Invitation</title>
    <!--[if mso]>
      <noscript>
        <xml>
          <o:OfficeDocumentSettings>
            <o:PixelsPerInch>96</o:PixelsPerInch>
          </o:OfficeDocumentSettings>
        </xml>
      </noscript>
    <![endif]-->
    <style>
      html,
      body {
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        background-color: #faf9f6;
      }
      * {
        -ms-text-size-adjust: 100%;
        -webkit-text-size-adjust: 100%;
      }
      table,
      td {
        mso-table-lspace: 0pt !important;
        mso-table-rspace: 0pt !important;
        border-collapse: collapse !important;
      }
      a {
        color: #a63e1b;
      }
      @media only screen and (max-width: 620px) {
        .email-container {
          width: 100% !important;
          max-width: 100% !important;
        }
        .card-pad {
          padding: 24px 20px !important;
        }
        .header-pad {
          padding: 20px 20px 0 20px !important;
        }
        .footer-pad {
          padding: 20px !important;
        }
        .cta-button {
          display: block !important;
          width: 100% !important;
          box-sizing: border-box !important;
          text-align: center !important;
        }
      }
    </style>
  </head>
  <body style="margin: 0; padding: 0; background-color: #faf9f6; font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #20231f;">
    <div style="display: none; font-size: 1px; line-height: 1px; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden; mso-hide: all;">
      You have been invited to monitor ${studentName}&#39;s CS Practicum II attendance ledger and reports on OJT Journey.
    </div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #faf9f6; width: 100%;">
      <tr>
        <td align="center" style="padding: 32px 16px;">
          <!--[if mso]>
            <table role="presentation" align="center" border="0" cellspacing="0" cellpadding="0" width="600">
              <tr>
                <td>
          <![endif]-->
          <table role="presentation" class="email-container" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; width: 100%; background-color: #ffffff; border: 1px solid #e6e4dd; border-radius: 16px; overflow: hidden;">
            <tr>
              <td class="header-pad" style="padding: 28px 32px 0 32px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="vertical-align: middle;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td width="36" height="36" align="center" valign="middle" style="width: 36px; height: 36px; background-color: #a63e1b; border-radius: 10px; color: #fff8ef; font-size: 15px; font-weight: 800; line-height: 36px; text-align: center;">
                            OJ
                          </td>
                          <td style="padding-left: 10px; font-size: 18px; font-weight: 800; letter-spacing: -0.02em; color: #20231f;">
                            OJT Journey
                          </td>
                        </tr>
                      </table>
                    </td>
                    <td align="right" style="vertical-align: middle;">
                      <span style="display: inline-block; background-color: #f9eee5; color: #a63e1b; border: 1px solid #eed6c4; border-radius: 999px; padding: 4px 10px; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase;">
                        Practicum II Portal
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td class="card-pad" style="padding: 24px 32px 32px 32px;">
                <h1 style="margin: 0 0 12px 0; font-size: 24px; line-height: 1.25; font-weight: 800; letter-spacing: -0.02em; color: #20231f;">
                  Adviser monitoring invitation
                </h1>
                <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: #20231f;">
                  Hello ${adviserName},
                </p>
                <p style="margin: 0 0 20px 0; font-size: 15px; line-height: 1.6; color: #575e56;">
                  <strong style="color: #20231f;">${studentName}</strong> (${program}) has invited you to register for read-only adviser access to their Practicum II workspace on <strong style="color: #20231f;">OJT Journey</strong>.
                </p>

                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #faf9f6; border: 1px solid #e6e4dd; border-radius: 12px; margin-bottom: 24px;">
                  <tr>
                    <td style="padding: 16px 18px;">
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td style="padding: 4px 0; font-size: 13px; color: #575e56; width: 135px; vertical-align: top;">
                            Invited email
                          </td>
                          <td style="padding: 4px 0; font-size: 13px; font-weight: 600; color: #20231f; word-break: break-word;">
                            ${adviserEmail}
                          </td>
                        </tr>
                        <tr>
                          <td style="padding: 4px 0; font-size: 13px; color: #575e56; vertical-align: top;">
                            Access scope
                          </td>
                          <td style="padding: 4px 0; font-size: 13px; font-weight: 600; color: #20231f;">
                            Read-only attendance ledger, clock evidence &amp; PDF/CSV reports
                          </td>
                        </tr>
                        <tr>
                          <td style="padding: 4px 0; font-size: 13px; color: #575e56; vertical-align: top;">
                            Link validity
                          </td>
                          <td style="padding: 4px 0; font-size: 13px; font-weight: 600; color: #20231f;">
                            Single-use · Expires ${expiresAtLabel}
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 0 24px 0;">
                  <tr>
                    <td align="center" style="border-radius: 10px; background-color: #a63e1b;">
                      <!--[if mso]>
                        <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${invitationUrl}" style="height:44px;v-text-anchor:middle;width:240px;" arcsize="22%" stroke="f" fillcolor="#a63e1b">
                          <w:anchorlock/>
                          <center style="color:#ffffff;font-family:Arial,sans-serif;font-size:14px;font-weight:bold;">Accept adviser invitation</center>
                        </v:roundrect>
                      <![endif]-->
                      <!--[if !mso]><!-- -->
                      <a href="${invitationUrl}" target="_blank" rel="noopener noreferrer" class="cta-button" style="display: inline-block; padding: 12px 22px; font-size: 14px; font-weight: 700; line-height: 20px; color: #ffffff; text-decoration: none; border-radius: 10px; background-color: #a63e1b;">
                        Accept adviser invitation
                      </a>
                      <!--<![endif]-->
                    </td>
                  </tr>
                </table>

                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f9eee5; border-left: 3px solid #a63e1b; border-radius: 8px; margin-bottom: 20px;">
                  <tr>
                    <td style="padding: 12px 14px; font-size: 13px; line-height: 1.55; color: #20231f;">
                      <strong>Important:</strong> This invitation is email-bound and single-use. When registering, enter <strong>${adviserEmail}</strong> and choose a password (at least 8 characters). No edits or attendance approvals are required from your account.
                    </td>
                  </tr>
                </table>

                <p style="margin: 0 0 6px 0; font-size: 12px; line-height: 1.5; color: #575e56;">
                  If the button above does not work, copy and paste this URL into your browser:
                </p>
                <p style="margin: 0; font-size: 12px; line-height: 1.5; word-break: break-all;">
                  <a href="${invitationUrl}" target="_blank" rel="noopener noreferrer" style="color: #a63e1b; text-decoration: underline;">
                    ${invitationUrl}
                  </a>
                </p>
              </td>
            </tr>

            <tr>
              <td class="footer-pad" style="padding: 18px 32px; background-color: #faf9f6; border-top: 1px solid #e6e4dd;">
                <p style="margin: 0; font-size: 12px; line-height: 1.55; color: #575e56;">
                  Sent on behalf of ${studentName} for CS Practicum II (CSP422RLE) monitoring. If you did not expect this invitation, you can safely ignore this email.
                </p>
              </td>
            </tr>
          </table>
          <!--[if mso]>
                </td>
              </tr>
            </table>
          <![endif]-->
        </td>
      </tr>
    </table>
  </body>
</html>
`;
}
