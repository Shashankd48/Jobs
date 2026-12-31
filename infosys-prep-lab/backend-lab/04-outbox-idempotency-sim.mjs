// ============================================================================
// LAB 04: Transactional Outbox, Idempotent Consumer, DLQ & Webhook HMAC Verification
// Run: node backend-lab/04-outbox-idempotency-sim.mjs
// ============================================================================
import crypto from 'node:crypto';

// 1. Timing-Safe Webhook HMAC-SHA256 Verification (Razorpay / Stripe / GitHub style)
function verifyWebhookSignature(rawBody, signatureHeader, secret) {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader || '', 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b); // Prevents timing side-channel attacks!
}

// 2. Transactional Outbox + At-Least-Once Relay + Poison-Pill DLQ
const outbox = [];
const dlq = [];
const processedEventIds = new Set();
let deliveredSideEffects = 0;

function createOrderWithOutbox(orderId, shouldPoison = false) {
  // Atomic DB tx: INSERT order + INSERT outbox row together!
  outbox.push({
    id: `evt_${orderId}`,
    orderId,
    payload: { orderId, amount: 129900, poison: shouldPoison },
    status: 'PENDING',
    attempts: 0,
  });
}

function consumeEventIdempotently(evt) {
  if (processedEventIds.has(evt.id)) {
    return { status: 'DUPLICATE_SKIPPED' };
  }
  if (evt.payload.poison) {
    throw new Error('Malformed downstream payload (permanent error)');
  }
  processedEventIds.add(evt.id);
  deliveredSideEffects++;
  return { status: 'PROCESSED' };
}

function relayBatch(maxRetries = 3, simulateBrokerDup = false) {
  for (const evt of outbox) {
    if (evt.status !== 'PENDING') continue;
    try {
      evt.attempts++;
      consumeEventIdempotently(evt);
      if (simulateBrokerDup) {
        // Broker redelivers the same event due to network blip before ACK!
        consumeEventIdempotently(evt);
      }
      evt.status = 'PUBLISHED';
    } catch (err) {
      if (evt.attempts >= maxRetries) {
        evt.status = 'DEAD';
        dlq.push({ id: evt.id, error: err.message, attempts: evt.attempts });
      }
    }
  }
}

console.log('\n=== LAB 04: Outbox + Idempotency + DLQ + Webhook HMAC ===\n');
const raw = JSON.stringify({ event: 'payment.captured', orderId: 'ord_99' });
const secret = 'whsec_demo_secret_key';
const validSig = crypto.createHmac('sha256', secret).update(raw).digest('hex');

console.log('HMAC valid signature accepted :', verifyWebhookSignature(raw, validSig, secret));
console.log('HMAC tampered body rejected   :', !verifyWebhookSignature(raw + ' ', validSig, secret));

createOrderWithOutbox('ord_101', false);
createOrderWithOutbox('ord_102', true); // Poison message -> must land in DLQ after 3 tries!
relayBatch(3, true);
relayBatch(3, true);
relayBatch(3, true);

console.table(outbox.map((e) => ({ id: e.id, status: e.status, attempts: e.attempts })));
console.log('Delivered side effects (with forced duplicate delivery):', deliveredSideEffects, '(expected: 1)');
console.log('DLQ contents:', dlq);
console.log('');
