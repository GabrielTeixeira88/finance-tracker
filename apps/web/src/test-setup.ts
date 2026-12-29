import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { changeLanguage, DEFAULT_LANGUAGE, initI18n } from './i18n/index.ts';

await initI18n(DEFAULT_LANGUAGE);

// jsdom has the <dialog> element but not its methods.
const dialogMethods = HTMLDialogElement.prototype as Partial<HTMLDialogElement>;
dialogMethods.showModal ??= function showModal(this: HTMLDialogElement) {
  this.open = true;
};
dialogMethods.close ??= function close(this: HTMLDialogElement) {
  this.open = false;
  this.dispatchEvent(new Event('close'));
};

// jsdom has no media queries. The computer counts as light unless a test says otherwise.
window.matchMedia ??= (media) =>
  Object.assign(new EventTarget(), {
    matches: false,
    media,
    onchange: null,
    addListener() {},
    removeListener() {},
  });

afterEach(async () => {
  cleanup();
  await changeLanguage(DEFAULT_LANGUAGE);
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});
