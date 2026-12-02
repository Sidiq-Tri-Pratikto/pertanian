'use client';

import Image from 'next/image';
import { useState } from 'react';

import { Dialog } from '@/components/tr/Dialog';
import { Icon } from '@/components/tr/Icon';
import type { Locale } from '@/features/i18n/locale';
import styles from './emailExample.module.css';

const words = {
  id: {
    label: 'Contoh email', open: 'Lihat contoh email', close: 'Tutup',
    follow: ['Kabar dari RuteRamah', 'Lihat ringkasan uji coba yang dibagikan inovator.', 'Contoh email pembaruan RuteRamah dengan hasil uji rute, tautan pembaruan, dan pilihan berhenti mengikuti.'],
    digest: ['Pilihan inovasi minggu ini', 'Lihat inovasi yang cocok dengan minat Anda.', 'Contoh email mingguan dengan ringkasan inovasi, alasan kecocokan, dan pilihan untuk mengatur minat.'],
  },
  en: {
    label: 'Sample email', open: 'View sample email', close: 'Close',
    follow: ['News from RuteRamah', 'See a field test update from its inventor.', 'Sample RuteRamah email with field test results, a link to the update and an unfollow option.'],
    digest: ['This week’s inventions', 'See inventions that match your interests.', 'Sample weekly email with an invention summary, reasons for the match and interest settings.'],
  },
};

export function EmailExample({ locale, kind }: { locale: Locale; kind: 'follow' | 'digest' }) {
  const [open, setOpen] = useState(false);
  const copy = words[locale];
  const [subject, detail, alt] = copy[kind];
  const src = `/email-examples/${kind}-${locale}.png`;
  return <>
    <button type="button" className={styles.sample} onClick={() => setOpen(true)} aria-haspopup="dialog">
      <span className={styles.thumb} aria-hidden="true"><Image src={src} alt="" fill sizes="88px" /></span>
      <span className={styles.meta}><small><Icon name="mail" size="small" />TemuRiset</small>
        <strong>{subject}</strong><span>{detail}</span><b>{copy.open}</b></span>
    </button>
    <Dialog open={open} onClose={() => setOpen(false)} title={copy.label} scrollRegionLabel={subject} secondary={{label: copy.close, onClick: () => setOpen(false)}}>
      <Image className={styles.full} src={src} width={560} height={kind === 'digest' ? 810 : 530} sizes="(max-width: 600px) 90vw, 480px" alt={alt} unoptimized />
    </Dialog>
  </>;
}
