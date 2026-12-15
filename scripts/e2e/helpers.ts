import type { Page } from 'playwright-core'

export type SidebarSubviewTarget = 'history' | 'worktrees' | 'tasks' | 'env'

/** Opens a full-panel Cline-style sidebar subview via the unified Navbar if not already active. */
export async function openSidebarSubview(page: Page, target: SidebarSubviewTarget): Promise<void> {
  const button = page.getByTestId(`navbar-tab-${target}`)
  await button.waitFor({ state: 'visible' })
  if ((await button.getAttribute('aria-pressed')) !== 'true') {
    await button.click()
  }
}

/** Closes any active sidebar subview overlay via its ViewHeader Done button. */
export async function closeSidebarSubview(page: Page): Promise<void> {
  const done = page.getByTestId('view-header-done').filter({ hasText: /./ }).first()
  if (await done.isVisible()) {
    await done.click()
  }
}

/** Opens the combined Environments & Usage view on a specific segment via the slim footer bar. */
export async function openFooterPanel(page: Page, segment: 'machines' | 'usage'): Promise<void> {
  await page.getByTestId(`footer-${segment}-btn`).click()
  await page.getByTestId(`env-${segment}-panel`).waitFor({ state: 'visible' })
}
