import { baseTemplate, button, divider } from "./emailBase.ts";
import { escapeHtml } from "./escapeHtml.ts";

export interface NewListingEmailData {
  artistName: string;
  artistId: string;
  itemId: string;
  itemTitle: string;
  itemPrice: number;
  itemImageUrl: string | null;
  siteUrl: string;
}

export function newListingEmail(data: NewListingEmailData): string {
  const artistName = escapeHtml(data.artistName);
  const itemTitle = escapeHtml(data.itemTitle);
  const formattedPrice = `$${data.itemPrice.toFixed(2)}`;
  const itemUrl = `${data.siteUrl}/product/${data.itemId}`;
  const artistUrl = `${data.siteUrl}/artists/${data.artistId}`;

  const imageHtml = data.itemImageUrl
    ? `<a href="${escapeHtml(itemUrl)}" style="display:block;margin-bottom:24px;"><img src="${escapeHtml(data.itemImageUrl)}" alt="${itemTitle}" style="width:100%;max-width:400px;height:auto;border-radius:8px;display:block;margin:0 auto;" /></a>`
    : "";

  const content = `
    <h2 style="margin:0 0 8px;font-size:24px;color:#1A4A5C;">New from ${artistName}</h2>
    <p style="margin:0 0 24px;font-size:15px;color:#666666;">An artist you follow just added something new to their shop.</p>

    ${imageHtml}

    <h3 style="margin:0 0 4px;font-size:18px;color:#2C3E4C;">${itemTitle}</h3>
    <p style="margin:0 0 24px;font-size:22px;font-weight:700;color:#4A90A4;">${formattedPrice}</p>

    ${button("View Item", itemUrl)}

    ${divider()}

    <p style="margin:0;font-size:12px;color:#999999;text-align:center;">
      You're receiving this because you follow
      <a href="${escapeHtml(artistUrl)}" style="color:#4A90A4;text-decoration:none;">${artistName}</a>
      on Artyssn. Visit their shop to unfollow.
    </p>
  `;

  return baseTemplate(
    content,
    `${artistName} just listed: ${itemTitle} — ${formattedPrice}`,
  );
}
