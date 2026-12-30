/**
 * The game fills the whole phone. On an iPhone, an app that was put on the home screen with the old see-through status bar gets a
 * page that ends above the bottom of the screen, so there the real height of the screen is used.
 */
export function fitScreen(): void {
  const root = document.documentElement, probe = document.createElement('i'); probe.style.cssText = 'position:fixed;visibility:hidden;height:env(safe-area-inset-top)'; document.body.append(probe);
  const fit = () => {
    const under = (navigator as { standalone?: boolean }).standalone === true && probe.getBoundingClientRect().height > 0, upright = innerHeight > innerWidth && innerWidth === screen.width;
    root.classList.toggle('underbar', under); const short = under && upright && innerHeight < screen.height;
    if (short) root.style.setProperty('--full', `${screen.height}px`); else root.style.removeProperty('--full');
  };
  fit(); window.addEventListener('resize', fit); window.addEventListener('pageshow', fit); document.addEventListener('visibilitychange', fit);
}
