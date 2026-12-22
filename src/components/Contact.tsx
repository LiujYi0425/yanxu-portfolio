import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { motion } from 'motion/react';
import confetti from 'canvas-confetti';
import { CONTACT_LIMITS, validateContact } from '../../shared/contact-schema.js';
import { site, useI18n } from '../lib/i18n';
import { track } from '../lib/analytics';
import { copyText, usePrefersReducedMotion } from '../lib/hooks';
import { toast } from '../lib/toast';
import {
  ArrowRight,
  ArrowUpRight,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  SparkleIcon,
  SpinnerIcon,
} from './Icons';
import { BorderBeam } from './BorderBeam';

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

function checkForm(state: FormState): Record<string, string> {
  return validateContact(state, { checkSpam: false }).errors;
}

function celebrate() {
  const colors = ['#8b7bff', '#3ed8ff', '#ff7ac8', '#ffb86b', '#6ef3c5', '#fff6ea'];
  void confetti({
    particleCount: 80,
    spread: 74,
    startVelocity: 34,
    origin: { y: 0.68 },
    colors,
    scalar: 0.9,
    ticks: 170,
    disableForReducedMotion: true,
  });
}

export function Contact({ onOpenPrivacy }: { onOpenPrivacy: () => void }) {
  const { L, t, locale } = useI18n();
  const reduced = usePrefersReducedMotion();
  const [form, setForm] = useState<FormState>(initialForm);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>('idle');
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
  const visibleError = (field: string) => (attempted || touched[field] ? errors[field] : undefined);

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
    const anchor = document.createElement('a');
    anchor.href = buildMailto();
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
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }

    setStatus('submitting');
    track('contact_submit', { topic: form.topic });

    const startedAt = startedAtRef.current ?? Date.now();
    if (startedAtRef.current === null) startedAtRef.current = startedAt;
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
        if (!reduced) celebrate();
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
    window.setTimeout(() => nameRef.current?.focus(), 40);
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
    track('social_click', { from: 'contact' });
  };

  const isResult = status === 'success' || status === 'fallback';
  const messageDescribedBy = ['contact-message-hint', visibleError('message') ? 'contact-message-error' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <section id="contact" className="section contact" aria-labelledby="contact-title">
      <div className="contact__aura" aria-hidden="true" />
      <div className="container contact__grid">
        <motion.div
          className="contact__copy"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-70px' }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        >
          <p className="eyebrow">
            <i className="eyebrow__dot" aria-hidden="true" />
            {L(site.contact.eyebrow)}
          </p>
          <h2 id="contact-title" className="contact__title">
            {L(site.contact.title)}
          </h2>
          <p className="contact__lead">{L(site.contact.lead)}</p>

          <div className="contact__direct glass accent-a1">
            <span className="mini-label">{t.contact.direct}</span>
            <a className="contact__email" href={`mailto:${site.contact.email}`}>
              {site.contact.email}
              <ArrowUpRight size={21} />
            </a>
            <button type="button" className="btn btn-glass btn--sm" onClick={copyEmail}>
              <CopyIcon size={15} />
              <span>{t.contact.copyEmail}</span>
            </button>
          </div>

          <ul className="contact__facts">
            <li className="glass-pill">
              <ClockIcon size={15} />
              {L(site.contact.responseTime)}
            </li>
            <li className="glass-pill">
              <SparkleIcon size={15} />
              {L(site.brand.status)}
            </li>
          </ul>

          <div className="contact__socials">
            <p className="mini-label">{t.contact.elsewhere}</p>
            <ul>
              {site.contact.socials.map((social) => (
                <li key={social.url}>
                  <a
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="glass-pill"
                    onClick={(event) => handleSocial(event, social.placeholder)}
                  >
                    {L(social.label)}
                    <ArrowUpRight size={14} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </motion.div>

        <motion.div
          className="contact__panel glass-strong"
          initial={{ opacity: 0, y: 34, scale: 0.98 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, margin: '-70px' }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.08 }}
        >
          <BorderBeam size={100} duration={9} colorFrom="var(--g1a)" colorTo="var(--g3a)" borderWidth={1.5} />

          {isResult ? (
            <div className="form-result" role="status">
              <span className="result-seal" aria-hidden="true">
                {status === 'success' ? '寄' : '邮'}
              </span>
              <p className="eyebrow form-result__eyebrow">
                {status === 'success' ? t.contact.successEn : 'MAILTO · FALLBACK'}
              </p>
              <h3>{status === 'success' ? t.contact.successTitle : t.contact.fallbackTitle}</h3>
              <p className="form-result__body">
                {status === 'success' ? t.contact.successBody : t.contact.fallbackBody}
              </p>
              <div className="result-email glass-pill">
                <code>{site.contact.email}</code>
                <button type="button" className="glass-btn" onClick={copyEmail} aria-label={t.contact.copyEmail}>
                  <CopyIcon size={15} />
                </button>
              </div>
              <div className="form-result__actions">
                {status === 'fallback' && (
                  <a className="btn btn-glass btn--md" href={buildMailto()}>
                    <span>{t.contact.direct}</span>
                    <ArrowUpRight size={15} />
                  </a>
                )}
                <button type="button" className="btn btn-primary btn--md" onClick={reset}>
                  <span>{t.contact.again}</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          ) : (
            <form ref={formRef} className="contact-form" onSubmit={handleSubmit} noValidate>
              <div className="form-head">
                <div>
                  <p className="mini-label">{t.contact.formEn}</p>
                  <h3>{t.contact.formTitle}</h3>
                </div>
                <span className="form-head__mark" aria-hidden="true">
                  <i />
                  <i />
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
                      className={`topic-chip accent-a${index + 1} ${form.topic === topic.id ? 'is-checked' : ''}`}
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
                <div className="field__label-row">
                  <label htmlFor="contact-message">
                    {t.contact.message}
                    <span className="req" aria-hidden="true">*</span>
                  </label>
                  <span className="field__hint" id="contact-message-hint">
                    {t.contact.messageHint} · <span aria-hidden="true">{form.message.length}/{CONTACT_LIMITS.messageMax}</span>
                  </span>
                </div>
                <textarea
                  id="contact-message"
                  name="message"
                  rows={4}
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
                  <button type="button" className="link-btn" onClick={onOpenPrivacy}>
                    {t.contact.privacyLink}
                  </button>
                </div>
                {visibleError('consent') && (
                  <p className="field-error" id="contact-consent-error">
                    {errorMessage(visibleError('consent') as string)}
                  </p>
                )}
              </div>

              {attempted && Object.keys(liveErrors).length > 0 && (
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
                  className="btn btn-primary btn--lg btn-send"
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
                  <button type="button" className="link-btn" onClick={onOpenPrivacy}>
                    {t.contact.privacyLink}
                  </button>
                </p>
              </div>
            </form>
          )}
        </motion.div>
      </div>
    </section>
  );
}
