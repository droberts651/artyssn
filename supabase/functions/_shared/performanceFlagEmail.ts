import { baseTemplate, button, divider, sectionHeading, metaRow } from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface PerformanceFlagEmailData {
  artistName: string;
  artistId: string;
  flags: {
    type: "low_rating" | "slow_response" | "high_dispute_rate";
    metricValue: number;
    thresholdValue: number;
  }[];
  dashboardUrl: string;
}

const FLAG_LABELS: Record<string, { label: string; unit: (v: number) => string; direction: string }> = {
  low_rating: {
    label: "Low Rating",
    unit: (v) => `${v.toFixed(2)} ★`,
    direction: "below",
  },
  slow_response: {
    label: "Slow Response Time",
    unit: (v) => `${v.toFixed(1)} hours avg`,
    direction: "above",
  },
  high_dispute_rate: {
    label: "High Dispute Rate",
    unit: (v) => `${(v * 100).toFixed(1)}%`,
    direction: "above",
  },
};

const THRESHOLD_LABELS: Record<string, (t: number) => string> = {
  low_rating:         (t) => `${t.toFixed(1)} ★ minimum`,
  slow_response:      (t) => `${t} hour maximum`,
  high_dispute_rate:  (t) => `${(t * 100).toFixed(0)}% maximum`,
};

export function performanceFlagEmail(data: PerformanceFlagEmailData): string {
  // The artist's own display name — reaches an admin's inbox, so escape it.
  const artistName = escapeHtml(data.artistName);
  const flagRows = data.flags
    .map((f) => {
      const meta = FLAG_LABELS[f.type];
      const thresholdLabel = THRESHOLD_LABELS[f.type]?.(f.thresholdValue) ?? `${f.thresholdValue}`;
      return `
        <tr>
          <td style="padding:10px 0;border-bottom:1px solid #EEF5F8;">
            <span style="font-size:14px;font-weight:600;color:#B45309;">${meta.label}</span><br/>
            <span style="font-size:13px;color:#666;">
              ${meta.unit(f.metricValue)} (${meta.direction} ${thresholdLabel} threshold)
            </span>
          </td>
        </tr>`;
    })
    .join("");

  const content = `
    <p style="margin:0 0 16px;font-size:16px;font-weight:700;color:#2C3E4C;">
      Performance flag${data.flags.length > 1 ? "s" : ""} opened
    </p>
    <p style="margin:0 0 24px;font-size:14px;color:#444;">
      The automated daily performance check flagged <strong>${artistName}</strong>
      for the following threshold${data.flags.length > 1 ? "s" : ""}:
    </p>

    ${sectionHeading("Flags")}
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:24px;">
      ${flagRows}
    </table>

    ${divider()}
    ${metaRow("Artist", data.artistName)}
    ${metaRow("Artist ID", data.artistId.slice(0, 8) + "…")}
    ${metaRow("Policy", "ArtistAgreement §3 — Performance Standards")}

    <p style="margin:16px 0 0;font-size:13px;color:#666;">
      Review the artist's shop and metrics in the admin dashboard, then mark the flag as
      <em>reviewed</em> or <em>dismissed</em>. Per the artist agreement, this does not
      result in automatic suspension.
    </p>

    ${button("Open Admin Dashboard", data.dashboardUrl)}
  `;

  return baseTemplate(
    content,
    `Performance flag opened for ${artistName} — ${data.flags.length} issue${data.flags.length > 1 ? "s" : ""} to review`
  );
}
