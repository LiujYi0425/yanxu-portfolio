import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react';
import { CONTACT_LIMITS, validateContact } from '../../shared/contact-schema.js';
import { site, useI18n } from '../lib/i18n';
import { track } from '../lib/analytics';
import { copyText } from '../lib/hooks';
import { toast } from '../lib/toast';
import {
  ArrowRight,
  ArrowUpRight,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  SpinnerIcon,
} from './Icons';
import { SectionHeader } from './SectionHeader';
import { PrivacyDialog } from './PrivacyDialog';

interface FormState {
  name: string;
  email: string;
  topic: string;
  message: string;
  consent: boolean;
  website: string;
}

type Status = 'idle' | 'submitting' | 'success' | 'fallback' | 'error';

interface ApiResponse {
  ok?: boolean;
  delivered?: boolean;
  code?: string;
  errors?: Record<string, string>;
}

const initialForm = (): FormState => ({
  name: '',
  email: '',
  topic: site.contact.topics[0]?.id ?? 'work',
  message: '',
  consent: false,
  website: '',
});

/** Pure field validation using the shared schema (timing/honeypot are server-only concerns). */
function checkForm(state: FormState): Record<string, string> {
  return validateContact(state, { checkSpam: false }).errors;
}

export function Contact() {
  const { L, t, locale } = useI18n();
  const [form, setForm] = useState<FormState>(initialForm);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>('idle');
  const [privacyOpen, setPrivacyOpen] = useState(false);
  /** Timestamp when this letter started; initialised on mount and on reset. */
  const startedAtRef = useRef<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  const liveErrors = useMemo(() => checkForm(form), [form]);
  const errors: Record<string, string> = { ...serverErrors, ...liveErrors };

  const errorMessage = (code: string) =>
    (t.contact.errors as Record<string, string>)[code] ?? t.contact.errors.formInvalid;

  const visibleError = (field: string) =>
    attempted || touched[field] ? errors[field] : undefined;

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setServerErrors({});
  };

  const markTouched = (field: string) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  };

  const buildMailto = () => {
    const topic = site.contact.topics.find((item) => item.id === form.topic);
    const topicName = topic ? (locale === 'zh' ? topic.zh : topic.en) : '';
    const subject = `[${topicName}] ${form.name}`.trim();
    const body = `${form.message}\n\n— ${form.name} (${form.email})`;
    return `mailto:${site.contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const triggerMailto = () => {
    const href = buildMailto();
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setStatus('fallback');
    track('contact_fallback_mailto');
    toast(t.toast.mailto, 'info');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === 'submitting') return;

    setAttempted(true);
    if (Object.keys(liveErrors).length > 0) {
      const order = ['name', 'email', 'topic', 'message', 'consent'];
      const first = order.find((field) => liveErrors[field]) ?? order[0];
      formRef.current
        ?.querySelector<HTMLElement>(`[name="${first}"]`)
        ?.focus({ preventScroll: false });
      return;
    }

    setStatus('submitting');
    track('contact_submit', { topic: form.topic });

    const startedAt = startedAtRef.current ?? Date.now();
    if (startedAtRef.current === null) startedAtRef.current = startedAt;
    const elapsed = Date.now() - startedAt;
    const wait = Math.max(0, CONTACT_LIMITS.minElapsedMs + 100 - elapsed);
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

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => null)) as ApiResponse | null;

      if (response.ok && data?.ok) {
        setStatus('success');
        track('contact_success', { topic: form.topic });
        return;
      }
      if (response.status === 400 && data?.errors) {
        setServerErrors(data.errors);
        setAttempted(true);
        setStatus('idle');
        const first = Object.keys(data.errors)[0];
        if (first) {
          formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
        }
        return;
      }
      if (data?.code === 'RATE_LIMITED') {
        setStatus('error');
        return;
      }
      // 503 (mail not configured), 404/405 (static host), 5xx or non-JSON → mailto fallback
      triggerMailto();
    } catch {
      triggerMailto();
    }
  };

  const reset = () => {
    setForm(initialForm());
    setTouched({});
    setServerErrors({});
    setAttempted(false);
    setStatus('idle');
    startedAtRef.current = Date.now();
    window.setTimeout(() => nameRef.current?.focus(), 30);
  };

  const copyEmail = async () => {
    const ok = await copyText(site.contact.email);
    toast(ok ? t.toast.copied : t.toast.copyFail, ok ? 'success' : 'warn');
  };

  const handleSocial = (event: MouseEvent<HTMLAnchorElement>, placeholder?: boolean) => {
    if (placeholder) {
      event.preventDefault();
      toast(t.toast.placeholder, 'warn');
      return;
    }
    track('social_click');
  };

  const isResult = status === 'success' || status === 'fallback';
  const attemptedInvalid = attempted && Object.keys(liveErrors).length > 0;
  const messageDescribedBy = [
    'contact-message-hint',
    visibleError('message') ? 'contact-message-error' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section id="contact" className="section contact" aria-labelledby="contact-title">
      <div className="contact-glow" aria-hidden="true" />
      <div className="container">
        <SectionHeader id="contact" onDark />

        <div className="contact-grid">
          <div className="contact-intro" data-reveal>
            <h3 className="contact-big-title">
              {L(site.contact.title)}
            </h3>
            <p className="contact-lead">{L(site.contact.body)}</p>

            <div className="contact-direct">
              <p className="eyebrow">{t.contact.direct}</p>
              <a className="contact-email" href={`mailto:${site.contact.email}`}>
                {site.contact.email}
                <ArrowUpRight size={24} />
              </a>
              <button type="button" className="copy-btn" onClick={copyEmail}>
                <CopyIcon size={15} />
                <span>{t.common.copyEmail}</span>
              </button>
            </div>

            <dl className="contact-facts">
              <div>
                <dt>
                  <ClockIcon size={16} />
                  {t.contact.responseLabel}
                </dt>
                <dd>{L(site.contact.responseTime)}</dd>
              </div>
              <div>
                <dt>{site.brand.timezone}</dt>
                <dd>{site.brand.coordinates}</dd>
              </div>
            </dl>

            <div className="contact-socials">
              <p className="eyebrow">{t.contact.elsewhere}</p>
              <ul>
                {site.contact.socials.map((social) => (
                  <li key={social.url}>
                    <a
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => handleSocial(event, social.placeholder)}
                    >
                      {L(social.label)}
                      <ArrowUpRight size={15} />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="form-card" data-reveal>
            <span className="form-stripe" aria-hidden="true" />
            {isResult ? (
              <div className="form-result" role="status">
                <span className="result-seal" aria-hidden="true">
                  {status === 'success' ? '寄' : '邮'}
                </span>
                <p className="eyebrow form-result-eyebrow">
                  {status === 'success' ? t.contact.successEn : 'MAILTO · FALLBACK'}
                </p>
                <h3>{status === 'success' ? t.contact.successTitle : t.contact.fallbackTitle}</h3>
                <p>
                  {status === 'success' ? t.contact.successBody : t.contact.fallbackBody}
                </p>
                <div className="result-email">
                  <code>{site.contact.email}</code>
                  <button type="button" className="icon-btn" onClick={copyEmail} aria-label={t.common.copyEmail}>
                    <CopyIcon size={17} />
                  </button>
                </div>
                <div className="result-actions">
                  {status === 'fallback' && (
                    <a className="btn btn--line btn--md" href={buildMailto()}>
                      <span>{t.contact.direct}</span>
                      <ArrowUpRight size={16} />
                    </a>
                  )}
                  <button type="button" className="btn btn--ink btn--md" onClick={reset}>
                    <span>{t.contact.again}</span>
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            ) : (
              <form ref={formRef} className="contact-form" onSubmit={handleSubmit} noValidate>
                <div className="form-head">
                  <div>
                    <h3>
                      {t.contact.formTitle}
                      <em>{t.contact.formEn}</em>
                    </h3>
                  </div>
                  <span className="form-mark" aria-hidden="true">
                    信
                  </span>
                </div>

                <div className="form-row">
                  <div className={`field ${visibleError('name') ? 'has-error' : ''}`}>
                    <label htmlFor="contact-name">
                      {t.contact.name}
                      <span className="req" aria-hidden="true">*</span>
                    </label>
                    <input
                      ref={nameRef}
                      id="contact-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      placeholder={t.contact.namePlaceholder}
                      value={form.name}
                      onChange={(event) => update('name', event.target.value)}
                      onBlur={() => markTouched('name')}
                      maxLength={80}
                      aria-required="true"
                      aria-invalid={visibleError('name') ? true : undefined}
                      aria-describedby={visibleError('name') ? 'contact-name-error' : undefined}
                    />
                    {visibleError('name') && (
                      <p className="field-error" id="contact-name-error">
                        {errorMessage(visibleError('name') as string)}
                      </p>
                    )}
                  </div>

                  <div className={`field ${visibleError('email') ? 'has-error' : ''}`}>
                    <label htmlFor="contact-email">
                      {t.contact.email}
                      <span className="req" aria-hidden="true">*</span>
                    </label>
                    <input
                      id="contact-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder={t.contact.emailPlaceholder}
                      value={form.email}
                      onChange={(event) => update('email', event.target.value)}
                      onBlur={() => markTouched('email')}
                      maxLength={CONTACT_LIMITS.emailMax}
                      aria-required="true"
                      aria-invalid={visibleError('email') ? true : undefined}
                      aria-describedby={visibleError('email') ? 'contact-email-error' : undefined}
                    />
                    {visibleError('email') && (
                      <p className="field-error" id="contact-email-error">
                        {errorMessage(visibleError('email') as string)}
                      </p>
                    )}
                  </div>
                </div>

                <fieldset className={`field topic-fieldset ${visibleError('topic') ? 'has-error' : ''}`}>
                  <legend>
                    {t.contact.topic}
                    <span className="req" aria-hidden="true">*</span>
                  </legend>
                  <div className="topic-options">
                    {site.contact.topics.map((topic, index) => (
                      <label
                        key={topic.id}
                        className={`topic-chip topic-chip--${index + 1} ${form.topic === topic.id ? 'is-checked' : ''}`}
                      >
                        <input
                          type="radio"
                          name="topic"
                          value={topic.id}
                          checked={form.topic === topic.id}
                          onChange={() => update('topic', topic.id)}
                          onBlur={() => markTouched('topic')}
                        />
                        <span>{locale === 'zh' ? topic.zh : topic.en}</span>
                      </label>
                    ))}
                  </div>
                  {visibleError('topic') && (
                    <p className="field-error" id="contact-topic-error">
                      {errorMessage(visibleError('topic') as string)}
                    </p>
                  )}
                </fieldset>

                <div className={`field field--message ${visibleError('message') ? 'has-error' : ''}`}>
                  <div className="field-label-row">
                    <label htmlFor="contact-message">
                      {t.contact.message}
                      <span className="req" aria-hidden="true">*</span>
                    </label>
                    <span className="field-hint" id="contact-message-hint">
                      {t.contact.messageHint} · <span aria-hidden="true">{form.message.length}/{CONTACT_LIMITS.messageMax}</span>
                    </span>
                  </div>
                  <textarea
                    id="contact-message"
                    name="message"
                    rows={5}
                    placeholder={t.contact.messagePlaceholder}
                    value={form.message}
                    onChange={(event) => update('message', event.target.value)}
                    onBlur={() => markTouched('message')}
                    maxLength={CONTACT_LIMITS.messageMax}
                    aria-required="true"
                    aria-invalid={visibleError('message') ? true : undefined}
                    aria-describedby={messageDescribedBy}
                  />
                  {visibleError('message') && (
                    <p className="field-error" id="contact-message-error">
                      {errorMessage(visibleError('message') as string)}
                    </p>
                  )}
                </div>

                {/* Honeypot: hidden from people and assistive tech, tempting to bots */}
                <div className="hp-field" aria-hidden="true">
                  <label htmlFor="contact-website">{t.contact.honeypot}</label>
                  <input
                    id="contact-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={form.website}
                    onChange={(event) => update('website', event.target.value)}
                  />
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
                        <CheckIcon size={13} />
                      </span>
                      <span>{t.contact.consent}</span>
                    </label>
                    <button type="button" className="link-btn" onClick={() => setPrivacyOpen(true)}>
                      {t.contact.privacyLink}
                    </button>
                  </div>
                  {visibleError('consent') && (
                    <p className="field-error" id="contact-consent-error">
                      {errorMessage(visibleError('consent') as string)}
                    </p>
                  )}
                </div>

                {attemptedInvalid && (
                  <p className="form-summary" role="alert">
                    {t.contact.errors.formInvalid}
                  </p>
                )}
                {status === 'error' && (
                  <div className="form-alert" role="alert">
                    <strong>{t.contact.errorTitle}</strong>
                    <span>{t.contact.errorBody}</span>
                  </div>
                )}

                <div className="form-submit-row">
                  <button
                    type="submit"
                    className="btn btn--ink btn--lg btn-send"
                    disabled={status === 'submitting'}
                    aria-busy={status === 'submitting'}
                  >
                    {status === 'submitting' ? (
                      <>
                        <SpinnerIcon size={18} />
                        <span>{t.contact.submitting}</span>
                      </>
                    ) : (
                      <>
                        <span>{t.contact.submit}</span>
                        <ArrowRight size={18} />
                      </>
                    )}
                  </button>
                  <p className="form-privacy">
                    {t.contact.privacyPrefix}{' '}
                    <button type="button" className="link-btn" onClick={() => setPrivacyOpen(true)}>
                      {t.contact.privacyLink}
                    </button>
                  </p>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      <PrivacyDialog open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </section>
  );
}
