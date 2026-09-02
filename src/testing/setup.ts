import '@testing-library/jest-dom/vitest';

/**
 * jsdom no implementa la API de captura de puntero ni `scrollIntoView`. Vaul —el
 * cajón de shadcn que usa la hoja de descanso— las llama al arrancar un arrastre, y sin
 * ellas cualquier toque sobre el cajón lanza una excepción no capturada. Es un hueco de
 * jsdom, no del componente: se rellena aquí y no se toca el código de la app.
 */
if (!Element.prototype.setPointerCapture) {
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.hasPointerCapture = () => false;
}

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => undefined;
}
