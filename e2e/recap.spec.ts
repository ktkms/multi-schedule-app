import { expect, test } from '@playwright/test';
import { recapPeriod } from '../src/app/history/recap/model';

test.beforeEach(async ({ page }) => {
  await page.addInitScript((year) => {
    localStorage.setItem(
      'multi_schedule_event_history',
      JSON.stringify([
        {
          id: 'sample',
          title: 'テストイベント',
          createdAt: year + '-02-01T10:00:00+09:00',
          isCreatedByMe: true,
        },
      ]),
    );
  }, recapPeriod(new Date()).year);
});

test('動きを減らす設定では各シーン内の絵を固定し、場面は切り替える', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/history/recap');
  const slider = page.getByRole('slider', { name: '再生位置' });
  const frame = async (time: number) => {
    await slider.evaluate((el, t) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
        el,
        String(t),
      );
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, time);
    await expect(slider).toHaveValue(String(time));
    return page.getByTestId('recap-play').locator('canvas').screenshot();
  };
  const first = await frame(1.55);
  expect((await frame(2.25)).equals(first)).toBe(true);
  expect((await frame(2.9)).equals(first)).toBe(false);
});

test('録画中に画面を離れた場合は不完全な動画を保存させず再試行できる', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Chromium で実時間録画に切り替えて検証');
  await page.addInitScript(() =>
    Object.defineProperty(window, 'VideoEncoder', { value: undefined }),
  );
  await page.goto('/history/recap');
  const button = page.getByTestId('recap-encode');
  await button.click();
  await expect
    .poll(() =>
      page
        .getByRole('progressbar', { name: '動画の書き出し' })
        .evaluate((el) => (el as HTMLProgressElement).value),
    )
    .toBeGreaterThan(0);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Reflect.deleteProperty(document, 'hidden');
  });
  await expect(page.getByRole('alert').filter({ hasText: '書き出しを中断しました' })).toBeVisible();
  await expect(page.getByTestId('recap-download')).toHaveCount(0);
  await expect(page.getByTestId('recap-share')).toHaveCount(0);
  await expect(button).toBeEnabled();
});

test('全件除外時は書き出しを止め、戻すと元のイベントで再生できる', async ({ page }) => {
  await page.goto('/history/recap');
  await page.getByTestId('recap-edit').click();
  await page.getByRole('checkbox', { name: /テストイベント/ }).check();
  await expect(page.getByTestId('recap-done')).toBeDisabled();
  await expect(page.getByTestId('recap-encode')).toHaveCount(0);
  await page.getByRole('button', { name: 'すべて戻す' }).click();
  await page.getByTestId('recap-done').click();
  await expect(page.getByTestId('recap-play')).toBeVisible();
  await expect(page.getByTestId('recap-encode')).toBeEnabled();
});
