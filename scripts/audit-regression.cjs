// Disposable SQLite exercises the actual standalone schema, backup IO, imports,
// rollback, recovery, and APK updater. No installed app data or network is used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const identity = require('../src/appIdentity.json');
const fixture = require('./fixtures/backup-v1.json');
const sqlite = new DatabaseSync(':memory:');
const files = new Map();
let failSql = false, failDisk = false, documentCancelled = false, documentWriteFailed = false;
let documentPickerError = null;
let failSqlPattern = null;
let shared = null;
let openedName;
let preferenceFailure = false;
const scheduled = new Map();
class FakeFile {
  constructor(...parts) { this.uri = parts.map(p => p.uri || p).join('/'); }
  get name() { return this.uri.split('/').at(-1); }
  get exists() { return files.has(this.uri); }
  get size() { return Buffer.byteLength(files.get(this.uri) || ''); }
  write(value) { if (failDisk || (documentWriteFailed && this.uri.startsWith('content://'))) throw new Error('Injected disk failure'); files.set(this.uri, value); }
  async text() { return files.get(this.uri); }
  move(target) { files.set(target.uri, files.get(this.uri)); files.delete(this.uri); }
  delete() { files.delete(this.uri); }
}
class FakeDirectory {
  constructor(uri) { this.uri = uri; }
  list() { return [...files.keys()].filter(uri => uri.startsWith(this.uri + '/')).map(uri => new FakeFile(uri)); }
}
const connection = {
  async execAsync(sql) { sqlite.exec(sql); },
  async runAsync(sql, ...params) { if ((failSql && sql.startsWith('INSERT INTO ')) || failSqlPattern?.test(sql)) throw new Error('Injected SQL failure'); const result = sqlite.prepare(sql).run(...params); return { changes: result.changes, lastInsertRowId: Number(result.lastInsertRowid) }; },
  async getAllAsync(sql, ...params) { return sqlite.prepare(sql).all(...params); },
  async getFirstAsync(sql, ...params) { return sqlite.prepare(sql).get(...params) ?? null; },
  async withTransactionAsync(fn) { sqlite.exec('BEGIN'); try { await fn(); sqlite.exec('COMMIT'); } catch (error) { sqlite.exec('ROLLBACK'); throw error; } },
  async withExclusiveTransactionAsync(fn) { return this.withTransactionAsync(() => fn(this)); },
  async closeAsync() {},
};
const stored = new Map();
const native = {
  react: { useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot() },
  "@react-native-async-storage/async-storage": { __esModule: true, default: { getItem: async key => stored.get(key) ?? null, setItem: async (key,value) => { stored.set(key,value); } } },
  "expo-sqlite/kv-store": { __esModule: true, default: { getItemSync: key => stored.get(key) ?? null, setItemSync: (key,value) => { if (preferenceFailure) throw new Error('Preference disk unavailable'); stored.set(key,value); } } },
  "expo-secure-store": { getItem: () => null },
  'expo-sqlite': { openDatabaseAsync: async name => { openedName = name; return connection; } },
  'expo-file-system': { File: FakeFile, Directory: FakeDirectory, Paths: { cache: new FakeDirectory('cache'), document: new FakeDirectory('document') } },
  'expo-intent-launcher': {
    ResultCode: { Success: -1, Canceled: 0 },
    startActivityAsync: async (action, options) => {
      assert.equal(action, 'android.intent.action.CREATE_DOCUMENT');
      assert.equal(options.category, 'android.intent.category.OPENABLE');
      assert.equal(options.type, 'application/json');
      if (documentPickerError) throw documentPickerError;
      if (documentCancelled) return { resultCode: 0 };
      const name = options.extra['android.intent.extra.TITLE'];
      const proposed = 'content://backups/' + name;
      const uri = files.has(proposed) ? 'content://backups/copy-' + files.size + '-' + name : proposed;
      files.set(uri, '');
      return { resultCode: -1, data: uri };
    },
  },
  'expo-sharing': { isAvailableAsync: async () => true, shareAsync: async uri => { shared = uri; } },
  'expo-application': { nativeApplicationVersion: '1.0.0' },
  'react-native': { Platform: { OS: 'android' } },
  'expo': { isRunningInExpoGo: () => false, requireOptionalNativeModule: name => name === 'ReminderAccess' ? { getStatus: () => ({ exactAlarms: true, batteryUnrestricted: false }) } : {} },
  'expo-notifications': {
    AndroidImportance: { NONE: 0, DEFAULT: 3 }, IosAuthorizationStatus: { PROVISIONAL: 3 }, SchedulableTriggerInputTypes: { DATE: 'date' },
    setNotificationHandler() {}, setNotificationChannelAsync: async () => {},
    getPermissionsAsync: async () => ({ granted: true }),
    getAllScheduledNotificationsAsync: async () => [...scheduled.values()],
    cancelScheduledNotificationAsync: async id => scheduled.delete(id),
    scheduleNotificationAsync: async request => { scheduled.set(request.identifier, request); return request.identifier; },
  },
};
const cache = new Map();
function load(file) {
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} }; cache.set(file, module);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const requireMock = name => {
    if (name in native) return native[name];
    if (name === 'clsx' || name === 'tailwind-merge') return require(name);
    if (name.startsWith('.')) { const target = path.resolve(path.dirname(file), name); return load(fs.existsSync(target) ? target : target + '.ts'); }
    throw new Error('Unexpected native dependency ' + name);
  };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(requireMock, module, module.exports);
  return module.exports;
}
const plain = value => JSON.parse(JSON.stringify(value));
(async () => {
  await require('./dependency-regression.cjs')(root);
  const db = load(path.join(root, 'src/lib/db.ts'));
  const backup = load(path.join(root, 'src/lib/backup.ts'));
  await db.initDatabase();
  await db.initDatabase();
  assert.equal(openedName, identity.id + '_data');
  const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name);
  for (const table of Object.values(identity.tables)) assert.ok(tables.includes(table));
  for (const table of ['dhikrs', 'tasks', 'notes', 'budgets']) if (!Object.values(identity.tables).includes(table)) assert.ok(!tables.includes(table), 'No unrelated module table: ' + table);
  const json = JSON.stringify(fixture);
  assert.ok(backup.previewBackup(json).length > 0);
  stored.set('haptics_enabled', 'legacy-value');
  await backup.importBackup(json);
  assert.equal(stored.get('haptics_enabled'), 'legacy-value', 'Legacy backups cannot reactivate tap vibration');
  assert.equal(JSON.stringify(fixture), json, 'Import never mutates the backup');
  const hubBackup = structuredClone(fixture); hubBackup.meta = { ...hubBackup.meta, format: 'personal-hub.backup', version: 7 };
  assert.throws(() => backup.parseBackup(JSON.stringify(hubBackup)), /another app or an unsupported version/, 'Retired Personal Hub backups are rejected');
  const original = plain(await backup.buildBackupEnvelope());
  // Native Undo restores paid/recurring flags and the original ID atomically.
  if (identity.id === 'budget') {
    const budget = load(path.join(root, 'src/lib/budget.ts'));
    const savings = load(path.join(root, 'src/lib/savings.ts'));
    const repayments = load(path.join(root, 'src/lib/repaymentPlans.ts'));
    const bootstrap = load(path.join(root, 'src/lib/bootstrap.ts'));
    const car = { kind: 'loan', name: 'Car', amount: 8000, apr: 6.5, payment: 0, term: 48, monthsPaid: 14, startMonth: '2025-10' };
    assert.equal(repayments.repaymentForMonth(car, '2025-10'), 189.72, 'Calculated loan payments are whole cents');
    assert.equal(repayments.repaymentForMonth(car, '2029-09'), 189.7, 'The last payment settles the rounding');
    assert.deepEqual(plain(repayments.repaymentTotals(car)), { total: 9106.54, interest: 1106.54, stillOwed: 5876.84 }, 'Loan totals and balance still owed');
    assert.equal(repayments.loanPaymentProblem(car), null, 'A calculated payment always pays the loan off');
    assert.match(repayments.loanPaymentProblem({ ...car, payment: 40 }), /monthly interest/, 'A payment below the interest never ends');
    assert.match(repayments.loanPaymentProblem({ ...car, payment: 150 }), /still be owed/, 'A payment too small for the term is caught');
    assert.equal(repayments.loanPaymentProblem({ ...car, payment: 200 }), null);
    assert.equal(repayments.repaymentTotals({ ...car, kind: 'card', apr: 0, amount: 100, term: 3, monthsPaid: 1 }).stillOwed, 66.67, 'Installments still owed is the payments left');
    const monthTotals = {
      month: '2026-11', income: 900, loanPaid: false, ccPaid: false, totalExpenses: 803.99, paidExpenses: 703.99,
    };
    const withTarget = budget.computeMonthSummary(monthTotals, budget.EMPTY_LOANS, 100);
    assert.equal(withTarget.actualRemaining.toFixed(2), '96.01', 'Reserve the savings target after deducting paid bills');
    assert.equal(withTarget.actualOutflow, 703.99, 'A savings target does not increase Paid so far');
    assert.equal(withTarget.remaining.toFixed(2), '-3.99', 'Planned remaining also accounts for unpaid bills');
    assert.equal(withTarget.goalMet, true, 'Savings progress uses the balance before reserving the target');
    assert.equal(withTarget.goalProgress, 100);
    const allPaid = budget.computeMonthSummary({ ...monthTotals, paidExpenses: monthTotals.totalExpenses }, budget.EMPTY_LOANS, 100);
    assert.equal(allPaid.remaining, withTarget.remaining, 'Marking bills paid keeps the after-bills projection unchanged');
    assert.equal(allPaid.actualRemaining.toFixed(2), allPaid.remaining.toFixed(2), 'Current and planned agree once all bills are paid');
    const noTarget = budget.computeMonthSummary(monthTotals, budget.EMPTY_LOANS, 0);
    assert.equal(noTarget.actualRemaining.toFixed(2), '196.01');
    const shortfall = budget.computeMonthSummary({ ...monthTotals, income: 150, totalExpenses: 100, paidExpenses: 100 }, budget.EMPTY_LOANS, 100);
    assert.equal(shortfall.actualRemaining, -50);
    assert.equal(shortfall.goalProgress, 50);
    assert.equal(shortfall.goalMet, false);
    const exactTarget = budget.computeMonthSummary({ ...monthTotals, income: 0.30, totalExpenses: 0.10, paidExpenses: 0.10 }, budget.EMPTY_LOANS, 0.20);
    assert.equal(exactTarget.actualRemaining, 0, 'An exactly funded target must not display a negative zero');
    assert.equal(exactTarget.remaining, 0);
    assert.equal(exactTarget.goalMet, true);
    assert.equal(exactTarget.goalProgress, 100);
    await budget.saveLoans({ ...budget.EMPTY_LOANS, loan_name: 'Startup retry', loan_amount: 100, loan_payment: 10, loan_term: 10 });
    const beforeMigration = (await repayments.listRepaymentPlans()).length;
    failSqlPattern = /^INSERT INTO repayment_plans/;
    await assert.rejects(bootstrap.initializeAppData());
    failSqlPattern = null;
    assert.equal((await budget.loadLoans()).loan_amount, 100, 'Failed startup migration preserves legacy data');
    await bootstrap.initializeAppData();
    assert.equal((await repayments.listRepaymentPlans()).length, beforeMigration + 1, 'Retry completes payment migration');
    await bootstrap.initializeAppData();
    assert.equal((await repayments.listRepaymentPlans()).length, beforeMigration + 1, 'Repeated initialization does not migrate twice');
    await backup.importBackup(JSON.stringify(original));
    const { budget: source } = await budget.createBudgetMonth('2034-01', { income: 2400, savingsGoal: 0 });
    // Identical expenses are separate real records. Concurrent/repeated copying
    // preserves their count without resetting paid flags in the destination.
    for (let i = 0; i < 2; i++) await budget.addExpense(source.id, 'Same bill', 25);
    await Promise.all([budget.copyBudgetFromMonth('2034-01', '2034-02'), budget.copyBudgetFromMonth('2034-01', '2034-02')]);
    const copied = await budget.loadBudget('2034-02');
    const copiedExpenses = await budget.listExpenses(copied.id);
    assert.equal(copiedExpenses.filter(e => e.category === 'Same bill').length, 2, 'Concurrent copies preserve multiplicity without duplicates');
    await budget.updateExpense(copiedExpenses[0].id, { paid: true });
    await budget.copyBudgetFromMonth('2034-01', '2034-02');
    assert.equal((await budget.listExpenses(copied.id)).find(e => e.id === copiedExpenses[0].id).paid, true, 'Repeating copy keeps payment state');
    failSqlPattern = /^INSERT INTO expenses/;
    await assert.rejects(budget.copyBudgetFromMonth('2034-01', '2034-03'));
    failSqlPattern = null;
    assert.equal(await budget.loadBudget('2034-03'), null, 'Failed copy also rolls back target creation');
    await assert.rejects(budget.copyBudgetFromMonth('2033-01', '2034-03'));
    await assert.rejects(budget.copyBudgetFromMonth('2034-01', '2034-01'));
    const plan = await repayments.saveRepaymentPlan({ kind: 'loan', name: 'Delete rollback', amount: 100, payment: 10, apr: 0, term: 10, monthsPaid: 0, startMonth: '2034-02' });
    await repayments.setRepaymentPaid(plan.id, '2034-02', true);
    failSqlPattern = /^DELETE FROM budgets/;
    await assert.rejects(budget.deleteBudget('2034-02'));
    failSqlPattern = null;
    assert.equal((await budget.listExpenses(copied.id)).length, copiedExpenses.length, 'Failed deletion restores expenses');
    assert.ok((await repayments.paidRepaymentIds('2034-02')).has(plan.id), 'Failed deletion restores payment records');
    assert.equal((await repayments.listRepaymentPlans()).find(p => p.id === plan.id).monthsPaid, 1, 'Failed deletion restores counters');
    await budget.deleteBudget('2034-02');
    assert.equal((await repayments.listRepaymentPlans()).find(p => p.id === plan.id).monthsPaid, 0);
    await assert.rejects(budget.saveExpenseDraft(copied.id, { category: 'Deleted month', amount: 10, paid: false, is_recurring: false }), 'A save after month deletion must not leave an orphan expense');
    await assert.rejects(repayments.setRepaymentPaid(plan.id, '2034-02', true), 'A save after month deletion must not leave an orphan payment');
    for (const amount of [NaN, Infinity, -1, 0, Number.MAX_SAFE_INTEGER]) await assert.rejects(savings.addTransaction('deposit', 'Invalid amount', amount, '2034-01-01'));
    for (const date of ['2034-02-30', '2034-13-01', 'garbage']) await assert.rejects(savings.addTransaction('deposit', 'Invalid date', 10, date));
    const validEntry = await savings.addTransaction('deposit', 'Valid leap day', 10, '2032-02-29');
    await assert.rejects(savings.updateTransaction(validEntry.id, { amount: NaN }));
    assert.equal((await savings.listSavingsPage('all', 0)).entries.find(entry => entry.rawTx?.id === validEntry.id).amount, 10, 'Invalid edit preserves stored amount');
    const blank = structuredClone(original);
    for (const key of Object.keys(blank.tables)) blank.tables[key] = Array.isArray(blank.tables[key]) ? [] : null;
    await backup.importBackup(JSON.stringify(blank));
    const deposit = await savings.addTransaction('deposit', 'Prior savings', 100, '2020-02-29');
    await savings.addTransaction('purchase', 'Purchase', 30, '2020-06-01');
    await db.withTransaction(tx => savings.syncMonthlyAutoDeposit(20, tx, '2020-05'));
    assert.deepEqual(await savings.getSavingsSummary(), { balance: 90, totalSaved: 120, totalSpent: 30 });
    await savings.closeYear(2020, 'Closing balance 2020');
    assert.deepEqual(await savings.getSavingsSummary(), { balance: 90, totalSaved: 90, totalSpent: 0 });
    await savings.addTransaction('deposit', 'New Year', 10, '2021-01-01');
    await savings.addTransaction('purchase', 'Same-day purchase', 5, '2021-01-01');
    await db.withTransaction(tx => savings.syncMonthlyAutoDeposit(20, tx, '2021-01'));
    assert.deepEqual(await savings.getSavingsSummary(), { balance: 115, totalSaved: 120, totalSpent: 5 }, 'Jan 1 activity is counted exactly once beside the carry-forward');
    await savings.updateTransaction(deposit.id, { amount: 200 });
    assert.deepEqual(await savings.getSavingsSummary(), { balance: 215, totalSaved: 220, totalSpent: 5 }, 'Editing a closed year refreshes the carry-forward');
    const all = await savings.listSavingsPage(2021, 0);
    const first = await savings.listSavingsPage(2021, 0, 1);
    const rest = await savings.listSavingsPage(2021, 1);
    assert.equal(first.hasMore, true);
    assert.deepEqual([...first.entries, ...rest.entries], all.entries);
    assert.ok(all.entries.every(entry => entry.date.startsWith('2021')));
    assert.ok((await savings.listSavingsYears()).includes(2020));
    await savings.closeYear(2021, 'Closing balance 2021');
    await savings.addTransaction('deposit', 'Current activity', 25, '2022-01-01');
    assert.deepEqual(await savings.getSavingsSummary(), { balance: 240, totalSaved: 240, totalSpent: 0 }, 'Multiple year markers never double-count older savings');
    await savings.updateTransaction(deposit.id, { description: 'Renamed only' });
    assert.equal((await savings.getSavingsSummary()).balance, 240);
    await backup.importBackup(JSON.stringify(blank));
    await savings.addTransaction('deposit', 'Balance before January', 100, '2020-12-31');
    const january = await savings.addTransaction('purchase', 'Legacy month-only purchase', 12, '2021-01');
    assert.equal(await savings.previewClosingBalance(2020), 100);
    await savings.closeYear(2020, 'Personal carry-forward label');
    const marker = (await savings.listSavingsPage(2021, 0)).entries.find(entry => entry.isClosing);
    assert.equal(marker.description, 'Personal carry-forward label');
    failSqlPattern = /^UPDATE savings_transactions SET type = \?, amount/;
    await savings.updateTransaction(january.id, { amount: 15 });
    failSqlPattern = null;
    assert.deepEqual(await savings.getSavingsSummary(), { balance: 85, totalSaved: 100, totalSpent: 15 });
    const oldBackup = plain(await backup.buildBackupEnvelope());
    oldBackup.tables.transactions.find(row => row.is_closing === 1).amount = 85;
    await backup.importBackup(JSON.stringify(oldBackup));
    assert.deepEqual(await savings.getSavingsSummary(), { balance: 85, totalSaved: 100, totalSpent: 15 });
    sqlite.exec("UPDATE savings_transactions SET amount = 85 WHERE is_closing = 1; PRAGMA user_version = 1");
    const dbPath = path.join(root, 'src/lib/db.ts');
    cache.delete(dbPath);
    await load(dbPath).initDatabase();
    assert.equal(sqlite.prepare('PRAGMA user_version').get().user_version, 2);
    assert.deepEqual(await savings.getSavingsSummary(), { balance: 85, totalSaved: 100, totalSpent: 15 });
    await savings.updateTransaction(january.id, { date: '2020-12-31' });
    assert.deepEqual(await savings.getSavingsSummary(), { balance: 85, totalSaved: 85, totalSpent: 0 });
    // The Close prior year dialog offers only years closeYear can still accept,
    // oldest first, and nothing once every prior year has a carry-forward.
    await backup.importBackup(JSON.stringify(blank));
    assert.deepEqual(await savings.listClosablePriorYears(2026), []);
    for (const date of ['2022-03-01', '2023-05-01', '2024-07-01', '2026-01-15']) await savings.addTransaction('deposit', 'Year ' + date, 10, date);
    assert.deepEqual(await savings.listClosablePriorYears(2026), [2022, 2023, 2024], 'Current-year activity is never offered for closing');
    assert.equal((await savings.closeYear(2024, 'Closing balance 2024')).blockedYear, 2022, 'Later years stay blocked until the oldest is closed');
    assert.ok((await savings.closeYear(2022, 'Closing balance 2022')).created);
    assert.deepEqual(await savings.listClosablePriorYears(2026), [2023, 2024], 'Closed years leave the picker');
    assert.equal((await savings.closeYear(2022, 'Closing balance 2022')).created, null, 'Closing a year twice creates nothing');
    assert.ok((await savings.closeYear(2023, 'Closing balance 2023')).created);
    assert.ok((await savings.closeYear(2024, 'Closing balance 2024')).created);
    assert.deepEqual(await savings.listClosablePriorYears(2026), [], 'The button is hidden once every prior year is closed');
    assert.deepEqual(await savings.listClosablePriorYears(2027), [2026]);
    await backup.importBackup(JSON.stringify(original));
    const { budget: month } = await budget.createBudgetMonth('2035-01', { income: 2400, savingsGoal: 300 });
    const expense = await budget.saveExpenseDraft(month.id, { category: 'Undo regression', amount: 25.50, paid: true, is_recurring: true });
    const snapshot = plain((await backup.buildBackupEnvelope()).tables);
    const deleted = await budget.removeExpenseWithUndo(expense.id);
    assert.ok(!(await budget.listExpenses(month.id)).some(row => row.id === expense.id));
    failSql = true;
    await assert.rejects(budget.restoreDeletedExpense(deleted));
    failSql = false;
    assert.ok(!(await budget.listExpenses(month.id)).some(row => row.id === expense.id), 'Failed Undo must not partially restore');
    const restored = await budget.restoreDeletedExpense(deleted);
    assert.equal(restored.id, expense.id);
    assert.equal(restored.paid, true);
    assert.equal(restored.is_recurring, true);
    assert.deepEqual(plain((await backup.buildBackupEnvelope()).tables), snapshot, 'Undo restores records and recurring templates exactly');
    await assert.rejects(budget.restoreDeletedExpense(deleted), 'Repeated Undo never overwrites an existing expense');
    const missingParent = await budget.removeExpenseWithUndo(expense.id);
    await budget.deleteBudget('2035-01');
    await assert.rejects(budget.restoreDeletedExpense(missingParent), 'Undo cannot restore into a removed month');
    // Dashboard quick add creates an empty month without asking for income:
    // the saved salary and savings goal are used.
    await budget.createBudgetMonth('2036-01', { income: 1850, savingsGoal: 125 });
    const quick = await budget.createBudgetMonth('2036-02');
    assert.equal(quick.created, true);
    assert.equal(quick.budget.income, 1850, 'Quick add uses the saved salary');
    assert.equal(quick.budget.savings_goal, 125, 'Quick add uses the saved savings goal');
    assert.equal((await budget.createBudgetMonth('2036-02')).created, false, 'Repeated quick add reuses the month');
    await backup.importBackup(JSON.stringify(original));
  }
  {
    // Currency is a display preference: EUR by default, persisted, carried by
    // backups, and ignored when a backup has none or an unknown code.
    const currency = load(path.join(root, 'src/lib/currency.ts'));
    const utils = load(path.join(root, 'src/lib/utils.ts'));
    assert.equal(original.preferences.currency, 'EUR', 'New backups carry the default currency');
    assert.equal(utils.formatCurrency(1234.5), '€1,234.50', 'Existing users keep euro formatting');
    assert.equal(currency.currencySymbol(), '€');
    assert.equal(utils.formatDate('2026-11-03'), '3 Nov 2026');
    assert.equal(utils.formatDate('2026-11'), 'Nov 2026', 'Month-only dates from older backups stay readable');
    assert.equal(utils.formatDate('not a date'), 'not a date');
    await currency.setCurrency('USD');
    assert.equal(stored.get('app_currency'), 'USD');
    assert.equal(utils.formatCurrency(5), '$5.00');
    assert.equal(currency.currencySymbol(), '$');
    assert.equal(currency.getCurrency(), 'USD');
    await assert.rejects(currency.setCurrency('XYZ'));
    assert.equal(currency.getCurrency(), 'USD', 'Unsupported codes are rejected');
    const exported = plain(await backup.buildBackupEnvelope());
    assert.equal(exported.preferences.currency, 'USD');
    const withCurrency = structuredClone(exported); withCurrency.preferences.currency = 'CHF';
    assert.equal((await backup.importBackup(JSON.stringify(withCurrency))).preferencesRestored, true);
    assert.equal(currency.getCurrency(), 'CHF', 'Importing a backup restores its currency');
    assert.equal(currency.currencySymbol(), 'CHF');
    await backup.importBackup(json);
    assert.equal(currency.getCurrency(), 'CHF', 'Backups without a currency keep the current one');
    const newer = structuredClone(exported); newer.preferences.currency = 'XYZ';
    await backup.importBackup(JSON.stringify(newer));
    assert.equal(currency.getCurrency(), 'CHF', 'A well-formed but unsupported code still imports and is ignored');
    const broken = structuredClone(exported); broken.preferences.currency = 'usd';
    assert.throws(() => backup.parseBackup(JSON.stringify(broken)));
    await currency.setCurrency('EUR');
    await backup.importBackup(json);
  }
  assert.equal(original.preferences.theme, 'dark');
  assert.equal(original.preferences.haptics, undefined, 'Legacy vibration preferences do not return in new exports');
  assert.equal(original.preferences.notes?.viewMode, identity.id === 'notes' ? 'list' : undefined);
  stored.set('notes_preferences', 'malformed preference');
  assert.deepEqual(plain((await backup.buildBackupEnvelope()).tables), original.tables, 'A malformed display preference must not block backing up user records');
  await backup.importBackup(json);
  assert.deepEqual(Object.keys(original.tables), Object.keys(identity.tables));
  for (const key of Object.keys(identity.tables)) {
    const expected = fixture.tables[key];
    const result = original.tables[key];
    if (Array.isArray(expected)) {
      assert.equal(result.length, expected.length, key + ' count');
      for (const row of expected) {
        const actual = result.find(item => row.id !== undefined ? item.id === row.id : row.plan_id !== undefined ? item.plan_id === row.plan_id && item.month === row.month : item.month === row.month);
        assert.ok(actual, key + ' row');
        for (const [field, value] of Object.entries(row)) assert.deepEqual(actual[field], value, `${key}.${field} must survive exactly`);
      }
    } else if (expected) for (const [field, value] of Object.entries(expected)) assert.deepEqual(result[field], value);
  }
  if (identity.id === 'notes') assert.equal(db.isNotesFtsEnabled(), true);
  // Round trips preserve all stored fields, relationships, and ordering.
  await backup.importBackup(JSON.stringify(original));
  assert.deepEqual(plain((await backup.buildBackupEnvelope()).tables), original.tables);
  await backup.importBackup(json);
  assert.deepEqual(plain((await backup.buildBackupEnvelope()).tables), original.tables, 'Repeated migration replaces a snapshot without duplication');
  const uri = await backup.exportBackup();
  assert.equal(files.get(shared), JSON.stringify(JSON.parse(files.get(shared))), 'Export writes compact validated JSON');
  assert.equal(uri, shared);
  assert.equal(JSON.parse(files.get(shared)).meta.format, identity.backupFormat);
  assert.deepEqual(plain(backup.parseBackup(files.get(shared)).envelope.tables), plain(backup.parseBackup(JSON.stringify(original)).envelope.tables));
  const folder = await backup.exportBackupToFile();
  assert.ok(folder.startsWith('content://backups/' + identity.id + '-backup-'));
  assert.deepEqual(JSON.parse(files.get(folder)).tables, original.tables);
  documentCancelled = true; assert.equal(await backup.exportBackupToFile(), null); documentCancelled = false;
  documentWriteFailed = true; await assert.rejects(backup.exportBackupToFile()); documentWriteFailed = false;
  shared = null;
  documentPickerError = new Error('android.content.ActivityNotFoundException: No Activity found');
  assert.equal(await backup.exportBackupToFile(), null);
  assert.ok(shared, 'Missing save picker falls back to sharing');
  documentPickerError = null;
  assert.ok([...files.entries()].every(([uri, data]) => !uri.startsWith('content://') || data !== ''), 'Failed provider writes leave no incomplete export');
  const before = plain((await backup.buildBackupEnvelope()).tables);
  failDisk = true; await assert.rejects(backup.importBackup(json)); failDisk = false;
  assert.deepEqual(plain((await backup.buildBackupEnvelope()).tables), before, 'Safety file failure must abort before deletion');
  failSql = true; await assert.rejects(backup.importBackup(json)); failSql = false;
  assert.deepEqual(plain((await backup.buildBackupEnvelope()).tables), before, 'Failed inserts roll back every deletion');
  await assert.rejects(backup.importBackup('{bad json'));
  const wrong = structuredClone(original); wrong.meta.format = 'uranik-other.backup';
  assert.throws(() => backup.parseBackup(JSON.stringify(wrong)));
  const missing = structuredClone(fixture); delete missing.tables[identity.id === "budget" ? "budgets" : Object.keys(identity.tables)[0]];
  assert.throws(() => backup.parseBackup(JSON.stringify(missing)));
  const malformed = structuredClone(original);
  const array = Object.values(malformed.tables).find(value => Array.isArray(value) && value.some(row => row.id !== undefined));
  array.push({ ...array.find(row => row.id !== undefined) });
  assert.throws(() => backup.parseBackup(JSON.stringify(malformed)), 'Duplicate IDs must be rejected before writing');
  assert.deepEqual(plain((await backup.buildBackupEnvelope()).tables), before);
  preferenceFailure = true;
  const partial = await backup.importBackup(json);
  preferenceFailure = false;
  assert.equal(partial.preferencesRestored, false, 'Preference failures must be reported separately from a successful record import');
  assert.deepEqual(plain((await backup.buildBackupEnvelope()).tables), before);
  const future = structuredClone(fixture); future.meta.version = 2;
  assert.throws(() => backup.parseBackup(JSON.stringify(future)), 'Unknown backup versions are rejected');
  await backup.importBackup(json);
  assert.deepEqual(plain((await backup.buildBackupEnvelope()).tables), before);
  if (identity.id === 'tasks') {
    const reminders = load(path.join(root, 'src/lib/taskReminders.ts'));
    await reminders.syncTaskReminders('Task reminders');
    assert.equal(scheduled.size, 1, 'Imported reminder works in the standalone Tasks scheduler');
    assert.equal([...scheduled.values()][0].content.data.taskId, 92);
    const tasks = load(path.join(root, 'src/lib/tasks.ts'));
    for (let index = 0; index < 52; index++) await tasks.saveTask({ title: 'Future ' + index, notes: '', list_id: null, due_date: '2031-02-01', priority: 0, repeat: 'none', reminder_time: '09:00' });
    await reminders.syncTaskReminders('Task reminders');
    assert.equal(scheduled.size, 53, 'Android does not truncate the transferred reminder queue at 50');
    await backup.importBackup(json);
    await reminders.syncTaskReminders('Task reminders');
    assert.equal(scheduled.size, 1, 'Restoring cancels removed reminders');
  }
  const empty = structuredClone(original);
  for (const key of Object.keys(empty.tables)) empty.tables[key] = Array.isArray(empty.tables[key]) ? [] : null;
  await backup.importBackup(JSON.stringify(empty));
  assert.ok(Object.values((await backup.buildBackupEnvelope()).tables).every(value => value === null || value.length === 0));
  assert.equal(backup.hasSafetyBackup(), true);
  await backup.restoreSafetyBackup();
  assert.deepEqual(plain((await backup.buildBackupEnvelope()).tables), before);
  // Another device / fresh install reads the exact JSON saved through the document provider.
  await backup.importBackup(files.get(folder));
  assert.deepEqual(plain((await backup.buildBackupEnvelope()).tables), before);
  const expected = `${identity.tagPrefix}${require('../package.json').version}`;
  const { spawnSync } = require('node:child_process');
  assert.equal(spawnSync(process.execPath, ['scripts/check-release-tag.cjs'], { cwd: root, env: { ...process.env, RELEASE_TAG: expected }, encoding: 'utf8' }).status, 0);
  assert.notEqual(spawnSync(process.execPath, ['scripts/check-release-tag.cjs'], { cwd: root, env: { ...process.env, RELEASE_TAG: 'dhikr-v1.0.0' }, encoding: 'utf8' }).status, 0);
  await require('./updater-cache-regression.cjs')(root, { tagPrefix: identity.tagPrefix, apkPrefix: identity.apkPrefix ?? identity.title, packageId: identity.packageId });
  console.log(`Passed ${identity.title}: isolated schema, fixture import, Hub backup rejection, exact record round trips, document/share exports, cancellation, disk/SQL rollback, recovery, wrong-file rejection, release tag and APK update isolation.`);
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => sqlite.close());
