import { sendEmail } from "./resend.ts";
import {
  customerOrderConfirmationEmail,
  type CustomerOrderEmailData,
  type OrderItem,
  type ShippingAddress,
} from "./customerOrderEmail.ts";
import { artistNewOrderEmail, type ArtistOrderEmailData } from "./artistOrderEmail.ts";

interface ArtistProfile {
  id: string;
  email: string;
  username: string;
}

export interface OrderEmailParams {
  orderId: string;
  customerName: string;
  customerEmail: string;
  artistName: string;
  artistEmail: string;
  items: OrderItem[];
  shippingAddress: ShippingAddress;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  notes?: string;
  siteUrl: string;
}

export async function sendOrderEmails(params: OrderEmailParams): Promise<void> {
  const artistEarningsCents = Math.round((params.totalCents - params.shippingCents) * 0.85);
  const orderNumber = params.orderId.replace(/-/g, "").slice(0, 8).toUpperCase();

  const customerData: CustomerOrderEmailData = {
    orderId: params.orderId,
    customerName: params.customerName,
    items: params.items,
    subtotalCents: params.subtotalCents,
    shippingCents: params.shippingCents,
    totalCents: params.totalCents,
    shippingAddress: params.shippingAddress,
    artistName: params.artistName,
    notes: params.notes,
    siteUrl: params.siteUrl,
  };

  const artistData: ArtistOrderEmailData = {
    orderId: params.orderId,
    artistName: params.artistName,
    customerName: params.customerName,
    items: params.items,
    subtotalCents: params.subtotalCents,
    shippingCents: params.shippingCents,
    totalCents: params.totalCents,
    artistEarningsCents,
    shippingAddress: params.shippingAddress,
    notes: params.notes,
    siteUrl: params.siteUrl,
  };

  await Promise.allSettled([
    sendEmail({
      to: params.customerEmail,
      subject: `Order Confirmed — #${orderNumber}`,
      html: customerOrderConfirmationEmail(customerData),
    }),
    sendEmail({
      to: params.artistEmail,
      subject: `New Order — #${orderNumber}`,
      html: artistNewOrderEmail(artistData),
      replyTo: params.customerEmail,
    }),
  ]);
}
