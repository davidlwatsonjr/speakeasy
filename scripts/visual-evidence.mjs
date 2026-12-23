import assert from 'node:assert/strict';
import { visualAudit, chevronGeometry } from './visual-runner.mjs';

await visualAudit(async ({ page, origin, capture }) => {
  await page.goto(origin + '/?courses=asl,braille&mode=test');
  const languages = page.getByRole('button', { name: /^Languages:/ });
  const mode = page.getByRole('button', { name: /^Mode:/ });
  const geometry = trigger => chevronGeometry(trigger, trigger.locator('.custom-select__chevron'), trigger.locator('.custom-select__text'));
  await geometry(languages);
  await geometry(mode);
  await languages.click();
  await page.getByRole('listbox', { name: 'Languages' }).waitFor();
  await geometry(languages);
  await capture('languages', [page.locator('.app-footer')]);
  await page.keyboard.press('Escape');
  assert.ok(await languages.evaluate(el => el === document.activeElement));
  await mode.press('ArrowDown');
  await page.getByRole('listbox', { name: 'Mode' }).waitFor();
  await geometry(mode);
  await capture('mode', [page.locator('.app-footer')]);
  await page.keyboard.press('Escape');
  assert.ok(await mode.evaluate(el => el === document.activeElement));
}, { themes: ['dark'] });
