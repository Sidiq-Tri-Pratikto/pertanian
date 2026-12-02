import type { components } from '@/api/schema.generated';
import type { Locale } from '@/features/i18n/locale';
import { amount } from '@/features/money';

type Funding = components['schemas']['PublicProjectFunding'];

/** Use short, exact units for whole millions/billions. Keep every digit of other decimal amounts. */
export function fundingAmount(funding: Funding, locale: Locale): string {
  const prefix = funding.currency === 'IDR' && locale === 'id' ? 'Rp' : `${funding.currency}\u00a0`;
  function display(value: string): string {
    const [digits, fraction = ''] = value.split('.');
    if (!/[1-9]/.test(fraction) && /^[1-9]\d*0{6}$/.test(digits)) {
      const billions = digits.endsWith('000000000');
      const units = billions ? { id: 'miliar', en: 'billion' } : { id: 'juta', en: 'million' };
      const whole = BigInt(digits.slice(0, billions ? -9 : -6));
      return `${whole.toLocaleString(locale)} ${units[locale]}`;
    }
    const grouped = amount(value);
    return locale === 'en' ? grouped.replace(/[.,]/g, (mark) => mark === '.' ? ',' : '.') : grouped;
  }
  const min = display(funding.min);
  const max = display(funding.max);
  return min === max ? prefix + min : `${prefix}${min}–${prefix}${max}`;
}
