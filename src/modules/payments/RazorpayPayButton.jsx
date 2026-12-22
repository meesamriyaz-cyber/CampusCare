import React, { useState } from 'react';
import { useCampus } from '../../context/CampusContext';
import { isSchoolModuleActive } from '../../data/moduleCatalog';

let razorpayScriptPromise = null;

function loadRazorpayCheckoutScript() {
  if (typeof window !== 'undefined' && window.Razorpay) {
    return Promise.resolve(true);
  }
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });
  return razorpayScriptPromise;
}

export function RazorpayPayButton({ invoice, className = '', label = 'Pay online', onPaid }) {
  const { activeSchool, apiRequest, syncSnapshotCaches, showToast } = useCampus();
  const [loading, setLoading] = useState(false);

  if (!isSchoolModuleActive(activeSchool, 'payments') || !invoice || invoice.status === 'Paid') {
    return null;
  }

  const handlePay = async () => {
    setLoading(true);
    try {
      const order = await apiRequest('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({ invoiceId: invoice.id }),
      });

      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        showToast('Could not load Razorpay Checkout. Check your internet connection.');
        setLoading(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency || 'INR',
        name: order.schoolName || activeSchool?.name || 'CampusCare',
        description: order.description || invoice.feeHead,
        order_id: order.orderId,
        prefill: order.prefill || {},
        theme: { color: activeSchool?.branding?.primaryColor || '#143C33' },
        handler: async (response) => {
          try {
            const verified = await apiRequest('/api/payments/verify', {
              method: 'POST',
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            if (verified?.snapshot) {
              syncSnapshotCaches(verified.snapshot);
            }
            const paidInv =
              verified?.invoice ||
              (verified?.snapshot?.invoices || []).find((i) => i.id === invoice.id) ||
              null;
            const rcpLabel = verified?.receiptNo || paidInv?.receiptNo;
            showToast(
              rcpLabel
                ? `Payment verified! Official receipt ${rcpLabel} issued (${response.razorpay_payment_id}).`
                : `Payment verified (${response.razorpay_payment_id}). Official receipt issued.`
            );
            if (paidInv && typeof onPaid === 'function') {
              onPaid(paidInv);
            }
          } catch (err) {
            showToast(err?.message || 'Payment verification failed.');
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
          },
        },
      });

      rzp.on('payment.failed', (resp) => {
        showToast(resp?.error?.description || 'Online payment failed or cancelled.');
        setLoading(false);
      });

      rzp.open();
    } catch (err) {
      showToast(err?.message || 'Online payment unavailable right now.');
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      disabled={loading}
      onClick={handlePay}
      className={
        className ||
        'px-gutter-md py-1 rounded-full bg-light-secondary text-light-on-secondary font-body text-label-md cursor-pointer shrink-0 disabled:opacity-60 hover:opacity-90 transition-opacity'
      }
    >
      {loading ? 'Opening…' : label}
    </button>
  );
}
