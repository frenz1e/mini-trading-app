import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

type Theme = 'light' | 'dark';

const darkQuery = '(prefers-color-scheme: dark)';

/**
 * Replaces `window.matchMedia` with a device whose colour scheme the test
 * picks and can change while the app runs. jsdom's own always prefers light.
 */
function stubDevice(initial: Theme) {
  let scheme = initial;

  class DeviceMediaQueryList extends EventTarget {
    constructor(readonly media: string) {
      super();
    }

    get matches() {
      return this.media === darkQuery && scheme === 'dark';
    }
  }

  const lists: DeviceMediaQueryList[] = [];
  vi.stubGlobal('matchMedia', (media: string) => {
    const list = new DeviceMediaQueryList(media);
    lists.push(list);
    return list;
  });

  return {
    change(next: Theme) {
      scheme = next;
      // A copy: the app's listeners call matchMedia again, adding lists.
      const listsNow = [...lists];
      act(() => {
        for (const list of listsNow) {
          list.dispatchEvent(new Event('change'));
        }
      });
    },
  };
}

async function renderToggle() {
  const { ThemeToggle } = await import('./theme-toggle');
  render(<ThemeToggle />);
}

function expectTheme(theme: Theme) {
  const root = document.documentElement;
  expect(root.classList.contains('dark')).toBe(theme === 'dark');
  expect(root.style.colorScheme).toBe(theme);
  const otherTheme = theme === 'dark' ? 'light' : 'dark';
  screen.getByRole('button', { name: `Switch to ${otherTheme} theme` });
}

beforeEach(() => {
  // The theme reads the saved choice when its module loads, as on a page
  // load, and keeps the choice in memory: each test loads it afresh.
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.documentElement.removeAttribute('class');
  document.documentElement.removeAttribute('style');
});

test('with nothing saved, the theme follows the device setting and its changes', async () => {
  const device = stubDevice('dark');
  await renderToggle();
  expectTheme('dark');

  device.change('light');
  expectTheme('light');

  device.change('dark');
  expectTheme('dark');
});

test('the toggle switches the theme and saves the choice', async () => {
  stubDevice('light');
  await renderToggle();
  expectTheme('light');

  fireEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
  expectTheme('dark');
  expect(localStorage.getItem('theme')).toBe('dark');

  fireEvent.click(
    screen.getByRole('button', { name: 'Switch to light theme' }),
  );
  expectTheme('light');
  expect(localStorage.getItem('theme')).toBe('light');
});

test.each<{ saved: Theme; device: Theme }>([
  { saved: 'dark', device: 'light' },
  { saved: 'light', device: 'dark' },
])(
  'a saved $saved choice wins over a $device device setting and ignores its changes',
  async ({ saved, device }) => {
    localStorage.setItem('theme', saved);
    const deviceSetting = stubDevice(device);
    await renderToggle();
    expectTheme(saved);

    deviceSetting.change(saved);
    deviceSetting.change(device);
    expectTheme(saved);
  },
);

test.each<Theme>(['light', 'dark'])(
  'a saved value other than light or dark is ignored, with a %s device setting',
  async (device) => {
    localStorage.setItem('theme', 'blue');
    stubDevice(device);
    await renderToggle();
    expectTheme(device);
  },
);

test('when localStorage throws, the toggle still switches the theme, with no error', async () => {
  const blocked = () => {
    throw new DOMException('The operation is insecure.', 'SecurityError');
  };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
  const consoleError = vi.spyOn(console, 'error');
  stubDevice('light');
  await renderToggle();
  expectTheme('light');

  fireEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
  expectTheme('dark');

  fireEvent.click(
    screen.getByRole('button', { name: 'Switch to light theme' }),
  );
  expectTheme('light');
  expect(consoleError).not.toHaveBeenCalled();
});
