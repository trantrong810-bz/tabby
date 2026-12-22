import { useTranslation } from 'react-i18next'
import introArt from '../assets/intro.svg'

/**
 * Màn giới thiệu hiện ở vùng chính mỗi khi không có tab nào đang được xem,
 * không chỉ lần đầu mở app.
 */
export function IntroScreen({ backgroundCount }: { backgroundCount: number }) {
  const { t } = useTranslation()
  const running = backgroundCount > 0
  return (
    <section className="main-intro" aria-labelledby="intro-title">
      <img className="main-intro-art" src={introArt} alt="" />
      <p className={running ? 'main-intro-status running' : 'main-intro-status'}>
        <span className="main-intro-dot" aria-hidden="true" />
        {running ? t('main.backgroundTitle', { count: backgroundCount }) : t('main.emptyTitle')}
      </p>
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
