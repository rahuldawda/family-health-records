import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';

/** The sign before something the person should know: a picture in Standard, the letter sign in Calm (look.css shows one of them; components.md section 13). It only repeats the words, so it is not read. */
export function InfoSign() {
  const { t } = useTranslation();
  return <><span className="info-sign info-sign--letter" aria-hidden="true">{t('common.iconInfo')}</span><Icon name="circle-info" className="info-sign" /></>;
}
