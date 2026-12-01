const fs = require('fs');
const path = require('path');
const { loadApp, readIndexHtml, APP_PATH, HTML_PATH } = require('./setup/loadApp');

const CSS_PATH = path.join(path.dirname(HTML_PATH), 'style.css');
const KEY = 'theme';

function html(document) {
  return document.documentElement;
}

function toggle(document) {
  document.getElementById('theme-toggle').dispatchEvent(new window.Event('click', { bubbles: true }));
}

function label(document) {
  return document.getElementById('theme-toggle').textContent;
}

describe('theme toggle (AC-1)', () => {
  test('there is a #theme-toggle button in the header', async () => {
    const { document } = await loadApp();
    const button = document.getElementById('theme-toggle');
    expect(button).not.toBeNull();
    expect(button.tagName).toBe('BUTTON');
    expect(document.getElementById('app-header').contains(button)).toBe(true);
  });

  test('clicking switches dark -> light -> dark on the <html> element', async () => {
    const { document } = await loadApp();
    expect(html(document).getAttribute('data-theme')).toBe('dark');
    toggle(document);
    expect(html(document).getAttribute('data-theme')).toBe('light');
    toggle(document);
    expect(html(document).getAttribute('data-theme')).toBe('dark');
  });

  test('the label names the theme you will get when you click', async () => {
    const { document } = await loadApp();
    expect(label(document)).toMatch(/light/i);
    expect(label(document)).not.toMatch(/dark/i);
    toggle(document);
    expect(label(document)).toMatch(/dark/i);
    expect(label(document)).not.toMatch(/light/i);
  });
});

describe('AC-4 default theme', () => {
  test('with nothing stored the dashboard loads dark', async () => {
    const { document } = await loadApp();
    expect(html(document).getAttribute('data-theme')).toBe('dark');
  });

  test('the OS colour-scheme preference is ignored: light OS still gives dark and matchMedia is never called', async () => {
    const original = window.matchMedia;
    const stub = jest.fn((query) => ({
      matches: /light/.test(query),
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {}
    }));
    window.matchMedia = stub;
    try {
      const { document } = await loadApp();
      expect(html(document).getAttribute('data-theme')).toBe('dark');
      expect(stub).not.toHaveBeenCalled();
    } finally {
      window.matchMedia = original;
    }
  });

  test('an invalid stored value falls back to dark', async () => {
    const { document } = await loadApp({ storedTheme: 'purple' });
    expect(html(document).getAttribute('data-theme')).toBe('dark');
  });
});

describe('persistence (AC-3)', () => {
  test('clicking stores the chosen theme in localStorage', async () => {
    const { document } = await loadApp();
    toggle(document);
    expect(window.localStorage.getItem(KEY)).toBe('light');
    toggle(document);
    expect(window.localStorage.getItem(KEY)).toBe('dark');
  });

  test('a stored light theme is restored on load', async () => {
    const { document } = await loadApp({ storedTheme: 'light' });
    expect(html(document).getAttribute('data-theme')).toBe('light');
    expect(label(document)).toMatch(/dark/i);
  });

  test('a stored dark theme is restored on load', async () => {
    const { document } = await loadApp({ storedTheme: 'dark' });
    expect(html(document).getAttribute('data-theme')).toBe('dark');
  });

  describe('when localStorage throws', () => {
    afterEach(() => jest.restoreAllMocks());

    test('the app still loads dark and the toggle still works', async () => {
      jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      const { document } = await loadApp();
      expect(html(document).getAttribute('data-theme')).toBe('dark');
      toggle(document);
      expect(html(document).getAttribute('data-theme')).toBe('light');
    });
  });
});

describe('colours live in CSS variables (AC-2)', () => {
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const withoutVariableBlocks = css.replace(/:root[^{]*\{[^}]*\}/g, '');

  test('style.css defines both a dark and a light palette', () => {
    expect(css).toMatch(/:root\[data-theme="dark"\]/);
    expect(css).toMatch(/:root\[data-theme="light"\]/);
  });

  test('no colour literal remains outside the palette blocks', () => {
    expect(withoutVariableBlocks).not.toMatch(/:\s*[^;{}]*#[0-9a-fA-F]{3,8}\b/);
    expect(withoutVariableBlocks).not.toMatch(/rgba?\(/);
  });

  test.each(['.chart-svg .bar', '.chart-svg .bar.warn', '.chart-svg .bar-label', '.chart-svg .bar-value'])(
    'chart rule %s takes its fill from a variable',
    (selector) => {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rule = withoutVariableBlocks.match(new RegExp(escaped + '\\s*\\{([^}]*)\\}'));
      expect(rule).not.toBeNull();
      expect(rule[1]).toMatch(/fill:\s*var\(--[a-z-]+\)/);
    }
  );

  test('app.js contains no colour literals', () => {
    const js = fs.readFileSync(APP_PATH, 'utf8');
    expect(js).not.toMatch(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![\w-])|rgba?\(/);
  });
});

describe('no flash of the wrong theme before app.js runs', () => {
  function headScript() {
    const match = readIndexHtml().match(/<head>[\s\S]*?<script>([\s\S]*?)<\/script>[\s\S]*?<\/head>/);
    expect(match).not.toBeNull();
    return match[1];
  }

  function runHeadScript(stored) {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    if (stored !== undefined) {
      window.localStorage.setItem(KEY, stored);
    }
    new Function(headScript())();
    return document.documentElement.getAttribute('data-theme');
  }

  test('index.html has an inline <head> script, before the stylesheet-dependent body', () => {
    expect(headScript().length).toBeGreaterThan(0);
  });

  test('it applies a stored light theme before first paint', () => {
    expect(runHeadScript('light')).toBe('light');
  });

  test('it applies dark when nothing is stored or the value is invalid', () => {
    expect(runHeadScript()).toBe('dark');
    expect(runHeadScript('purple')).toBe('dark');
  });

  test('it does not throw when localStorage is blocked', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      expect(runHeadScript()).toBe('dark');
    } finally {
      jest.restoreAllMocks();
    }
  });

  test('the button already has a label in the static HTML', () => {
    expect(readIndexHtml()).toMatch(/<button id="theme-toggle"[^>]*>\s*Light theme\s*<\/button>/);
  });
});
