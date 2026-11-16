import { render, screen, waitFor } from '@testing-library/react';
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

describe('Cash Captain & ui-sdk integration', () => {
  beforeEach(async () => {
    allowConfirm = false;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Offline in unit tests'))
    );
    await db.delete();
    await db.open();
  });

  test('every control across views is named and agent can navigate tabs, type quick entry, and drive payoff slider', async () => {
    render(<App />);

    await screen.findByText('Recent Transactions');
    await waitFor(async () => {
      expect(await db.accounts.count()).toBeGreaterThan(0);
    });

    const initialEntries = assertAllVisibleControlsNamed();
    const initialLabels = initialEntries.map((e) => e.label);
    expect(initialLabels).toContain('Workspace navigation');
    expect(initialLabels).toContain('Quick transaction phrase');

    // Bug #4 verification: Quick entry live preview matches matched account's native currency (crypto -> ₮)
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

    // Switch to Recurring & Loans via agent Tabs action and drive Payoff Accelerator slider
    const recurringSwitch = await agent.act({
      steps: [
        {
          ref: 'Workspace navigation',
          action: 'setValue',
          args: ['recurring'],
        },
      ],
    });
    expect(recurringSwitch.ok, recurringSwitch.error?.message).toBe(true);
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

    // Visit Budget & Accounts & Goals & Net Worth to verify zero unnamed controls
    for (const view of ['budget', 'accounts', 'goals', 'networth', 'transactions'] as const) {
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

    // Bug #2 verification: clicking selected AccountCard again unselects it cleanly
    await user.click(cardHeading);
    await waitFor(() => {
      expect(screen.queryByText(/Selected:\s*GoTyme Bank/i)).toBeNull();
    });

    // Select again and drill into Transactions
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

    // Trigger Dexie live query update while modal is open (Bug #3 regression check)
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

    const settingsBtns = screen.getAllByRole('button', {
      name: 'Open settings',
    });
    await user.click(settingsBtns[0]);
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

    // Unapproved agent attempt must be refused and transactions remain untouched
    allowConfirm = false;
    const denied = await agent.act(resetAction);
    expect(denied.ok).toBe(false);
    expect((await db.transactions.toArray()).length).toBeGreaterThan(0);

    // Approved agent attempt resets accounts and clears transactions
    allowConfirm = true;
    const approved = await agent.act(resetAction);
    expect(approved.ok, approved.error?.message).toBe(true);
    await waitFor(async () => {
      expect(await db.transactions.count()).toBe(0);
    });
  });
});
