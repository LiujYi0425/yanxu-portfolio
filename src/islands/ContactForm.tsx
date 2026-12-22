import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react';
import { CONTACT_LIMITS, validateContact } from '../../shared/contact-schema.js';

type Status = 'idle' | 'submitting' | 'success' | 'fallback' | 'error';
type Locale = 'en' | 'zh';

interface FormState {
  name: string;
  email: string;
  topic: string;
  message: string;
  consent: boolean;
  website: string;
}

interface ApiResponse {
  ok?: boolean;
  delivered?: boolean;
  code?: string;
  errors?: Record<string, string>;
}

interface Labels {
  formTitle: string;
  formEn: string;
  formLead: string;
  name: string;
  namePlaceholder: string;
  email: string;
  emailPlaceholder: string;
  topic: string;
  message: string;
  messagePlaceholder: string;
  messageHint: string;
  consent: string;
  privacyLink: string;
  submit: string;
  submitting: string;
  again: string;
  successTitle: string;
  successBody: string;
  fallbackTitle: string;
  fallbackBody: string;
  fallbackAction: string;
  errorTitle: string;
  errorBody: string;
  honeypot: string;
  required: string;
  errors: Record<string, string>;
}

interface Props {
  locale: Locale;
  labels: Labels;
  topics: Array<{ id: string; label: string }>;
  email: string;
  privacyHref: string;
}

function checkForm(state: FormState): Record<string, string> {
  return validateContact(state, { checkSpam: false }).errors;
}

