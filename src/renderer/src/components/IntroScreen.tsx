import { useTranslation } from 'react-i18next'
import introArt from '../assets/intro.svg'

/** Màn chào lần đầu mở app, hiện ở vùng chính khi chưa mở tài khoản nào. */
export function IntroScreen() {
  const { t } = useTranslation()
  return (
    <section className="main-intro" aria-labelledby="intro-title">
      <img className="main-intro-art" src={introArt} alt="" />
      <h1 id="intro-title" className="main-intro-title">
        {t('intro.title')}
      </h1>
      <p className="main-intro-lead">{t('intro.lead')}</p>
      <ol className="main-intro-steps">
        <li>{t('intro.step1')}</li>
        <li>{t('intro.step2')}</li>
        <li>{t('intro.step3')}</li>
      </ol>
    </section>
  )
}
