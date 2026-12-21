export const CONTACT_LIMITS = Object.freeze({
  nameMin: 2,
  nameMax: 40,
  messageMin: 10,
  messageMax: 1000,
  emailMax: 254,
  minElapsedMs: 2500,
  maxElapsedMs: 7 * 24 * 60 * 60 * 1000,
});

export const CONTACT_TOPICS = Object.freeze(['work', 'project', 'hello', 'press']);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Single source of truth for contact-form validation.
 * Shared by the browser form, the Vercel/Netlify functions and the unit tests.
 * `options.checkSpam = false` gives a pure field-only validation pass (used live in the form).
 */
export function validateContact(input, options = {}) {
  const payload = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const errors = {};
  let spam = false;

  if (options.checkSpam !== false) {
    if (typeof payload.website === 'string' && payload.website.trim() !== '') {
      spam = true;
    }

    const startedAt = Number(payload.startedAt);
    const now = Date.now();
    if (
      !Number.isFinite(startedAt) ||
      now - startedAt < CONTACT_LIMITS.minElapsedMs ||
      now - startedAt > CONTACT_LIMITS.maxElapsedMs
    ) {
      spam = true;
    }
  }

  const name =
    typeof payload.name === 'string' ? payload.name.trim().replace(/\s+/g, ' ') : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const topic = typeof payload.topic === 'string' ? payload.topic.trim() : '';
  const message = typeof payload.message === 'string' ? payload.message.trim() : '';
  const consent = payload.consent === true;

  if (name === '') errors.name = 'name_required';
  else if (name.length < CONTACT_LIMITS.nameMin || name.length > CONTACT_LIMITS.nameMax) {
    errors.name = 'name_length';
  }

  if (email === '') errors.email = 'email_required';
  else if (email.length > CONTACT_LIMITS.emailMax || !EMAIL_RE.test(email)) {
    errors.email = 'email_invalid';
  }

  if (!CONTACT_TOPICS.includes(topic)) errors.topic = 'topic_invalid';

  if (message === '') errors.message = 'message_required';
  else if (message.length < CONTACT_LIMITS.messageMin) errors.message = 'message_required';
  else if (message.length > CONTACT_LIMITS.messageMax) errors.message = 'message_length';

  if (!consent) errors.consent = 'consent_required';

  return {
    ok: !spam && Object.keys(errors).length === 0,
    spam,
    errors,
    value: { name, email, topic, message },
  };
}