export default function ContactForm({ locale: _locale, labels, topics, email, privacyHref }: Props) {
  const [form, setForm] = useState<FormState>({
    name: '',
    email: '',
    topic: topics[0]?.id ?? 'work',
    message: '',
    consent: false,
    website: '',
  });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>('idle');
  const startedAtRef = useRef<number>(0);
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  const liveErrors = useMemo(() => checkForm(form), [form]);
  const errors: Record<string, string> = { ...serverErrors, ...liveErrors };
  const messageFor = (code: string) => labels.errors[code] ?? labels.errors.formInvalid ?? code;
  const visibleError = (field: string) => (attempted || touched[field] ? errors[field] : undefined);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setServerErrors({});
  };
  const markTouched = (field: string) => setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));

  const buildMailto = () => {
    const topic = topics.find((item) => item.id === form.topic);
    const subject = `[${topic?.label ?? form.topic}] ${form.name}`.trim();
    const body = `${form.message}\n\n— ${form.name} (${form.email})`;
    return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const triggerFallback = () => {
    const anchor = document.createElement('a');
    anchor.href = buildMailto();
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setStatus('fallback');
  };

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === 'submitting') return;
    setAttempted(true);
    if (Object.keys(liveErrors).length > 0) {
      const order = ['name', 'email', 'topic', 'message', 'consent'];
      const first = order.find((field) => liveErrors[field]) ?? order[0];
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }

    setStatus('submitting');
    const startedAt = startedAtRef.current || Date.now();
    const wait = Math.max(0, CONTACT_LIMITS.minElapsedMs + 100 - (Date.now() - startedAt));
    if (wait > 0) await new Promise((resolve) => window.setTimeout(resolve, wait));

    const payload = {
      name: form.name,
      email: form.email,
      topic: form.topic,
      message: form.message,
      consent: form.consent,
      website: form.website,
      startedAt,
    };
    const endpoint = `${import.meta.env.BASE_URL}api/contact`.replace(/([^:]\/)\/+/g, '$1');

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => null)) as ApiResponse | null;
      if (response.ok && data?.ok) {
        setStatus('success');
        return;
      }
      if (response.status === 400 && data?.errors) {
        setServerErrors(data.errors);
        setAttempted(true);
        setStatus('idle');
        const first = Object.keys(data.errors)[0];
        if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
        return;
      }
      if (data?.code === 'RATE_LIMITED') {
        setStatus('error');
        return;
      }
      triggerFallback();
    } catch {
      triggerFallback();
    }
  };

  const reset = () => {
    setForm({ name: '', email: '', topic: topics[0]?.id ?? 'work', message: '', consent: false, website: '' });
    setTouched({});
    setServerErrors({});
    setAttempted(false);
    setStatus('idle');
    startedAtRef.current = Date.now();
    window.setTimeout(() => nameRef.current?.focus(), 40);
  };

  if (status === 'success' || status === 'fallback') {
    const success = status === 'success';
    return (
      <div className="form-result" role="status">
        <span className="result-seal" aria-hidden="true">{success ? '✓' : '✉'}</span>
        <h2>{success ? labels.successTitle : labels.fallbackTitle}</h2>
        <p>{success ? labels.successBody : labels.fallbackBody}</p>
        <div className="result-email"><span>{email}</span></div>
        <div className="result-actions">
          {!success && (
            <a className="btn btn--glass" href={buildMailto()}>
              {labels.fallbackAction}
            </a>
          )}
          <button type="button" className="btn btn--primary" onClick={reset}>
            {labels.again}
          </button>
        </div>
      </div>
    );
  }

  const messageDescribedBy = ['contact-message-hint', visibleError('message') ? 'contact-message-error' : ''].filter(Boolean).join(' ');

  return (
    <form ref={formRef} className="contact-form" action={`mailto:${email}`} method="post" encType="text/plain" onSubmit={handleSubmit} noValidate>
      <div className="form-head">
        <p className="mini-label">{labels.formEn}</p>
        <h2>{labels.formTitle}</h2>
        <p>{labels.formLead}</p>
      </div>

      <div className="form-row">
        <div className={`field ${visibleError('name') ? 'has-error' : ''}`}>
          <label htmlFor="contact-name">{labels.name} <span className="req" aria-hidden="true">*</span></label>
          <input
            ref={nameRef}
            id="contact-name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder={labels.namePlaceholder}
            value={form.name}
            onChange={(event) => update('name', event.target.value)}
            onBlur={() => markTouched('name')}
            maxLength={80}
            aria-required="true"
            aria-invalid={visibleError('name') ? true : undefined}
            aria-describedby={visibleError('name') ? 'contact-name-error' : undefined}
          />
          {visibleError('name') && <p className="field-error" id="contact-name-error">{messageFor(visibleError('name') as string)}</p>}
        </div>
        <div className={`field ${visibleError('email') ? 'has-error' : ''}`}>
          <label htmlFor="contact-email">{labels.email} <span className="req" aria-hidden="true">*</span></label>
          <input
            id="contact-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder={labels.emailPlaceholder}
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            onBlur={() => markTouched('email')}
            maxLength={CONTACT_LIMITS.emailMax}
            aria-required="true"
            aria-invalid={visibleError('email') ? true : undefined}
            aria-describedby={visibleError('email') ? 'contact-email-error' : undefined}
          />
          {visibleError('email') && <p className="field-error" id="contact-email-error">{messageFor(visibleError('email') as string)}</p>}
        </div>
      </div>

      <fieldset className={`field topic-fieldset ${visibleError('topic') ? 'has-error' : ''}`}>
        <legend>{labels.topic} <span className="req" aria-hidden="true">*</span></legend>
        <div className="topic-group">
          {topics.map((topic) => (
            <label key={topic.id} className={`topic-chip ${form.topic === topic.id ? 'is-checked' : ''}`}>
              <input
                type="radio"
                name="topic"
                value={topic.id}
                checked={form.topic === topic.id}
                onChange={() => update('topic', topic.id)}
                onBlur={() => markTouched('topic')}
              />
              <span>{topic.label}</span>
            </label>
          ))}
        </div>
        {visibleError('topic') && <p className="field-error" id="contact-topic-error">{messageFor(visibleError('topic') as string)}</p>}
      </fieldset>

      <div className={`field field--message ${visibleError('message') ? 'has-error' : ''}`}>
        <div className="field__label-row">
          <label htmlFor="contact-message">{labels.message} <span className="req" aria-hidden="true">*</span></label>
          <span className="field__hint" id="contact-message-hint">{labels.messageHint} · <span aria-hidden="true">{form.message.length}/{CONTACT_LIMITS.messageMax}</span></span>
        </div>
        <textarea
          id="contact-message"
          name="message"
          rows={4}
          placeholder={labels.messagePlaceholder}
          value={form.message}
          onChange={(event) => update('message', event.target.value)}
          onBlur={() => markTouched('message')}
          maxLength={CONTACT_LIMITS.messageMax}
          aria-required="true"
          aria-invalid={visibleError('message') ? true : undefined}
          aria-describedby={messageDescribedBy}
        />
        {visibleError('message') && <p className="field-error" id="contact-message-error">{messageFor(visibleError('message') as string)}</p>}
      </div>

      <div className="hp-field" aria-hidden="true">
        <label htmlFor="contact-website">{labels.honeypot}</label>
        <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={form.website} onChange={(event) => update('website', event.target.value)} />
      </div>

      <div className={`field field--consent ${visibleError('consent') ? 'has-error' : ''}`}>
        <div className="consent-row">
          <label className="consent-label" htmlFor="contact-consent">
            <input
              id="contact-consent"
              name="consent"
              type="checkbox"
              checked={form.consent}
              onChange={(event) => update('consent', event.target.checked)}
              onBlur={() => markTouched('consent')}
              aria-required="true"
              aria-invalid={visibleError('consent') ? true : undefined}
              aria-describedby={visibleError('consent') ? 'contact-consent-error' : undefined}
            />
            <span className="checkbox-ui" aria-hidden="true">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4 10-10" /></svg>
            </span>
            <span>{labels.consent}</span>
          </label>
          <a className="link-arrow" href={privacyHref}>{labels.privacyLink}</a>
        </div>
        {visibleError('consent') && <p className="field-error" id="contact-consent-error">{messageFor(visibleError('consent') as string)}</p>}
      </div>

      {attempted && Object.keys(liveErrors).length > 0 && (
        <p className="form-summary" role="alert">{labels.errors.formInvalid}</p>
      )}
      {status === 'error' && (
        <div className="form-alert" role="alert">
          <strong>{labels.errorTitle}</strong>
          <span>{labels.errorBody}</span>
        </div>
      )}

      <div className="form-actions">
        <button type="submit" className="btn btn--primary btn--lg" disabled={status === 'submitting'} aria-busy={status === 'submitting'}>
          {status === 'submitting' ? labels.submitting : labels.submit}
          {status !== 'submitting' && (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>
          )}
        </button>
      </div>
    </form>
  );
}
