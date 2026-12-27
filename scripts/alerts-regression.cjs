// Exercise real component handlers with native IO mocked. No Metro, emulator,
// network, or installed-app data is used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const colors = { background: '#f8f9f4', foreground: '#26352b', primary: '#3e5948', card: '#fff', secondary: '#e6ebdf', mutedForeground: '#697266' };
const jsx = (type, props) => ({ type, props: props ?? {} });
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...Object.values(tree.props ?? {}).flatMap(value => value && typeof value === 'object' && (Array.isArray(value) || value.props) ? nodes(value) : [])];
}
function harness(file, overrides = {}, modules = {}) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const stateNames = [...source.matchAll(/const \[(\w+),\s*\w+\]\s*=\s*useState/g)].map(match => match[1]);
  const refNames = [...source.matchAll(/const (\w+)\s*=\s*useRef/g)].map(match => match[1]);
  const state = {}, events = [];
  let cursor = 0, refCursor = 0;
  const emit = kind => (message, options) => { events.push({ kind, message, options }); return events.length; };
  const toast = Object.assign(emit('info'), Object.fromEntries(['success','error','warning','info'].map(kind => [kind, emit(kind)])), { dismiss() {} });
  const react = {
    useState(initial) { const name = stateNames[cursor++]; const value = Object.hasOwn(overrides, name) ? overrides[name] : typeof initial === 'function' ? initial() : initial;
      if (!Object.hasOwn(state, name)) state[name] = value;
      return [state[name], next => { state[name] = typeof next === 'function' ? next(state[name]) : next; }]; },
    useRef: value => {const name=refNames[refCursor++];return {current:Object.hasOwn(overrides,name)?overrides[name]:value};}, useEffect: effect => { effect(); }, useCallback: fn => fn, useMemo: fn => fn(), memo: fn => fn,
  };
  const chain = { duration() { return this; }, reduceMotion() { return this; } };
  const api = { currentMonth: () => '2026-11', addMonths: () => '2026-10', computeMonthSummary: () => ({ remaining: 0, actualRemaining: 0 }), repaymentForMonth: () => 0, ...modules.budget };
  const router = { push() {}, replace() {}, setParams() {} };
  const requireMock = id => {
    if (Object.hasOwn(modules, id)) return modules[id];
    if (id === 'react') return react;
    if (id === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' };
    if (id === 'react-native') return { View:'View', Pressable:'Pressable', Modal:'Modal', ScrollView:'ScrollView', FlatList:'FlatList', Image:'Image', StyleSheet:{create:v=>v}, Easing:{bezier:()=>value=>value}, Platform:{OS:'android'}, BackHandler:{addEventListener:()=>({remove(){}})}, useWindowDimensions:()=>({width:390,height:844}) };
    if (id === 'sonner-native') return { toast, Toaster:'Toaster' };
    if (id === 'expo-router') return { useFocusEffect() {}, useRouter:()=>router, useLocalSearchParams:()=>({month:'2026-11'}) };
    if (id.includes('safe-area')) return { useSafeAreaInsets:()=>({top:24,bottom:16,left:0,right:0}) };
    if (id === 'react-native-reanimated') return { __esModule:true, default:{createAnimatedComponent:c=>'Animated'+c}, FadeInDown:chain, FadeInUp:chain, FadeOutUp:chain, ReduceMotion:{System:'system'}, useReducedMotion:()=>false };
    if (id.endsWith('/monthLabel')) return { monthLabel: (_key, width) => width === 'short' ? 'Nov 2026' : 'November 2026' };
    if (id.endsWith('/navigationBarSpace')) return {useNavigationBarSpace:()=>0};
    if (id.endsWith('/theme')) return {useTheme:()=>({theme:'light',resolvedTheme:'light',setTheme(){}}),useThemeColors:()=>colors,useThemeVariables:()=>({})};
    if (id.endsWith('/utils')) return {formatCurrency:n=>'€'+n,formatDate:d=>'date:'+d,cn:(...args)=>args.filter(Boolean).join(' '),withAlpha:color=>color};
    if (id.endsWith('/currency')) return {currencySymbol:()=>'€',useCurrency:()=>'EUR',setCurrency:async()=>{},SUPPORTED_CURRENCIES:[{code:'EUR',name:'Euro'},{code:'USD',name:'US dollar'}],...modules.currency};
    if (id.endsWith('/numberInput')) return {parseNumberInput:text=>text.trim() ? Number(text) : null};
    if (id.endsWith('/budget')) return api;
    if (id.endsWith('/repaymentPlans')) return {repaymentForMonth:()=>0,isValidRepaymentInput:()=>true,loanPaymentProblem:()=>null,repaymentTotals:()=>null,...modules.repayments};
    if (id.endsWith('/creditCards')) return {installmentEndMonth:()=> '2027-08'};
    if (id.endsWith('/autoDeposit')) return {ensureCurrentAutoDeposit:async()=>{},...modules.autoDeposit};
    if (id.endsWith('/savings')) return {isClosingMarkerDescription:()=>false,...modules.savings};
    if (id.endsWith('/AnchoredMenu')) return {AnchoredMenu:'AnchoredMenu',useAnchoredMenu:()=>({triggerRef:{current:null},anchor:null,open(){},close(){}})};
    if (id.endsWith('/AppAlerts')) return {AppAlerts:'AppAlerts',showUndoAlert:(message,onUndo,duration)=>{events.push({kind:'success',message,undo:onUndo,duration});}};
    if (id.endsWith('.json')) return {title:'Monthly'};
    return new Proxy({}, {get:(_target,key)=>key});
  };
  const module = { exports:{} };
  const compiled = ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  vm.runInThisContext(`(function(require,module,exports){${compiled}\n})`,{filename:file})(requireMock,module,module.exports);
  return {state,events,render:(name,props={})=>{cursor=0;refCursor=0;return module.exports[name](props);}};
}
const find = (tree, predicate) => { const node = nodes(tree).find(predicate); assert.ok(node,'Expected rendered action'); return node; };
const hasAlert = (h,kind,message) => h.events.some(e=>e.kind===kind&&e.message===message);
async function click(tree,label){find(tree,n=>n.props?.label===label).props.onPress();await settle();}
(async()=>{
  // SDK 58 redirects focused hidden tabs. Exercise the installed router's
  // processing and redirect hook against the actual Monthly layout.
  {
    const Tabs = Object.assign(() => null, { Screen: 'TabScreen' });
    const opened = [];
    const h = harness('app/(budget)/_layout.tsx', {}, {
      'expo-router': { Tabs, useRouter: () => ({ push: href => opened.push(href) }) },
      '../../src/constants/tabs': { BUDGET_TABS: [{ id: 'index', label: 'Months' }, { id: 'savings', label: 'Savings' }] },
      budget: { loadSavingsGoal: async () => ({ goal_amount: 0 }), loadBudget: async () => null },
    });
    const tree = h.render('default');
    const tabs = find(tree, n => n.type === Tabs);
    const options = focused => tabs.props.screenOptions({ navigation: { isFocused: () => focused } });
    const sample = (focused, value) => options(focused).sceneStyleInterpolator({ current: { progress: {
      interpolate({ inputRange, outputRange }) {
        const clamped = Math.max(inputRange[0], Math.min(inputRange.at(-1), value));
        const index = clamped <= 0 ? 0 : 1;
        const fraction = (clamped - inputRange[index]) / (inputRange[index + 1] - inputRange[index]);
        return outputRange[index] + fraction * (outputRange[index + 1] - outputRange[index]);
      },
    } } }).sceneStyle;
    assert.equal(options(true).sceneStyle.backgroundColor, colors.background, 'Scenes use the current theme');
    assert.equal(options(true).transitionSpec.config.duration, 200, 'Tab switches finish quickly');
    for (const direction of [-1, 1]) {
      const entering = sample(true, direction);
      const departing = sample(false, direction);
      assert.equal(entering.transform[0].translateX, direction * 16, 'Movement stays subtle in either direction');
      assert.deepEqual(departing, entering, 'Focus changes never swap the animation path during a switch');
      assert.equal(entering.opacity, 0, 'Inactive scenes fade away');
      assert.equal(entering.transform.length, 1, 'No screen scaling is applied');
      assert.equal(entering.borderRadius, undefined, 'No animated corner clipping is applied');
      const midway = sample(true, direction / 2);
      assert.equal(midway.transform[0].translateX, direction * 8, 'Position changes continuously');
      assert.equal(midway.opacity, 0.5, 'Opacity changes continuously');
      assert.deepEqual(sample(true, direction * 2), entering, 'Interrupted transitions stay within their bounds');
    }
    const bar = tabs.props.tabBar({ state: { routes: [{ name: 'index' }, { name: 'savings' }, { name: 'budget' }], index: 2 } });
    assert.equal(bar.type, 'NavigationBar');
    assert.equal(bar.props.activeTabId, 'index', 'Month details keep the Months tab selected');
    bar.props.onTabPress('savings');
    assert.deepEqual(opened, ['/(budget)/savings']);
    const settled = sample(true, 0);
    assert.equal(settled.transform[0].translateX, 0);
    assert.equal(settled.opacity, 1, 'Active pages remain fully visible');
    const reduced = harness('app/(budget)/_layout.tsx', {}, {
      'expo-router': { Tabs, useRouter: () => ({}) },
      'react-native-reanimated': { useReducedMotion: () => true },
      budget: { loadSavingsGoal: async () => ({ goal_amount: 0 }), loadBudget: async () => null },
    });
    const reducedTabs = find(reduced.render('default'), n => n.type === Tabs);
    const reducedOptions = reducedTabs.props.screenOptions({ navigation: { isFocused: () => true } });
    assert.equal(reducedOptions.animation, 'none');
    assert.equal(reducedOptions.transitionSpec.config.duration, 0, 'Reduced motion also disables the explicit transition timing');
    assert.equal(reducedOptions.sceneStyleInterpolator, undefined);
    const screens = nodes(tree).filter(n => n.type === 'TabScreen').map(n => n.props);
    const routerRoot = path.dirname(require.resolve('expo-router/package.json'));
    function sdkModule(file, mocks) {
      const module = { exports: {} };
      vm.runInNewContext(fs.readFileSync(path.join(routerRoot, 'build', file), 'utf8'), {
        module, exports: module.exports, __DEV__: false,
        require: id => mocks[id] ?? {},
      }, { filename: file });
      return module.exports;
    }
    const config = sdkModule('layouts/TabsClient.js', {
      '../standard-navigation': { integrateWithRouter: (_navigator, _router, config) => config },
    }).default;
    const processed = config.processScreens(screens);
    const routes = processed.map(screen => ({ key: screen.name, name: screen.name }));
    const redirects = [];
    const { useVisibleTabsWithRedirect } = sdkModule('standard-navigation/useVisibleTabsWithRedirect.js', {
      react: { useMemo: fn => fn(), useEffect: fn => fn() },
      '../Route': { useRouteNode: () => ({}) },
      '../global-state/useRouterActions': { useRouterActions: () => ({ replace: href => redirects.push(href) }) },
      '../layouts/GuardContext': { useGuardRedirect: () => undefined },
      '../link/preview/PreviewRouteContext': { useIsPreview: () => false },
      '../react-navigation/native': { useIsFocused: () => true },
      '../routeNode': { getValidInitialRouteName: () => 'index' },
      '../utils/orderRoutesByRouteNames': { orderRoutesByRouteNames: routes => routes },
      './useBuildHref': { useBuildHref: () => route => route.name },
    });
    const descriptors = Object.fromEntries(processed.map(screen => [screen.name, { routeSource: 'layout', options: screen.options }]));
    const args = { routes, routeNames: routes.map(route => route.name), focusedRouteKey: 'budget', descriptors };
    assert.ok(useVisibleTabsWithRedirect(args).focusedIndex >= 0, 'Budget month must remain reachable');
    assert.deepEqual(redirects, [], 'Opening a month must not redirect to Dashboard');
    // Control: the previous href:null configuration reproduces the report.
    const hidden = config.processScreens([{ name: 'budget', options: { href: null } }])[0];
    useVisibleTabsWithRedirect({ ...args, descriptors: { ...descriptors, budget: { routeSource: 'layout', options: hidden.options } } });
    assert.deepEqual(redirects, ['index']);
  }
  for (const month of ['2026-10', '2026-11', '2026-12']) {
    const opened = [];
    const h = harness('app/(budget)/index.tsx', { loadState: 'ready', summaries: [{ month }], creatingMonth: month }, {
      'expo-router': { useFocusEffect() {}, useRouter: () => ({ push: href => opened.push(href) }) },
      budget: { createBudgetMonth: async () => ({ created: true }), loadLoans: async () => ({}), listMonthSummaries: async () => [] },
      savings: { getSavingsSummary: async () => ({ balance: 0 }) },
    });
    const tree = h.render('default');
    const list = find(tree, n => n.type === 'FlatList');
    const card = month === '2026-11' ? find(tree, n => n.type === 'BudgetMonthCard') : find(list.props.renderItem({ item: { month } }), n => n.type === 'BudgetMonthCard');
    if (month !== '2026-11') {
      const heading = month < '2026-11' ? 'Previous months' : 'Upcoming';
      find(list.props.renderItem({ item: { month } }), n => n.props.children === heading);
    }
    card.props.onOpen();
    await find(tree, n => n.type === 'BudgetMonthEditor').props.onSave(month, 1000, 100);
    assert.deepEqual(opened, [`/(budget)/budget?month=${month}`, `/(budget)/budget?month=${month}`], 'Existing and newly saved plans open the selected month');
  }
  for (const [hasCurrentMonth, createFails] of [[true, false], [false, false], [false, true]]) {
    const month = '2026-11';
    const opened = [], created = [];
    const current = { month, savingsGoal: 0, goalProgress: 0, actualRemaining: 50, remaining: 50 };
    const h = harness('app/(budget)/index.tsx', {
      loadState: 'ready',
      summaries: hasCurrentMonth ? [current, { month: '2026-10' }] : [{ month: '2026-10' }],
    }, {
      'expo-router': { useFocusEffect() {}, useRouter: () => ({ push: href => opened.push(href) }) },
      budget: { createBudgetMonth: async (...args) => { created.push(args); if (createFails) throw Error('disk full'); return { created: true }; }, loadLoans: async () => ({}), listMonthSummaries: async () => [] },
      savings: { getSavingsSummary: async () => ({ balance: 0 }) },
    });
    const tree = h.render('default');
    const header = find(tree, node => node.type === 'FlatList').props.ListHeaderComponent;
    const monthCard = hasCurrentMonth
      ? harness('src/components/BudgetMonthCard.tsx').render('BudgetMonthCard', find(header, node => node.type === 'BudgetMonthCard').props)
      : find(header, node => node.type === 'Card');
    assert.equal(find(header, node => node.props?.label === 'Next month').props.variant, 'secondary');
    await click(monthCard, 'Add expense');
    assert.ok(!nodes(h.render('default')).some(node => node.type === 'BudgetMonthEditor'), 'Quick add never opens the income and savings form');
    assert.deepEqual(created, hasCurrentMonth ? [] : [[month]], 'An empty month is created from the saved salary and savings goal');
    assert.equal(h.state.quickAdding, false);
    if (createFails) {
      assert.deepEqual(opened, []);
      assert.ok(hasAlert(h, 'error', "Could not create this month's budget. Try again."));
    } else assert.deepEqual(opened, [`/(budget)/budget?month=${month}&addExpense=1`]);
  }
  {
    const card = harness('src/components/BudgetMonthCard.tsx');
    const paid = { month: '2026-11', income: 1000, outflow: 903.99, actualOutflow: 803.99,
      remaining: 96.01, actualRemaining: 96.01, savingsGoal: 100, goalProgress: 100 };
    const render = (props) => card.render('BudgetMonthCard', { summary: paid, ...props });
    const hasText = (tree, text) => nodes(tree).some(node => node.props?.children === text);
    const featured = render({ variant: 'featured' });
    assert.ok(hasText(featured, 'No unpaid bills'));
    assert.equal(nodes(featured).filter(node => node.props?.children === '€96.01').length, 1);
    const withBills = render({ variant: 'featured', summary: { ...paid, remaining: 51.01, outflow: 948.99 } });
    assert.ok(hasText(withBills, 'Left after bills'));
    assert.ok(hasText(withBills, '€51.01'));
    assert.ok(hasText(withBills, 'Available now'), 'Money in the account now is the secondary figure');
    assert.ok(hasText(withBills, '€96.01'));
    assert.ok(hasText(withBills, 'Unpaid bills'));
    assert.ok(!hasText(withBills, 'No unpaid bills'));
    const compact = render({});
    assert.ok(!hasText(compact, 'Available now'));
    assert.ok(hasText(compact, 'Left after bills'));
    find(compact, node => node.props?.accessibilityLabel === 'Expand').props.onPress();
    assert.ok(hasText(render({}), 'Available now'));
  }
  // Every native modal owns an alert host; a root-only host is hidden on Android.
  const componentRoot=path.join(root,'src/components');
  const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
  let modalCount=0;
  for(const file of walk(componentRoot).filter(f=>f.endsWith('.tsx'))){
    const ast=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
    function visit(node){
      if(ts.isJsxElement(node)&&node.openingElement.tagName.getText(ast)==='Modal'){
        modalCount++;
        let host=false;function scan(child){if(ts.isJsxSelfClosingElement(child)&&child.tagName.getText(ast)==='AppAlerts')host=true;ts.forEachChild(child,scan);}scan(node);
        assert.ok(host,`${path.relative(root,file)} must render alerts inside its native Modal`);
      }
      ts.forEachChild(node,visit);
    }visit(ast);
  }
  assert.ok(modalCount >= 5);
  const alertHost=harness('src/components/AppAlerts.tsx');const config=alertHost.render('AppAlerts').props;
  assert.equal(config.position,'top-center');assert.equal(config.offset,32);assert.equal(config.duration,1000);assert.equal(config.fullWindowOverlay,false);
  assert.equal(config.closeButton,false);
  const wrapper = config.ToastWrapper({ toastId: 1 });
  assert.equal(wrapper.props.accessibilityLiveRegion, 'polite');
  assert.deepEqual(wrapper.props.style[0], { width: '100%', maxWidth: 360 });
  const cutout = harness('src/components/AppAlerts.tsx', {}, {
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 16, left: 32, right: 8 }) },
  }).render('AppAlerts').props;
  assert.deepEqual(cutout.positionerStyle, { width: 'auto', left: 48, right: 24 });
  assert.equal(config.toastOptions.textContainerStyle.minWidth, 0);
  // Undo sits on the message's line and wraps below it when large text needs the room.
  assert.equal(config.toastOptions.textContainerStyle.flexDirection, 'row');
  assert.equal(config.toastOptions.textContainerStyle.flexWrap, 'wrap');
  for(const visible of [true,false]){
    const h=harness('src/components/ui/FormDialog.tsx');const tree=h.render('FormDialog',{title:'Test',visible,onClose(){},children:null});
    assert.equal(nodes(tree).filter(n=>n.type==='AppAlerts').length,visible?1:0);
  }
  const pinnedForm=harness('src/components/ui/FormDialog.tsx').render('FormDialog',{
    title:'Add expense',onClose(){},children:null,footer:{type:'ExpenseActions',props:{}},
  });
  const formScroll=find(pinnedForm,n=>n.type==='ScrollView');
  assert.ok(find(pinnedForm,n=>n.type==='ExpenseActions'));
  assert.ok(find(pinnedForm,n=>n.props?.accessibilityLabel==='Cancel'));
  assert.equal(nodes(formScroll).some(n=>n.type==='ExpenseActions' || n.props?.accessibilityLabel==='Cancel'),false,
    'Expense actions and close stay outside the keyboard-constrained scroll area');
  const message = 'Review the details before removing this item. '.repeat(12).trim();
  const confirm=harness('src/components/ConfirmDialog.tsx');const confirmTree=confirm.render('ConfirmDialog',{visible:true,title:'Delete',message,onClose(){},onConfirm:async()=>{throw Error('write failed');}});
  const dialogScroll = find(confirmTree, n => n.type === 'ScrollView');
  assert.match(dialogScroll.props.className, /\bshrink\b/);
  assert.equal(find(dialogScroll, n => n.props?.children === message).props.numberOfLines, undefined);
  const confirmButton=find(dialogScroll,n=>n.type==='Button'&&n.props.label==='Confirm');confirmButton.props.onPress();await settle();
  assert.ok(hasAlert(confirm,'error','Failed to save.'));assert.equal(confirm.state.isConfirming,false);
  // Savings operations announce only persisted success; invalid input stays inline.
  for(const formType of ['deposit','purchase']){
    const h=harness('app/(budget)/savings.tsx',{showModal:true,formType,formAmount:'12.50',formDate:'2026-11-01'},{savings:{addTransaction:async()=>{}}});
    await click(h.render('default'),'Save');assert.ok(hasAlert(h,'success',formType==='deposit'?'Deposit added':'Withdrawal added'));assert.equal(h.state.showModal,false);
  }
  const failed=harness('app/(budget)/savings.tsx',{showModal:true,formAmount:'12.50',formDate:'2026-11-01'},{savings:{addTransaction:async()=>{throw Error('disk full');}}});
  await click(failed.render('default'),'Save');assert.ok(hasAlert(failed,'error','Failed to add entry.'));assert.equal(failed.state.showModal,true);assert.ok(!failed.events.some(e=>e.kind==='success'));
  const invalid=harness('app/(budget)/savings.tsx',{showModal:true,formAmount:'0',formDate:'2026-11-01'});await click(invalid.render('default'),'Save');assert.equal(invalid.state.modalError,'Please enter an amount greater than zero.');assert.equal(invalid.events.length,0);
  for(const kind of ['tx','auto'])for(const fail of [false,true]){
    const operation=async()=>{if(fail)throw Error('disk full');};
    const h=harness('app/(budget)/savings.tsx',{showModal:true,editingId:1,editingKind:kind,editingMonth:'2026-11',formAmount:'25',formDate:'2026-11-01'},{savings:{updateTransaction:operation,updateAutoDeposit:operation,deleteTransaction:operation,deleteAutoDeposit:operation}});
    const tree=h.render('default');await click(tree,'Save');assert.ok(hasAlert(h,fail?'error':'success',fail?'Failed to update entry.':'Entry updated'));
    h.events.length=0;find(tree,n=>n.props?.accessibilityLabel==='Delete').props.onPress();await h.state.confirmAction.onConfirm();
    assert.ok(hasAlert(h,fail?'error':'success',fail?'Failed to delete entry.':'Entry deleted'));
  }
  for(const result of [{created:true},{created:false},{blockedYear:2024},null]){
    const entry={id:'tx-1',kind:'tx',type:'deposit',date:'2025-11-01',description:'Savings',amount:25,rawTx:{id:1,description:'Savings'}};
    const h=harness('app/(budget)/savings.tsx',{entries:[entry],closableYears:[2025],closeYearOpen:true,closingYear:2025},{savings:{previewClosingBalance:async()=>-25,closeYear:async()=>{if(!result)throw Error('disk full');return result;}}});
    await click(h.render('default'),'Close year');assert.match(h.state.confirmAction.message,/€-25/);
    assert.equal(find(h.render('default'),n=>n.type==='ConfirmDialog').props.destructive,false,'Closing a year is not a destructive action');
    await h.state.confirmAction.onConfirm();
    assert.ok(hasAlert(h,!result?'error':result.blockedYear?'warning':result.created?'success':'info',!result?'Could not close 2025. Try again.':result.blockedYear?'Close 2024 first — it still has open activity.':result.created?'Year closed':'Nothing to close for 2025.'));
  }
  {
    // Only unclosed prior years are offered, oldest first; no button once all are closed.
    const ready={loadState:'ready',availableYears:[2026,2025,2024,2023]};
    const header=h=>find(h.render('default'),n=>n.type==='FlatList').props.ListHeaderComponent;
    const none=harness('app/(budget)/savings.tsx',{...ready,closableYears:[]});
    assert.ok(!nodes(header(none)).some(n=>n.props?.label==='Close prior year'),'No Close prior year button when every prior year is closed');
    const some=harness('app/(budget)/savings.tsx',{...ready,closableYears:[2024,2025]});
    find(header(some),n=>n.props?.label==='Close prior year').props.onPress();
    assert.equal(some.state.closingYear,2024,'The oldest unclosed year is preselected');
    assert.equal(some.state.closeYearOpen,true);
    const picker=nodes(some.render('default')).filter(n=>n.type==='AnchoredMenu').at(-1);
    assert.deepEqual(picker.props.items.map(item=>item.label),['2024','2025'],'Closed and current years are not offered');
    const loaded=harness('app/(budget)/savings.tsx',{},{
      'expo-router':{useFocusEffect:fn=>fn(),useRouter:()=>({})},
      budget:{loadSavingsGoal:async()=>({goal_amount:0}),loadBudget:async()=>null},
      savings:{listSavingsPage:async()=>({entries:[],hasMore:false}),listSavingsYears:async()=>[2026,2024,2023],listClosablePriorYears:async()=>[2023],getSavingsSummary:async()=>({balance:0,totalSaved:0,totalSpent:0})},
    });
    loaded.render('default');await settle();
    assert.deepEqual(loaded.state.closableYears,[2023],'Closable years come from the savings records');
  }
  {
    // Savings form accessibility and readable dates.
    const entry={id:'tx:1',kind:'tx',type:'deposit',date:'2026-11-03',description:'Bonus',amount:25,rawTx:{id:1,type:'deposit',description:'Bonus',amount:25,date:'2026-11-03'}};
    const h=harness('app/(budget)/savings.tsx',{loadState:'ready',entries:[entry],showModal:true,formType:'deposit',formDate:'2026-11-03'});
    const tree=h.render('default');
    const radios=nodes(tree).filter(n=>n.props?.accessibilityRole==='radio');
    assert.deepEqual(radios.map(n=>[n.props.accessibilityLabel,n.props.accessibilityState.checked]),[['Deposit',true],['Withdraw',false]]);
    assert.ok(find(tree,n=>n.props?.accessibilityRole==='radiogroup'));
    const date=find(tree,n=>n.props?.accessibilityLabel==='Date');
    assert.equal(date.props.accessibilityRole,'button');
    assert.equal(date.props.accessibilityValue.text,'date:2026-11-03');
    assert.ok(nodes(tree).some(n=>n.props?.children==='Amount (€)'),'Amount label uses the selected currency symbol');
    const row=find(tree,n=>n.type==='FlatList').props.renderItem({item:entry,index:0});
    assert.equal(nodes(row).filter(n=>n.props?.accessibilityLabel==='Edit Bonus').length,1,'The whole row is one edit action that names the entry');
    assert.ok(nodes(row).some(n=>Array.isArray(n.props?.children)&&n.props.children[0]==='date:2026-11-03'),'Entry dates are shown in a readable format');
  }
  for(const fail of [false,true]){
    const h=harness('app/(budget)/loans.tsx',{draft:{name:'Loan',kind:'loan',amount:100,payment:10,term:10,startMonth:'2026-11'}},{repayments:{saveRepaymentPlan:async()=>{if(fail)throw Error('disk full');return {id:1};}}});
    await click(h.render('default'),'Save');assert.ok(hasAlert(h,fail?'error':'success',fail?'Could not save the payment plan.':'Payment plan saved'));if(fail)assert.ok(h.state.draft);else assert.equal(h.state.draft,null);
  }
  {
    let saves=0;
    const h=harness('app/(budget)/loans.tsx',{draft:{name:'Loan',kind:'loan',amount:100,payment:10,term:10,startMonth:'2026-11'},invalidFields:new Set(['amount'])},{repayments:{saveRepaymentPlan:async()=>{saves++;}}});
    const tree=h.render('default');
    assert.equal(find(tree,n=>n.props?.label==='Save').props.disabled,true,'Visible invalid numeric input disables saving');
    await click(tree,'Save');
    assert.equal(saves,0,'A stale valid value cannot be saved behind invalid input');
    assert.ok(hasAlert(h,'error','Enter a name and a valid payment schedule.'));
  }
  {
    const changes=[],validity=[];
    const h=harness('src/components/NumberInput.tsx',{}, {'../lib/numberInput':{parseNumberInput:text=>/^\d+$/.test(text)?Number(text):null}});
    const tree=h.render('NumberInput',{value:25,onChange:value=>changes.push(value),onValidityChange:valid=>validity.push(valid)});
    const input=find(tree,n=>n.type==='TextInput');
    input.props.onChangeText('25x');input.props.onChangeText('30');
    assert.deepEqual(changes,[30]);assert.deepEqual(validity,[false,true],'Numeric inputs report both invalid and corrected values');
  }
  for(const fail of [false,true]){
    const budget={id:1,month:'2026-11',income:2400,savings_goal:300};
    const h=harness('app/(budget)/budget.tsx',{budget,loans:{},loading:false,expenseEditor:{}},{budget:{saveExpenseDraft:async(_id,fields)=>{if(fail)throw Error('disk full');return{id:1,budget_id:1,...fields};}}});
    const editor=find(h.render('default'),n=>n.type==='ExpenseEditor');const save=editor.props.onSave({category:'Groceries',amount:25,paid:false,is_recurring:false});
    if(fail){await assert.rejects(save);assert.equal(h.events.length,0);}else{await save;assert.ok(hasAlert(h,'success','Expense added'));}
  }
  {
    const budget = {id:1, month:'2026-11', income:2400, savings_goal:300};
    for (const hasPreviousBudget of [false, true]) {
      const screen = harness('app/(budget)/budget.tsx', {budget, loans:{}, loading:false, hasPreviousBudget});
      const list = find(screen.render('default'), node => node.type === 'FlatList');
      const props = find(list.props.ListHeaderComponent, node => node.type === 'CustomExpensesHeader').props;
      const header = harness('src/components/CustomExpensesSection.tsx').render('CustomExpensesHeader', {...props, expenses: []});
      // Add expense always opens the editor directly; copying is offered separately.
      await click(header, 'Add expense');
      assert.deepEqual(screen.state.expenseEditor, {});
      const copy = nodes(header).find(node => typeof node.props?.label === 'string' && node.props.label.startsWith('Copy from '));
      assert.equal(Boolean(copy), hasPreviousBudget, 'An empty month offers to copy the previous one');
      if (copy) { copy.props.onPress(); assert.equal(screen.state.confirmCopy, true); }
    }
  }
  // Expense paid/recurring toggles and month edits use actual persisted outcomes.
  for (const [remaining, label, amount] of [[320, 'Left after bills', '€320'], [-25, 'Short after bills', '€25'], [0, 'Left after bills', '€0']]) {
    const h = harness('app/(budget)/budget.tsx', {budget:{id:1,month:'2026-11'},loans:{},loading:false}, {
      budget:{computeMonthSummary:() => ({actualRemaining:500, remaining})},
    });
    const header = find(h.render('default'), node => node.type === 'FlatList').props.ListHeaderComponent;
    assert.ok(nodes(header).some(node => node.props?.children === label));
    assert.ok(nodes(header).some(node => node.props?.children === amount));
    assert.ok(nodes(header).some(node => node.props?.children === '€500 available now'));
  }
  const sample={id:1,budget_id:1,category:'Groceries',amount:25,paid:false,is_recurring:false};
  // Completing a row must never move another checkbox under the user's finger.
  // Exercise the actual screen and rerender after each persisted toggle.
  {
    const bills = [sample, {...sample,id:2,category:'Rent'}, {...sample,id:3,category:'Electricity'}];
    const plans = [{id:9,name:'Card',kind:'card',payment:25}, {id:7,name:'Loan',kind:'loan',payment:50}];
    const writes = [], paymentWrites = [];
    const h = harness('app/(budget)/budget.tsx', {budget:{id:1,month:'2026-11'},loans:{},loading:false,expenses:bills,repayments:plans}, {
      budget:{updateExpense:async(id,fields)=>writes.push({id,...fields})},
      repayments:{repaymentForMonth:plan=>plan.payment,setRepaymentPaid:async(id,month,paid)=>{paymentWrites.push({id,month,paid});return plans.find(plan=>plan.id===id);}},
    });
    const list = () => find(h.render('default'),n=>n.type==='FlatList');
    const rows = () => nodes(h.render('default')).filter(n=>n.type==='RepaymentPaymentSection');
    const expensesHeader = harness('src/components/CustomExpensesSection.tsx', {}, {
      './ui/AnchoredMenu': {useAnchoredMenu:() => ({})},
    });
    const expectedPaid = new Map(bills.map(expense=>[expense.id,false]));
    const expectedPlans = new Set();
    for (const id of [1,2,1,3,2]) {
      const before = list();
      const item = before.props.data.find(expense=>expense.id===id);
      const row = find(before.props.renderItem({item,index:before.props.data.indexOf(item)}),n=>n.type==='CustomExpenseRow');
      await row.props.onUpdate(id,{paid:!item.paid});
      expectedPaid.set(id,!item.paid);
      assert.deepEqual(list().props.data.map(expense=>expense.id),[1,2,3],'Expense positions stay fixed after paid/unpaid toggles');
      assert.equal(writes.at(-1).id,id,'Only the tapped expense is persisted');
      assert.deepEqual(h.state.expenses.map(expense=>[expense.id,expense.paid]),[...expectedPaid],'Other expense paid flags remain unchanged');
      const props = find(list().props.ListHeaderComponent, node => node.type === 'CustomExpensesHeader').props;
      const unpaid = bills.reduce((sum, bill) => expectedPaid.get(bill.id) ? sum : sum + bill.amount, 0);
      assert.ok(nodes(expensesHeader.render('CustomExpensesHeader', props)).some(node => node.props?.children === `€${unpaid} unpaid`));
    }
    for (const id of [9,7,9]) {
      rows().find(row=>row.props.plan.id===id).props.onToggle(); await settle();
      if(expectedPlans.has(id)) expectedPlans.delete(id); else expectedPlans.add(id);
      assert.deepEqual(rows().map(row=>row.props.plan.id),[9,7],'Loan/card positions stay fixed after paid/unpaid toggles');
      assert.deepEqual(paymentWrites.at(-1),{id,month:'2026-11',paid:expectedPlans.has(id)});
      assert.deepEqual([...h.state.paidRepayments],[...expectedPlans],'Other loan/card paid flags remain unchanged');
      const unpaid = plans.reduce((sum, plan) => expectedPlans.has(plan.id) ? sum : sum + plan.payment, 0);
      assert.ok(nodes(list().props.ListFooterComponent).some(node => node.props?.children === `€${unpaid} unpaid`));
    }
    // Undo restores just the row that was marked, in the list and in storage.
    {
      const before = h.state.expenses.map(expense=>[expense.id,expense.paid]);
      const item = list().props.data.find(expense=>expense.id===3);
      const row = find(list().props.renderItem({item,index:2}),n=>n.type==='CustomExpenseRow');
      await row.props.onUpdate(3,{paid:!item.paid});
      h.events.at(-1).undo(); await settle();
      assert.deepEqual(writes.at(-1),{id:3,paid:item.paid});
      assert.deepEqual(h.state.expenses.map(expense=>[expense.id,expense.paid]),before,'Undo restores the expense');
      const paidBefore = [...h.state.paidRepayments].sort();
      rows().find(node=>node.props.plan.id===7).props.onToggle(); await settle();
      h.events.at(-1).undo(); await settle();
      assert.deepEqual(paymentWrites.at(-1),{id:7,month:'2026-11',paid:paidBefore.includes(7)});
      assert.deepEqual([...h.state.paidRepayments].sort(),paidBefore,'Undo restores the payment');
    }
    assert.deepEqual(
      find(list().props.ListHeaderComponent, n => n.type === 'CustomExpensesHeader').props.expenses.map(expense => expense.id),
      [1, 2, 3], 'The expense header receives both paid and unpaid rows',
    );
    const header = nodes(list().props.ListHeaderComponent);
    assert.equal(header.filter(node => node.props?.children === 'Left after bills').length, 1);
    assert.equal(header.some(node => node.props?.children === 'Available now'), false);
    assert.equal(find(list().props.ListHeaderComponent, node => node.props?.accessibilityLabel === 'Back to months').type, 'IconButton');
    assert.ok(!header.some(node => ['Previous month', 'Next month'].includes(node.props?.accessibilityLabel)));
    find(list().props.ListHeaderComponent, node => node.props?.accessibilityLabel === 'Edit income and savings target').props.onPress();
    assert.equal(h.state.editingMonth, true);
    assert.equal(find(list().props.ListHeaderComponent, node => node.props?.accessibilityLabel === 'Payments made').props.accessibilityValue.max, 5);
  }
  {
    const seeded={...sample,id:9,is_recurring:true};
    const h=harness('app/(budget)/budget.tsx',{budget:{id:0,month:'2026-11'},loans:{},loading:false,expenseEditor:{}},{budget:{createBudgetMonth:async()=>({budget:{id:1,month:'2026-11',savings_goal:0}}),listExpenses:async()=>[seeded],saveExpenseDraft:async(_id,fields)=>({...fields,id:10,budget_id:1})}});
    const editor=find(h.render('default'),n=>n.type==='ExpenseEditor');
    await editor.props.onSave({category:'New bill',amount:12,paid:false,is_recurring:false});
    assert.deepEqual(h.state.expenses.map(e=>e.id),[9,10],'Creating a month from detail keeps seeded recurring expenses visible');
  }
  {
    const h=harness('app/(budget)/budget.tsx',{budget:{id:1,month:'2026-10'},loans:{},loading:false,loadError:'Failed to load data.'});
    const tree=h.render('default');
    assert.equal(find(tree,n=>n.props?.label==='Retry').type,'Button','A failed reload offers the shared Retry button even when old budget state exists');
    assert.ok(!nodes(tree).some(n=>n.type==='FlatList'),'A failed month reload must not show stale editable data');
  }
  for(const fail of [false,true]){
    const budget={id:1,month:'2026-11',income:2400,savings_goal:300};
    const h=harness('app/(budget)/budget.tsx',{budget,loans:{},loading:false,expenses:[sample],editingMonth:true},{budget:{updateExpense:async()=>{if(fail)throw Error('disk full');},setExpenseRecurring:async()=>{if(fail)throw Error('disk full');},saveMonthPreferences:async()=>{if(fail)throw Error('disk full');},loadLoans:async()=>({}),loadBudget:async()=>budget,loadSavingsGoal:async()=>({goal_amount:300}),listExpenses:async()=>[sample]},repayments:{listRepaymentPlans:async()=>[],paidRepaymentIds:async()=>new Set()}});
    const tree=h.render('default'),list=find(tree,n=>n.type==='FlatList'),row=find(list.props.renderItem({item:sample,index:0}),n=>n.type==='CustomExpenseRow');
    await row.props.onUpdate(1,{paid:true});assert.ok(hasAlert(h,fail?'error':'success',fail?'Failed to update expense.':'Marked paid'));assert.equal(h.state.expenses[0].paid,!fail);
    await row.props.onToggleRecurring(sample,true);assert.ok(hasAlert(h,fail?'error':'success',fail?'Failed to update expense.':'Repeats monthly'));
    const editor=find(tree,n=>n.type==='BudgetMonthEditor');
    if(fail)await assert.rejects(editor.props.onSave('2026-11',2400,300));else{await editor.props.onSave('2026-11',2400,300);assert.ok(hasAlert(h,'success','Budget saved'));}
  }
  for(const [error,message] of [[null,'Copied data from Nov 2026'],[Error('Source budget not found'),'No previous budget found'],[Error('disk full'),'Could not copy from Nov 2026. Try again.']]){
    const h=harness('app/(budget)/budget.tsx',{budget:{id:1,month:'2026-11'},loans:{},loading:false,confirmCopy:true},{budget:{copyBudgetFromMonth:async()=>{if(error)throw error;return{budget:{id:1,month:'2026-11',savings_goal:0},expenses:[]};}}});
    await find(h.render('default'),n=>n.type==='ConfirmDialog'&&n.props.title==='Copy from previous month').props.onConfirm();
    assert.ok(hasAlert(h,error?'error':'success',message),'Copy reports '+message);
  }
  for(const fail of [false,true]){
    const h=harness('app/(budget)/loans.tsx',{deletingId:1},{repayments:{removeRepaymentPlan:async()=>{if(fail)throw Error('disk full');}}});
    await find(h.render('default'),n=>n.type==='ConfirmDialog'&&n.props.title==='Delete payment plan?').props.onConfirm();
    assert.ok(hasAlert(h,fail?'error':'success',fail?'Could not delete the payment plan.':'Payment plan deleted'));
  }
  for(const fail of [false,true]){
    const budget={id:1,month:'2026-11',income:2400,savings_goal:300};
    let restoreTries=0; // The first restore fails, then Try again succeeds.
    const h=harness('app/(budget)/budget.tsx',{budget,budgetIdRef:1,expensesRef:[sample],loans:{},loading:false,expenses:[sample]},{budget:{removeExpenseWithUndo:async()=>{if(fail)throw Error('disk full');return {expense:sample,month:'2026-11',templates:[]};},restoreDeletedExpense:async()=>{if(!restoreTries++)throw Error('disk full');return sample;}}});
    const tree=h.render('default');
    assert.ok(!nodes(tree).some(n=>n.type==='ConfirmDialog'&&/Delete expense/.test(n.props.title)),'Undo replaces the delete confirmation');
    const list=find(tree,n=>n.type==='FlatList');
    find(list.props.renderItem({item:sample,index:0}),n=>n.type==='CustomExpenseRow').props.onRemove(sample.id);await settle();
    if(fail){assert.ok(hasAlert(h,'error','Failed to remove expense.'));assert.equal(h.state.expenses.length,1);}
    else{const undo=h.events.find(e=>e.message==='Expense deleted');assert.ok(undo);assert.equal(undo.duration,10000);assert.equal(h.state.expenses.length,0);undo.undo();await settle();const failed=h.events.find(e=>e.message==='Could not restore expense.');assert.ok(failed,'A failed restore says so');assert.equal(h.state.expenses.length,0);failed.options.action.props.onPress();await settle();assert.ok(hasAlert(h,'success','Expense restored'));assert.equal(h.state.expenses[0].id,1);}
  }
  for(const fail of [false,true]){
    const plan={id:1,name:'Loan',kind:'loan',payment:25};
    const h=harness('app/(budget)/budget.tsx',{budget:{id:1,month:'2026-11'},loans:{},loading:false,repayments:[plan]},{repayments:{repaymentForMonth:()=>25,setRepaymentPaid:async()=>{if(fail)throw Error('disk full');return plan;}}});
    find(h.render('default'),n=>n.type==='RepaymentPaymentSection').props.onToggle();await settle();
    assert.ok(hasAlert(h,fail?'error':'success',fail?'Failed to update loan.':'Marked paid'));
  }
  for(const fail of [false,true]){
    const h=harness('app/(budget)/index.tsx',{monthToDelete:'2026-11'}, {'../../src/lib/db':{withTransaction:async fn=>fn({})},budget:{loadBudget:async()=>({id:1}),deleteBudget:async()=>{if(fail)throw Error('disk full');},loadLoans:async()=>({}),listMonthSummaries:async()=>[]},savings:{getSavingsSummary:async()=>({balance:0})}});
    const dialog=find(h.render('default'),n=>n.type==='ConfirmDialog'&&n.props.title==='Delete');
    assert.match(dialog.props.message,/expenses are deleted too/,'Month deletion warns that its expenses go with it');
    await dialog.props.onConfirm();
    assert.ok(hasAlert(h,fail?'error':'success',fail?'Failed to delete budget.':'Budget deleted'));
  }
  for (const outcome of ['success', 'cancel', 'error']) {
    const h = harness('src/components/SettingsScreen.tsx', {}, { '../lib/backup': {
      exportBackupToFile: async (...args) => {
        assert.equal(args.length, 0);
        if (outcome === 'error') throw Error('No space left');
        return outcome === 'cancel' ? null : 'backup.json';
      },
    } });
    await click(h.render('default'), 'Export');
    assert.equal(h.state.busy, false);
    if (outcome === 'cancel') assert.equal(h.events.length, 0);
    else if (outcome === 'success') assert.ok(hasAlert(h, 'success', 'Backup saved'));
    else assert.ok(hasAlert(h, 'error', 'Could not save backup.'));
  }
  for(const restored of [true,false]){
    const h=harness('src/components/SettingsScreen.tsx',{pending:{json:'{}',summary:'Backup'}},{'../lib/backup':{importBackup:async()=>({preferencesRestored:restored}),buildBackupEnvelope:async()=>{throw Error('receipt read failed');},previewBackup:()=> 'Verified'}});
    await find(h.render('default'),n=>n.type==='ConfirmDialog'&&n.props.title==='Import Monthly data?').props.onConfirm();
    assert.ok(hasAlert(h,restored?'success':'warning',restored?'Backup imported':'Data imported. Check appearance settings.'));assert.equal(h.state.pending,null);
  }
  for(const status of ['up-to-date','no-releases','error','update']){
    const h=harness('src/components/UpdateCard.tsx',{}, {'../lib/updater':{checkErrorMessage:result=>`failed:${result.reason}`,openInstallSettings(){}},'../lib/UpdateContext':{useUpdate:()=>({hasUpdate:false,latest:null,currentVersion:'1.0.0',checking:false,result:null,refresh:async()=>({status,reason:'offline',latest:{versionName:'1.1.0'}})})}});
    find(h.render('UpdateCard'),n=>n.props?.accessibilityLabel==='Check for updates').props.onPress();await settle();
    const [kind,message]={ 'up-to-date':['success','You\'re up to date'],'no-releases':['info','No installable release is available yet'],error:['error','failed:offline'],update:['success','New version 1.1.0 is available.']}[status];
    assert.ok(hasAlert(h,kind,message));
  }
  console.log(`Alert and navigation checks passed: SDK tab redirects, existing/new month navigation, ${modalCount} native modal hosts, safe top placement, 1-second timing, accessibility, dialog errors, savings add/edit/delete/year-close, expense saves/paid/recurring, fixed expense and loan/card positions across payment toggles, budget edits, repayment save/delete, backup save/cancel/failure/import, and update-check outcomes.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
