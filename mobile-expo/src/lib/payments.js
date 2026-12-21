import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { apiRequest } from './api';

export async function startMobileRazorpayPayment(invoiceId, token) {
  const link = await apiRequest('/api/payments/create-link', {
    method: 'POST',
    token,
    body: { invoiceId },
  });

  if (!link?.shortUrl || !link?.paymentLinkId) {
    throw new Error('Payment link could not be generated.');
  }

  try {
    await WebBrowser.openBrowserAsync(link.shortUrl);
  } catch {
    await Linking.openURL(link.shortUrl);
  }

  const check = await apiRequest(
    `/api/payments/check-link/${encodeURIComponent(link.paymentLinkId)}`,
    {
      method: 'POST',
      token,
    }
  );

  return check;
}
