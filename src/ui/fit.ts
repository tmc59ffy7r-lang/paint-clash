/**
 * The game fills the whole phone. On an iPhone, an app that was put on the home screen with the old see-through status bar lays its
 * page out shorter than the screen (by the height of the clock's bar) while innerHeight already reports the full screen. So nothing
 * the page says about its height is trusted there: the height of the screen itself is used.
 */
export function fitScreen(): void {
  const root = document.documentElement, probe = document.createElement('i'); probe.style.cssText = 'position:fixed;visibility:hidden;height:env(safe-area-inset-top)'; document.body.append(probe);
  const fit = () => {
    const under = (navigator as { standalone?: boolean }).standalone === true && probe.getBoundingClientRect().height > 0, tall = Math.max(screen.width, screen.height), wide = Math.min(screen.width, screen.height);
    const whole = under && Math.abs(root.clientWidth - wide) < 2; // upright, and not a window beside another app
    root.classList.toggle('underbar', whole);
    if (whole) root.style.setProperty('--full', `${tall}px`); else root.style.removeProperty('--full');
  };
  fit(); for (const e of ['resize', 'pageshow', 'orientationchange']) window.addEventListener(e, fit); document.addEventListener('visibilitychange', fit);
  // The page is now taller than what the phone thinks it shows. It must never slide.
  window.addEventListener('scroll', () => { if (root.classList.contains('underbar') && scrollY && !document.querySelector('input:focus, textarea:focus')) scrollTo(0, 0); });
}
