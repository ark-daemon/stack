import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from './App';
import { db } from './db';
import { createAppAgent } from './lib/agent';

let allowConfirm = false;
const agent = createAppAgent({
  allow: (step) => !step.confirm || allowConfirm,
});

function assertAllVisibleControlsNamed() {
  const entries = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more');

  for (const entry of entries) {
    expect(
      entry.label,
      `${entry.component} (${entry.ref}) is missing an accessible label`
    ).toBeTruthy();
  }
  return entries;
}

describe('Stakd Stitch UI & ui-sdk integration', () => {
  beforeEach(async () => {
    allowConfirm = false;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Offline in unit tests'))
    );
    await db.delete();
    await db.open();
  });

  test('every control across all Stitch views is named and agent can navigate tabs, type quick entry, and drive payoff slider', async () => {
    render(<App />);

    await screen.findByText('Recent Transactions');
    await waitFor(async () => {
      expect(await db.accounts.count()).toBeGreaterThan(0);
    });

    const initialEntries = assertAllVisibleControlsNamed();
    const initialLabels = initialEntries.map((e) => e.label);
    expect(initialLabels).toContain('Workspace navigation');
    expect(initialLabels).toContain('Quick transaction phrase');

    // Quick entry live preview matches matched account's native currency (crypto -> ₮)
    const quickRes = await agent.act({
      steps: [
        {
          ref: 'Quick transaction phrase',
          action: 'setValue',
          args: ['50 coffee crypto'],
        },
      ],
    });
    expect(quickRes.ok, quickRes.error?.message).toBe(true);
    expect(await screen.findByText(/-\s*₮50\.00/)).toBeTruthy();

    // Switch to Loans wing via agent Tabs action and drive Payoff Accelerator slider
    const loansSwitch = await agent.act({
      steps: [
        {
          ref: 'Workspace navigation',
          action: 'setValue',
          args: ['loans'],
        },
      ],
    });
    expect(loansSwitch.ok, loansSwitch.error?.message).toBe(true);
    await screen.findByText('OLA Loans');
    assertAllVisibleControlsNamed();

    const sliderRes = await agent.act({
      steps: [
        {
          ref: 'Extra monthly loan payment',
          action: 'setValue',
          args: [2500],
        },
      ],
    });
    expect(sliderRes.ok, sliderRes.error?.message).toBe(true);
    expect(await screen.findByText(/Pays off ~/i)).toBeTruthy();

    // Visit Core and Active Wing views to verify zero unnamed controls
    for (const view of [
      'budget',
      'accounts',
      'bills',
      'insights',
      'categories',
      'cards',
      'loans',
      'investments',
      'shared',
      'transactions',
      'settings',
    ] as const) {
      const res = await agent.act({
        steps: [
          { ref: 'Workspace navigation', action: 'setValue', args: [view] },
        ],
      });
      expect(res.ok, res.error?.message).toBe(true);
      assertAllVisibleControlsNamed();
    }
  });

  test('account selection toggles cleanly and filters LedgerFeed when drilling into transactions', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Recent Transactions');
    await waitFor(async () => {
      expect(await db.accounts.count()).toBeGreaterThan(0);
    });

    const navAccounts = await agent.act({
      steps: [
        { ref: 'Workspace navigation', action: 'setValue', args: ['accounts'] },
      ],
    });
    expect(navAccounts.ok, navAccounts.error?.message).toBe(true);

    const cardHeading = await screen.findByText('GoTyme Bank');
    await user.click(cardHeading);
    expect(await screen.findByText(/Selected:\s*GoTyme Bank/i)).toBeTruthy();

    // Clicking selected AccountCard again unselects it cleanly
    await user.click(cardHeading);
    await waitFor(() => {
      expect(screen.queryByText(/Selected:\s*GoTyme Bank/i)).toBeNull();
    });

    // Select again and drill into Transactions & Heatmap
    await user.click(cardHeading);
    const drillBtn = await screen.findByRole('button', {
      name: 'View transactions',
    });
    await user.click(drillBtn);
    expect(await screen.findByText('Transactions Ledger')).toBeTruthy();
    expect(await screen.findByText(/Showing activity for/i)).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: 'Clear account filter' })
    ).toBeTruthy();
  });

  test('Command Palette opens and filters live transactions and jumps across views', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Recent Transactions');
    await waitFor(async () => {
      expect(await db.accounts.count()).toBeGreaterThan(0);
    });

    const quickJumpBtn = screen.getByRole('button', { name: /Quick jump/i });
    await user.click(quickJumpBtn);

    const searchInput = await screen.findByLabelText(
      'Search transactions, accounts, and commands'
    );
    await user.type(searchInput, 'Investments');
    const jumpBtn = await screen.findByRole('button', {
      name: /Go to Stocks & Crypto/i,
    });
    await user.click(jumpBtn);

    expect(
      await screen.findByRole('heading', { name: 'Stocks & Crypto' })
    ).toBeTruthy();
  });

  test('ManualEntryModal preserves typed text across background account updates', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Recent Transactions');
    await waitFor(async () => {
      expect(await db.accounts.count()).toBeGreaterThan(0);
    });

    const newTxBtn = screen.getByRole('button', { name: 'New Transaction' });
    await user.click(newTxBtn);

    const phraseInput = await screen.findByLabelText(
      'Modal quick transaction phrase'
    );
    await user.type(phraseInput, '249.75 mcdo');
    expect((phraseInput as HTMLInputElement).value).toBe('249.75 mcdo');

    await db.accounts.update('gotyme', { balance: 25000 });
    await new Promise((r) => setTimeout(r, 80));

    expect((phraseInput as HTMLInputElement).value).toBe('249.75 mcdo');
  });

  test('destructive balance reset requires human confirmation via data-agent-confirm', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Recent Transactions');
    await waitFor(async () => {
      expect((await db.transactions.toArray()).length).toBeGreaterThan(0);
    });

    const settingsBtn = screen.getByRole('button', {
      name: 'Open settings',
    });
    await user.click(settingsBtn);
    await screen.findByText(/Settings & Preferences/i);

    const resetAction = {
      steps: [
        {
          ref: 'Reset All Balances to ₱0.00',
          action: 'press',
          args: ['Confirm zero reset'],
        },
      ],
    };

    allowConfirm = false;
    const denied = await agent.act(resetAction);
    expect(denied.ok).toBe(false);
    expect((await db.transactions.toArray()).length).toBeGreaterThan(0);

    allowConfirm = true;
    const approved = await agent.act(resetAction);
    expect(approved.ok, approved.error?.message).toBe(true);
    await waitFor(async () => {
      expect(await db.transactions.count()).toBe(0);
    });
  });

  test('ManualEntryModal ignores IME-composing Enter keydown before saving phrase or committing tag', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Recent Transactions');
    await waitFor(async () => {
      expect(await db.transactions.count()).toBeGreaterThan(0);
    });
    const initialTxCount = await db.transactions.count();

    await user.click(screen.getByRole('button', { name: 'New Transaction' }));

    const phraseInput = await screen.findByLabelText(
      'Modal quick transaction phrase'
    );
    await user.type(phraseInput, '249.75 mcdo');

    // IME-composing Enter/keyCode=229 in tag input should NOT create a premature tag chip
    const tagInput = await screen.findByLabelText('Add transaction tag');
    await user.type(tagInput, 'lunch');
    fireEvent.keyDown(tagInput, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(tagInput, { key: 'Enter', keyCode: 229 });
    expect(screen.queryByLabelText('Remove lunch tag')).toBeNull();

    // Non-composing Enter commits the tag chip
    fireEvent.keyDown(tagInput, { key: 'Enter', isComposing: false });
    expect(await screen.findByLabelText('Remove lunch tag')).toBeTruthy();

    // Native isComposing=true and Safari keyCode=229 Enter should NOT submit phrase early
    fireEvent.keyDown(phraseInput, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(phraseInput, { key: 'Enter', keyCode: 229 });

    expect(screen.queryByLabelText('Modal quick transaction phrase')).toBeTruthy();
    expect(await db.transactions.count()).toBe(initialTxCount);

    // Non-composing Enter submits the parsed transaction
    fireEvent.keyDown(phraseInput, { key: 'Enter', isComposing: false });
    await waitFor(async () => {
      expect(await db.transactions.count()).toBe(initialTxCount + 1);
    });
  });

  test('ManualEntryModal Manual mode uses native keyboard NumberInput without fake numpad and passes strict naming', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Recent Transactions');
    await waitFor(async () => {
      expect(await db.transactions.count()).toBeGreaterThan(0);
    });
    const initialCount = await db.transactions.count();

    await user.click(screen.getByRole('button', { name: 'New Transaction' }));
    await user.click(await screen.findByRole('button', { name: 'Manual' }));

    const amountInput = await screen.findByLabelText('Transaction amount');
    expect(amountInput.getAttribute('inputmode')).toBe('decimal');
    expect(screen.queryByRole('button', { name: 'Delete digit' })).toBeNull();
    assertAllVisibleControlsNamed();

    const actRes = await agent.act({
      steps: [
        { ref: 'Transaction amount', action: 'setValue', args: [325.5] },
      ],
    });
    expect(actRes.ok, actRes.error?.message).toBe(true);

    await user.click(screen.getByRole('button', { name: /Save expense/i }));
    await waitFor(async () => {
      expect(await db.transactions.count()).toBe(initialCount + 1);
    });
  });

  test('Settings switches theme mode & primary currency, and Manual mode records foreign SGD transactions on PHP accounts', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Recent Transactions');
    await waitFor(async () => {
      expect(await db.transactions.count()).toBeGreaterThan(0);
    });

    // Open Settings tab via sidebar Open settings button
    await user.click(screen.getByRole('button', { name: 'Open settings' }));
    await screen.findByText(/Settings & Preferences/i);

    // Toggle Theme Mode to Dark via SegmentedControl
    await user.click(screen.getByRole('radio', { name: 'Dark' }));
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    // Switch back to Light mode cleanly
    await user.click(screen.getByRole('radio', { name: 'Light' }));
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });

    // Switch Primary Display Currency to SGD in Settings
    const currencyRes = await agent.act({
      steps: [
        { ref: 'Primary display currency', action: 'setValue', args: ['SGD'] },
      ],
    });
    expect(currencyRes.ok, currencyRes.error?.message).toBe(true);
    await waitFor(async () => {
      const saved = await db.settings.get('display_currency');
      expect(saved?.value).toBe('SGD');
    });

    // Switch Primary Currency back to PHP, then record an SGD transaction in Manual mode
    await agent.act({
      steps: [
        { ref: 'Primary display currency', action: 'setValue', args: ['PHP'] },
      ],
    });

    const initialTxCount = await db.transactions.count();
    await user.click(screen.getByRole('button', { name: 'New Transaction' }));
    await user.click(await screen.findByRole('button', { name: 'Manual' }));

    const txCurrencyRes = await agent.act({
      steps: [
        { ref: 'Transaction currency', action: 'setValue', args: ['SGD'] },
        { ref: 'Transaction amount', action: 'setValue', args: [25] },
      ],
    });
    expect(txCurrencyRes.ok, txCurrencyRes.error?.message).toBe(true);

    await user.click(screen.getByRole('button', { name: /Save expense/i }));
    await waitFor(async () => {
      const all = await db.transactions.toArray();
      expect(all.length).toBe(initialTxCount + 1);
      expect(all.some((t) => t.currency === 'SGD' && t.amount === 25)).toBe(true);
    });
  });

  test('progressive Track more activates Forex and Insurance wings only once first items are added', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Recent Transactions');
    await waitFor(async () => {
      expect(await db.accounts.count()).toBeGreaterThan(0);
    });

    // Neither Forex nor Insurance appears in the directory initially
    expect(screen.queryByRole('tab', { name: /Forex/i })).toBeNull();
    expect(screen.queryByRole('tab', { name: /Insurance/i })).toBeNull();

    // Activate Forex via Track more -> Add your first currency
    await user.click(screen.getByRole('button', { name: /Track more/i }));
    await user.click(
      await screen.findByRole('button', { name: 'Add your first currency' })
    );

    expect(
      await screen.findByRole('heading', { name: 'Forex Positions' })
    ).toBeTruthy();
    assertAllVisibleControlsNamed();

    const fxUnitsRes = await agent.act({
      steps: [
        { ref: 'Units Held', action: 'setValue', args: [500] },
        { ref: 'Entry Rate (per 1 USD)', action: 'setValue', args: [56.5] },
      ],
    });
    expect(fxUnitsRes.ok, fxUnitsRes.error?.message).toBe(true);
    await user.click(
      screen.getByRole('button', { name: 'Save Currency Position' })
    );

    await waitFor(async () => {
      expect(await db.forexPositions.count()).toBe(1);
    });
    expect(await screen.findByRole('tab', { name: /Forex/i })).toBeTruthy();
    assertAllVisibleControlsNamed();

    // Activate Insurance via Track more -> Add your first policy
    await user.click(screen.getByRole('button', { name: /Track more/i }));
    await user.click(
      await screen.findByRole('button', { name: 'Add your first policy' })
    );

    expect(
      await screen.findByRole('heading', { name: 'Insurance' })
    ).toBeTruthy();
    assertAllVisibleControlsNamed();

    const insFill = await agent.act({
      steps: [
        { ref: 'Policy Name', action: 'setValue', args: ['Sun Life Term'] },
        { ref: 'Insurer or Provider', action: 'setValue', args: ['Sun Life'] },
      ],
    });
    expect(insFill.ok, insFill.error?.message).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Save Policy' }));

    await waitFor(async () => {
      expect(await db.insurancePolicies.count()).toBe(1);
    });
    expect(await screen.findByRole('tab', { name: /Insurance/i })).toBeTruthy();
    assertAllVisibleControlsNamed();
  });
});
