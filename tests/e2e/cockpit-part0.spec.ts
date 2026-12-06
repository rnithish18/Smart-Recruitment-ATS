import { expect, test } from '@playwright/test';

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'DemoPass!2026';

test.describe('Candidate Cockpit Part 0 Sidebar & StatTile Honesty Fixes', () => {
  test('sidebar wordmark stays <=2 lines, tagline 1 line, zero inner scroll cutting My profile at 1440x900 & 1366x768, empty sparklines hidden, offer caption accurate', async ({
    page,
  }) => {
    test.setTimeout(90_000);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.getByLabel('Email address').fill('candidate1@example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/candidate$/);
    await expect(page.getByText('Pending offers')).toBeVisible();

    for (const vp of [
      { width: 1440, height: 900 },
      { width: 1366, height: 768 },
    ]) {
      await page.setViewportSize(vp);

      const brandCheck = await page.evaluate(() => {
        const titleEl = document.querySelector('[data-testid="sidebar-brand-title"]');
        const taglineEl = document.querySelector('[data-testid="sidebar-brand-tagline"]');
        const scrollArea = document.querySelector('[data-testid="sidebar-scroll-area"]');
        const userCard = document.querySelector('[data-testid="sidebar-user-card"]');
        if (!titleEl || !taglineEl || !scrollArea || !userCard) {
          return { missing: true };
        }
        const titleStyle = window.getComputedStyle(titleEl);
        const taglineStyle = window.getComputedStyle(taglineEl);
        const titleLineH = parseFloat(titleStyle.lineHeight) || parseFloat(titleStyle.fontSize) * 1.25;
        const taglineLineH = parseFloat(taglineStyle.lineHeight) || parseFloat(taglineStyle.fontSize) * 1.25;
        const titleRect = titleEl.getBoundingClientRect();
        const taglineRect = taglineEl.getBoundingClientRect();
        const userCardRect = userCard.getBoundingClientRect();

        return {
          missing: false,
          titleLinesApprox: titleRect.height / titleLineH,
          taglineLinesApprox: taglineRect.height / taglineLineH,
          scrollOverflow: scrollArea.scrollHeight > scrollArea.clientHeight,
          scrollHeight: scrollArea.scrollHeight,
          clientHeight: scrollArea.clientHeight,
          userCardBottom: userCardRect.bottom,
          viewportHeight: window.innerHeight,
        };
      });

      expect(brandCheck.missing).toBe(false);
      expect(brandCheck.titleLinesApprox).toBeLessThanOrEqual(2.25);
      expect(brandCheck.taglineLinesApprox).toBeLessThanOrEqual(1.3);
      expect(
        brandCheck.scrollOverflow,
        `Sidebar should not scroll at ${vp.width}x${vp.height} (scrollHeight=${brandCheck.scrollHeight}, clientHeight=${brandCheck.clientHeight})`,
      ).toBe(false);
      expect(brandCheck.userCardBottom).toBeLessThanOrEqual(brandCheck.viewportHeight + 1);

      const myProfileLink = page.getByRole('link', { name: 'My profile' }).first();
      await expect(myProfileLink).toBeVisible();
      const myProfileBox = await myProfileLink.boundingBox();
      expect(myProfileBox).not.toBeNull();
      expect(myProfileBox!.y + myProfileBox!.height).toBeLessThanOrEqual(vp.height);

      await expect(page.getByTestId('sidebar-career-card')).toBeVisible();
    }

    // Verify Pending offers caption does not say "saved jobs"
    await expect(page.getByText(/\d+ saved jobs?/)).toHaveCount(0);
    await expect(page.getByText(/View offers|Review offer/)).toBeVisible();

    // Verify zero flat/all-zero sparkline SVGs are rendered inside StatTiles
    const flatSparklineCount = await page.evaluate(() => {
      const polylines = Array.from(document.querySelectorAll('svg polyline'));
      return polylines.filter((poly) => {
        const pts = (poly.getAttribute('points') ?? '')
          .trim()
          .split(/\s+/)
          .map((pair) => Number(pair.split(',')[1]))
          .filter((n) => Number.isFinite(n));
        if (pts.length === 0) return false;
        const firstY = pts[0];
        return pts.every((y) => Math.abs(y - firstY) < 0.01);
      }).length;
    });
    expect(flatSparklineCount).toBe(0);

    // Also verify staff sidebar fits cleanly without wrapping to 3 lines
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address').fill('hr1@tidewell.example.com');
    await page.getByLabel('Password').fill(SEED_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/hr$/);
    await expect(page.getByText('Welcome back, Raghav')).toBeVisible();
    const staffWrap = await page.evaluate(() => {
      const titleEl = document.querySelector('[data-testid="sidebar-brand-title"]');
      const taglineEl = document.querySelector('[data-testid="sidebar-brand-tagline"]');
      if (!titleEl || !taglineEl) return { missing: true };
      const titleH = titleEl.getBoundingClientRect().height;
      const taglineH = taglineEl.getBoundingClientRect().height;
      const titleLineH = parseFloat(getComputedStyle(titleEl).lineHeight) || 17;
      const taglineLineH = parseFloat(getComputedStyle(taglineEl).lineHeight) || 13.5;
      return {
        missing: false,
        titleLinesApprox: titleH / titleLineH,
        taglineLinesApprox: taglineH / taglineLineH,
      };
    });
    expect(staffWrap.missing).toBe(false);
    expect(staffWrap.titleLinesApprox).toBeLessThanOrEqual(2.25);
    expect(staffWrap.taglineLinesApprox).toBeLessThanOrEqual(1.3);
  });
});
