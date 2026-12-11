const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const icons = {
  overview:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  market:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 9h4v6H7zM15 9h2m-2 4h2M8 2v3m8-3v3M8 19v3m8-3v3"/>',
  demand:'<path d="M4 20V9m5 11V4m6 16v-7m5 7V7M2 20h20"/>',
  coverage:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="m9 12 2 2 4-4"/>',
  cost:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h2m4 0h2m-8 4h2m4 0h2M8 18h2m4 0h2"/>',
  budget:'<path d="M3 7h17v13H3a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2h14v3"/><path d="M16 12h6v5h-6a2.5 2.5 0 0 1 0-5Z"/><path d="M17 14.5h.1"/>',
  code:'<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14-5L3 9m0-6v6h6M4 13a8 8 0 0 0 14 5l3-3m0 6v-6h-6"/>',
  play:'<path d="m9 5 10 7-10 7V5Z"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.2"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  export:'<path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5"/>',
  arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  people:'<path d="M16 21v-3a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v3m20 0v-3a4 4 0 0 0-3-3.9M15 3.1a4 4 0 0 1 0 7.8"/><circle cx="9" cy="7" r="4"/>',
  layers:'<path d="m12 3 10 5-10 5L2 8l10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
  alert:'<path d="M10 4a2.3 2.3 0 0 1 4 0l8 14a2 2 0 0 1-2 3H4a2 2 0 0 1-2-3l8-14Z"/><path d="M12 9v4m0 4v.1"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] ?? icons.info}</svg>`;
$$('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
const number = (value, maximumFractionDigits = 0) => value === null || value === undefined ? '—' : Number.isFinite(Number(value)) ? new Intl.NumberFormat('en-US', {maximumFractionDigits:typeof maximumFractionDigits === 'number' ? maximumFractionDigits : 0}).format(Number(value)) : escape(value);
const compact = value => new Intl.NumberFormat('en-US', {notation:'compact', maximumFractionDigits:1}).format(Number(value) || 0);
const money = (value, digits = 2, currency = 'USD') => value === null || value === undefined ? '<span class="cell-null">Not priced</span>' : `${currency === 'USD' ? '$' : escape(currency) + ' '}${number(value, digits)}`;
const date = (value, withTime = false) => !value || Number.isNaN(Date.parse(value)) ? 'Unknown' : new Intl.DateTimeFormat('en-US', {month:'short',day:'numeric',year:'numeric',...(withTime ? {hour:'2-digit',minute:'2-digit',timeZoneName:'short'} : {}),timeZone:'UTC'}).format(new Date(value));
const sum = (rows, key) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);
const nullText = value => value === null || value === undefined || value === '' ? '<span class="cell-null">Unknown</span>' : escape(value);
const percent = value => value === null || value === undefined ? '<span class="cell-null">Not available</span>' : `${number(value, 2)}%`;
const availability = value => value === true ? '<span class="pill good dot">Available</span>' : value === false ? '<span class="pill neutral dot">Unavailable</span>' : '<span class="pill warn dot">Unknown</span>';
const bool = value => value === true ? '<span class="pill good">Yes</span>' : value === false ? '<span class="pill neutral">No</span>' : '<span class="cell-null">Unknown</span>';
const tags = value => !value?.length ? '<span class="cell-null">None</span>' : `<div class="tag-list">${value.map(x => `<span class="pill neutral">${escape(x)}</span>`).join('')}</div>`;
const coverage = value => value === null ? '<span class="cell-null">Not available</span>' : `<div class="coverage-cell"><span class="coverage-track"><span style="width:${Math.min(100, Math.max(0, Number(value) || 0))}%"></span></span><span>${percent(value)}</span></div>`;
const shortId = value => `<span class="cell-mono" title="${escape(value)}">${escape(String(value).length > 24 ? String(value).slice(0,21) + '…' : value)}</span>`;
const field = (key, label, options = {}) => ({key,label,...options});
const col = (key, label, format) => ({key,label,format});
const orgFilter = [field('organization_id', 'Organization ID', {placeholder:'All organizations',className:'grow'})];
const views = {
  rentals:{group:'market',title:'Find the right compute.',subtitle:'Explore saved GPU rental offers, compare quotes, and inspect their history.',label:'Rental offers',id:'01',endpoint:'/api/rentals',icon:'market',methods:['Latest revision','Latest observation','Bound filters'],explanation:'Select the newest revision of every source offer and its latest saved observation. Filters apply to GPU label, provider, availability, currency, and the per-GPU hourly quote.',note:'Prices are per GPU-hour. Each offer uses its latest stored observation, so dates can differ. Saved availability is not a live stock guarantee. Unmapped GPU labels remain visible.',filters:[field('gpu','GPU model',{placeholder:'Search GPU names',className:'grow'}),field('provider','Provider',{placeholder:'All providers'}),field('available','Availability',{options:[['','All states'],['true','Available'],['false','Unavailable'],['unknown','Unknown']]}),field('currency','Currency',{options:[['','All currencies'],['USD','USD'],['EUR','EUR'],['GBP','GBP']]}),field('max_price','Max price / GPU-hour',{type:'number',step:'0.000001',min:'0',placeholder:'No maximum'})],columns:[col('gpu','GPU / provider',(v,r)=>`<span class="cell-main">${escape(v)}</span><span class="cell-sub">${escape(r.provider)}</span>`),col('gpu_count','GPUs',v=>number(v)),col('price_per_gpu_hour','Price / GPU-hour',(v,r)=>`<span class="cell-number">${money(v,4,r.currency ?? '')}</span>`),col('price_per_config_hour','Config / hour',(v,r)=>money(v,4,r.currency ?? '')),col('reported_available','Saved availability',availability),col('region','Region',nullText),col('rental_mode','Mode',nullText),col('observed_at','Observed',v=>date(v))]},
  gpus:{group:'market',title:'Explore the GPU catalog.',subtitle:'Reviewed hardware identities connect the rental market to workload demand.',label:'GPU catalog',id:'02',endpoint:'/api/gpus',icon:'market',methods:['GPU identity','Aggregate listings','Latest quotes'],explanation:'Aggregate current offer revisions and their latest quotes by reviewed GPU identity. Unmapped native labels appear in Rental offers rather than being matched by guesswork.',note:'Lowest recorded USD prices include unavailable offers. A catalog entry is a reviewed exact hardware identity, not a count of every label in the source.',filters:[field('name','GPU name',{placeholder:'Search reviewed models',className:'grow'}),field('min_vram_gb','Minimum VRAM (GB)',{type:'number',min:'0',step:'0.01',placeholder:'Any memory'})],columns:[col('name','Reviewed GPU',v=>`<span class="cell-main">${escape(v)}</span>`),col('vram_gb','VRAM',v=>v === null ? nullText(v) : `${number(v,2)} GB`),col('listing_count','Listings',number),col('provider_count','Providers',number),col('lowest_recorded_usd_per_gpu_hour','Lowest saved USD / GPU-hour',v=>money(v,4)),col('last_observed_at','Latest observation',v=>date(v))]},
  providers:{group:'market',title:'See the market at a glance.',subtitle:'Compare listing volume, saved availability, and recorded prices by marketplace.',label:'Providers',id:'03',endpoint:'/api/providers',icon:'people',methods:['COUNT FILTER','Distinct models','Latest quotes'],explanation:'Group latest listing revisions by provider. Count available, unavailable, and unknown stock separately, and report the lowest stored USD quote regardless of stock.',note:'Lium is one marketplace provider. Individual node operators are not separate providers in this data model.',filters:[field('name','Provider name',{placeholder:'Search providers',className:'grow'})],columns:[col('name','Provider',v=>`<span class="cell-main">${escape(v)}</span>`),col('listing_count','Listings',number),col('matched_gpu_models','Reviewed GPU models',number),col('reported_available_offers','Available',number),col('reported_unavailable_offers','Unavailable',number),col('availability_unknown_offers','Unknown',number),col('lowest_recorded_usd_per_gpu_hour','Lowest saved USD / GPU-hour',v=>money(v,4)),col('last_observed_at','Latest observation',v=>date(v))]},
  history:{group:'market',title:'Follow an offer over time.',subtitle:'Inspect captured quotes and price changes for one exact offer revision.',label:'Offer history',id:'04',endpoint:null,icon:'clock',methods:['LAG window','Revision identity','Date filters'],explanation:'Use LAG to compare each saved quote with the previous observation for the same offer revision. Date filters apply after the window calculation, preserving a previous quote outside the selected range.',note:'One offer ID represents one configuration revision. A single capture has no previous price; no trend or percentage change is inferred.',filters:[field('offer_id','Offer revision ID',{placeholder:'Choose a rental offer',required:true,pattern:'[1-9][0-9]*'}),field('since','From (your local time)',{type:'datetime-local'}),field('until','Until (your local time)',{type:'datetime-local'})],columns:[col('observed_at','Observed (UTC)',v=>date(v,true)),col('price_per_gpu_hour','Price / GPU-hour',(v,r)=>money(v,4,r.currency ?? '')),col('price_change_pct','Change',v=>v === null ? '<span class="cell-null">No comparable prior quote</span>' : percent(v)),col('reported_available','Saved availability',availability),col('revision','Revision',number),col('source_updated_at','Source update (UTC)',v=>date(v,true))]},
  workloads:{group:'demand',title:'Understand workload demand.',subtitle:'Explore the GPUs, priorities, and durations behind the workload trace.',label:'GPU workload summary',id:'05',endpoint:'/api/workloads/summary',icon:'demand',methods:['GROUP BY','P95 percentile','GPU-hour aggregation'],explanation:'Group workload jobs by native GPU label, reviewed exact mapping, and trace priority. Compute job counts, mean and 95th-percentile duration, and requested GPU-hours.',note:'Scenario GPU-hours = gpu_request × duration_seconds ÷ 3,600. gpu_request is treated as the whole-job request; worker_count is not multiplied. Trace “Spot” is a priority label, not a rental mode.',filters:[field('native_gpu_name','Native GPU label',{placeholder:'Search workload GPU names',className:'grow'}),field('trace_priority','Trace priority',{options:[['','All priorities'],['HP','HP'],['Spot','Spot']]})],columns:[col('native_gpu_name','Native GPU / exact mapping',(v,r)=>`<span class="cell-main">${escape(v)}</span><span class="cell-sub">${r.exact_gpu_model ? escape(r.exact_gpu_model) : 'No reviewed exact mapping'}</span>`),col('trace_priority','Priority',v=>`<span class="pill ${v === 'HP' ? 'dark' : 'neutral'}">${escape(v)}</span>`),col('jobs','Jobs',number),col('organizations','Organizations',number),col('mean_requested_gpus','Mean GPUs',v=>number(v,2)),col('mean_duration_hours','Mean duration (h)',v=>number(v,2)),col('p95_duration_hours','P95 duration (h)',v=>number(v,2)),col('scenario_requested_gpu_hours','Scenario GPU-hours',v=>number(v,1))]},
  organizations:{group:'demand',title:'Put demand in context.',subtitle:'Compare organizations by workload volume, priority mix, and GPU-hours.',label:'Organization demand',id:'06',endpoint:'/api/organizations/demand',icon:'people',methods:['COUNT FILTER','COUNT DISTINCT','Relative trace times'],explanation:'Aggregate jobs by organization to compare high-priority and Spot-priority counts, requested hardware types, mean workers, and scenario GPU-hours. Submit times remain relative trace seconds.',note:'Organization IDs are source identifiers. Submit times are relative trace seconds, not calendar dates. Trace priority is independent of rental pricing mode.',filters:orgFilter,columns:[col('organization_id','Organization',shortId),col('jobs','Jobs',number),col('hp_jobs','HP jobs',number),col('spot_priority_jobs','Spot-priority jobs',number),col('native_gpu_types','GPU types',number),col('scenario_requested_gpu_hours','Scenario GPU-hours',v=>number(v,1)),col('mean_workers','Mean workers',v=>number(v,2))]},
  coverage:{group:'coverage',title:'Find the coverage gaps.',subtitle:'See how much workload demand has a reviewed, available rental quote.',label:'Organization market coverage',id:'07',endpoint:'/api/organizations/market-coverage',icon:'coverage',methods:['CTEs','Aggregate before join','LEFT JOIN','Exact GPU mapping'],explanation:'Aggregate demand by organization and native GPU before joining to eligible market quotes. This avoids multiplying workload counts when several offers match. Preserve uncovered demand with a left join.',note:'An eligible match requires exact hardware, a USD price, and reported availability in the source’s latest saved capture. Coverage does not establish sufficient GPU quantity or live availability.',filters:orgFilter,columns:[col('organization_id','Organization',shortId),col('total_jobs','Total jobs',number),col('matched_jobs','Matched jobs',number),col('matched_job_pct','Job coverage',coverage),col('matched_gpu_hour_pct','GPU-hour coverage',coverage),col('all_requested_types_have_a_quote','Every type quoted',bool),col('unmapped_native_gpu_types','Unmapped GPU labels',tags),col('mapped_types_without_available_usd_quotes','Mapped, without eligible quote',tags)]},
  exposure:{group:'cost',title:'Explore the cost of demand.',subtitle:'Compare low, median, and high quote scenarios for the workloads with a price.',label:'Price exposure',id:'08',endpoint:'/api/organizations/price-exposure',icon:'cost',methods:['Percentile aggregates','ROW_NUMBER','Window counts','LEFT JOIN'],explanation:'Price each mapped job at the lowest, median, and highest eligible GPU-hour quote. Rank priced jobs per organization to measure spending concentration in the top 10%, while preserving unpriced jobs in the totals.',note:'These are cost scenarios using the latest saved available quotes, not historical bills. Null cost means no eligible price; it never means free compute. Minimum billing, capacity limits, and retries are not modeled.',filters:orgFilter,columns:[col('organization_id','Organization',shortId),col('total_jobs','Total jobs',number),col('priced_jobs','Priced jobs',number),col('priced_job_pct','Priced coverage',coverage),col('lowest_quote_scenario_usd','Low quote scenario',v=>money(v)),col('median_quote_scenario_usd','Median quote scenario',v=>money(v)),col('highest_quote_scenario_usd','High quote scenario',v=>money(v)),col('top_10_pct_jobs_share_of_scenario_spend_pct','Top 10% spend share',percent)]},
  spot:{group:'cost',title:'Compare pricing modes fairly.',subtitle:'Evaluate spot and on-demand quotes on the same matched workload subset.',label:'Spot vs. on-demand',id:'09',endpoint:'/api/organizations/spot-comparison',icon:'cost',methods:['Conditional rates','Comparable subset','Coverage gaps'],explanation:'Find the cheapest available USD spot and on-demand quote for each exactly mapped GPU. Compute both cost scenarios on the same subset of jobs with both modes, and expose mode-specific coverage gaps.',note:'A trace job labeled “Spot” is not evidence of spot rental pricing. Missing rental modes remain visible. Interruption and retry risk are outside this cost comparison.',filters:orgFilter,columns:[col('organization_id','Organization',shortId),col('total_jobs','Total jobs',number),col('comparable_jobs','Comparable jobs',number),col('comparable_job_pct','Comparable coverage',coverage),col('comparable_spot_scenario_usd','Spot scenario',v=>money(v)),col('comparable_on_demand_scenario_usd','On-demand scenario',v=>money(v)),col('spot_savings_pct','Spot savings',percent),col('types_missing_a_comparable_mode','Types missing a mode',tags)]},
  budget:{group:'budget',title:'Give every dollar a plan.',subtitle:'Explore a deterministic job shortlist under total and organization spending limits.',label:'Budget allocation scenario',id:'10',endpoint:'/api/budget-allocation',icon:'budget',methods:['WITH RECURSIVE','ROW_NUMBER','JSONB state','Round-robin order'],explanation:'Prioritize HP jobs, then relative submit time and job ID within each organization. Visit organizations round-robin, retaining running total and organization spending in a recursive CTE. Skipped candidates consume no budget.',note:'This is a greedy cost-only scenario, not an optimal scheduler or GPU reservation. Only jobs with an exact, available USD quote in the latest saved capture are eligible.',filters:[field('budget_usd','Total budget (USD)',{type:'number',min:'0',step:'0.01',value:'1000',required:true}),field('organization_budget_fraction','Organization share cap (0–1)',{type:'number',min:'0',max:'1',step:'0.01',value:'0.25',required:true}),field('candidate_limit','Candidates to consider',{type:'number',min:'1',max:'10000',step:'1',value:'500',required:true})],columns:[col('position','Order',number),col('job_id','Job ID',shortId),col('organization_id','Organization',shortId),col('gpu_model','GPU',nullText),col('scenario_cost_usd','Job scenario',v=>money(v)),col('decision','Decision',v=>`<span class="pill ${v === 'selected' ? 'good' : 'warn'}">${escape({selected:'Selected',total_budget:'Total budget',organization_cap:'Organization cap'}[v] ?? v)}</span>`),col('cumulative_selected_cost_usd','Cumulative selected',v=>money(v)),col('remaining_budget_usd','Remaining budget',v=>money(v))]},
};
const groups = {market:['rentals','gpus','providers','history'],demand:['workloads','organizations'],cost:['exposure','spot']};
const quoteScopeField = field('quote_scope','Quote scope',{options:[['available','Available quotes'],['recorded','Recorded prices (cost scenario)']],value:'available',className:'grow'});
for (const key of ['coverage','exposure','spot','budget']) views[key].filters = [quoteScopeField,...views[key].filters];
const recordedNotes = {
  '07':'Coverage here means an exact hardware match to a priced USD quote in the latest saved capture. It does not require reported availability.',
  '08':'Scenario costs use the latest saved quotes, not historical bills. Null cost means no eligible price; it never means free compute. Minimum billing, capacity limits, and retries are not modeled.',
  '09':'Both rental modes must quote the same exact GPU. A trace job labeled “Spot” is not evidence of spot rental pricing. Interruption and retry risk are not modeled.',
  '10':'This is a greedy cost-only scenario, not an optimal scheduler or GPU reservation. Candidates need an exact hardware match to a recorded USD quote in the latest saved capture.',
};
function activeNote(config, filters = state.filters[state.view] ?? {}) { return filters.quote_scope === 'recorded' ? recordedNotes[config.id] ?? config.note : config.note; }
const tabLabels = {rentals:'Offers',gpus:'GPU catalog',providers:'Providers',history:'Price history',workloads:'GPU summary',organizations:'Organizations',exposure:'Price exposure',spot:'Spot comparison'};
const groupLabels = {overview:'Overview',market:'Rental market',demand:'Workload demand',coverage:'Market coverage',cost:'Cost analysis',budget:'Budget planner'};
const state = {view:'overview', filters:{}, pages:{}, rows:[], result:null, version:0, controller:null, overview:null, lastRequest:null, toastTimer:null};
let toastTimeout;
function toast(message) { $('#toast').textContent = message; $('#toast').hidden = false; clearTimeout(toastTimeout); toastTimeout = setTimeout(() => { $('#toast').hidden = true; }, 3500); }
function showDialog(title, content, eyebrow = 'COMPUTESCOPE') { $('#dialog-title').textContent = title; $('#dialog-content').innerHTML = content; $('#dialog-eyebrow').textContent = eyebrow; $('#detail-dialog').showModal(); }
function loading(label = 'Querying your data…') { return `<div class="loading-area"><span class="spinner" aria-hidden="true"></span><span>${escape(label)}</span></div>`; }
function errorMarkup(error) {
  const invalid = error.status === 400;
  const title = invalid ? 'Check the filter values.' : error.status === 503 ? 'The database is unavailable.' : error.status === 504 ? 'That query took too long.' : error.code === 'NETWORK_ERROR' ? 'The server could not be reached.' : 'We couldn’t load this view.';
  const hint = invalid ? 'Update the fields above, then apply them again. Your entries are preserved.' : error.status === 503 ? 'Check the local server’s database connection, then try again. Your filters are preserved.' : error.status === 504 ? 'Narrow the filters or consider fewer budget candidates, then try again. Your filters are preserved.' : error.code === 'NETWORK_ERROR' ? 'Make sure ComputeScope is running, then try again. Your filters are preserved.' : 'The request did not return usable data. Your filters are preserved.';
  return `<div class="panel"><div class="empty-state error-state" role="alert"><div class="empty-icon">${icon('alert')}</div><h3>${title}</h3><p>${escape(error.message)} ${hint}</p><button class="button button-primary" id="${invalid?'review-filters':'retry-button'}">${icon(invalid?'search':'refresh')}${invalid?'Review filters':'Try again'}</button></div></div>`;
}
function setHealth(connected) {
  const status = $('#health-status');
  status.className = `health-status ${connected?'ok':'failed'}`;
  status.innerHTML = `<i></i>${connected?'Database connected':'Connection unavailable'}`;
}
async function api(path, params = {}, {force = false, signal} = {}) {
  const url = new URL(path, location.origin);
  Object.entries(params).forEach(([key,value]) => { if(value !== '' && value !== null && value !== undefined) url.searchParams.set(key,String(value)); });
  const started = performance.now();
  let response;
  try { response = await fetch(url, {signal, headers:force ? {'Cache-Control':'no-cache'} : {}}); }
  catch(error) {
    if(error.name === 'AbortError') throw error;
    setHealth(false);
    throw Object.assign(new Error('The local API connection failed.'), {code:'NETWORK_ERROR'});
  }
  let body;
  try { body = await response.json(); } catch { throw Object.assign(new Error('The API returned an unexpected response. Start ComputeScope with npm start and open its local URL.'), {status:response.status}); }
  if (!response.ok) {
    if(response.status === 503) setHealth(false);
    throw Object.assign(new Error(body.error?.message ?? `Request failed (${response.status}).`), {status:response.status});
  }
  if (path !== '/api/health' && !Array.isArray(body.data)) throw new Error('The API response is missing its data rows.');
  return {...body, elapsed:performance.now()-started, url:url.pathname + url.search, cache:response.headers.get('X-Cache'), serverTiming:response.headers.get('Server-Timing'), cacheAge:response.headers.get('X-Cache-Age-Ms')};
}
async function checkHealth() {
  try { await api('/api/health'); setHealth(true); }
  catch { setHealth(false); }
}
function route() { const key = location.hash.slice(1).split('?')[0]; return views[key] || key === 'overview' ? key || 'overview' : 'overview'; }
function setSidebar(open) {
  const sidebar=$('#sidebar'), button=$('#menu-button');
  sidebar.classList.toggle('open',open); button.setAttribute('aria-expanded',String(open));
  button.setAttribute('aria-label',open?'Close navigation':'Open navigation');
  sidebar.inert=innerWidth<=760&&!open;
  if(sidebar.inert) sidebar.setAttribute('aria-hidden','true'); else sidebar.removeAttribute('aria-hidden');
}
function setupHeader(key) {
  const config = views[key];
  const group = config?.group ?? 'overview';
  $$('.main-nav a').forEach(a => { const active = a.dataset.nav === group; a.classList.toggle('active',active); if(active) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current'); });
  $('#breadcrumb-title').textContent = groupLabels[group];
  $('#eyebrow').textContent = config ? `QUERY ${config.id} · ${groupLabels[group].toUpperCase()}` : 'COMPUTE, IN PERSPECTIVE';
  $('#page-title').textContent = config?.title ?? 'Understand your GPU footprint.';
  $('#page-subtitle').textContent = key === 'coverage' && state.filters.coverage?.quote_scope === 'recorded' ? 'See how much demand maps to a saved USD quote, with availability explicitly ignored.' : config?.subtitle ?? 'A clear view of rental supply, workload demand, and the gap between them.';
  $('#query-info').hidden = !config;
  const tabs = $('#tabs');
  tabs.hidden = !groups[group];
  tabs.innerHTML = groups[group]?.map(view => `<a href="#${view}" class="${key === view ? 'active' : ''}" ${key === view ? 'aria-current="page"' : ''}>${tabLabels[view]}<span class="tab-query">${views[view].id}</span></a>`).join('') ?? '';
  setSidebar(false);
  document.title = `${config?.label ?? 'Overview'} · ComputeScope`;
}
function metric(label,value,sub,iconName,highlight = false) { return `<article class="metric ${highlight ? 'highlight' : ''}"><div class="metric-top"><span>${escape(label)}</span><span class="metric-icon">${icon(iconName)}</span></div><div class="metric-value">${value}</div><div class="metric-sub">${escape(sub)}</div></article>`; }
function snapshotText(rows) { const values=rows.map(r=>r.last_observed_at ?? r.observed_at).filter(Boolean).sort(); return values.at(-1); }
function updateCapture(timestamp) { if(timestamp && (!state.captureTime || Date.parse(timestamp) > Date.parse(state.captureTime))) { state.captureTime=timestamp; $('#capture-footer').textContent = `Latest saved market observation · ${date(timestamp)}`; } }
async function render(force = false) {
  state.controller?.abort(); state.controller = new AbortController(); const signal = state.controller.signal;
  const version = ++state.version; const key = route(); state.view = key; state.rows = []; state.result = null;
  setupHeader(key); $('#view').setAttribute('aria-busy','true');
  if (key === 'overview') {
    $('#view').innerHTML = `<div class="metrics">${Array.from({length:4},()=>'<div class="metric"><div class="skeleton short"></div><div class="skeleton large"></div><div class="skeleton short"></div></div>').join('')}</div><div class="panel">${loading('Connecting workload demand to the rental market…')}</div>`;
    try {
      const [providers,workloads,organizations,gpus] = await Promise.all(['/api/providers','/api/workloads/summary','/api/organizations/demand','/api/gpus'].map(path=>api(path,{limit:1000},{force,signal})));
      if(version !== state.version) return;
      state.overview = {providers,workloads,organizations,gpus}; renderOverview(state.overview); updateCapture(snapshotText(providers.data));
    } catch(error) { if(error.name !== 'AbortError' && version === state.version) { $('#view').innerHTML = errorMarkup(error); bindRetry(); } }
  } else {
    const config = views[key];
    // Coverage is ordered by gaps first. Show the current 84 organizations
    // together so the first page does not conceal every successful match.
    const page = state.pages[key] ??= {limit:key==='coverage'?100:25,offset:0};
    const filters = state.filters[key] ??= Object.fromEntries(config.filters.filter(f=>f.value !== undefined).map(f=>[f.key,f.value]));
    const recorded = filters.quote_scope === 'recorded';
    $('#view').innerHTML = renderFilters(config,filters) + `<div class="view-note ${recorded?'caution':''}">${icon('info')}<span>${recorded?'<strong>Uses recorded prices regardless of availability. Cost scenario; does not establish rentable capacity.</strong> ':''}${escape(activeNote(config,filters))}</span></div><div id="feature-summary"></div><div id="results">${loading()}</div>`;
    bindFilters(config);
    if(key === 'history' && !filters.offer_id) {
      $('#results').innerHTML = `<div class="panel"><div class="empty-state"><div class="empty-icon">${icon('clock')}</div><h3>Every quote has a story.</h3><p>Choose “History” on a rental offer, or enter an offer revision ID above to inspect its saved observations.</p><a class="button button-primary" href="#rentals">Explore rental offers ${icon('arrow')}</a></div></div>`;
      $('#view').setAttribute('aria-busy','false'); return;
    }
    try {
      const params = {...filters,...page}; let endpoint=config.endpoint;
      if(key === 'history') { endpoint=`/api/offers/${encodeURIComponent(params.offer_id)}/history`; delete params.offer_id; ['since','until'].forEach(name=>{ if(params[name]) params[name]=new Date(params[name]).toISOString(); }); }
      const result = await api(endpoint,params,{force,signal});
      if(version !== state.version) return;
      state.rows=result.data; state.result=result; state.lastRequest=result;
      $('#results').innerHTML = renderResults(config,result);
      $('#feature-summary').innerHTML = renderFeatureSummary(config,result,filters);
      bindResults();
      if(['rentals','gpus','providers','history'].includes(key)) updateCapture(snapshotText(result.data));
    } catch(error) { if(error.name !== 'AbortError' && version === state.version) { $('#results').innerHTML = errorMarkup(error); bindRetry(); } }
  }
  if(version === state.version) $('#view').setAttribute('aria-busy','false');
}
function renderOverview({providers,workloads,organizations,gpus}) {
  const p=providers.data,w=workloads.data,o=organizations.data,g=gpus.data;
  const listings=sum(p,'listing_count'),available=sum(p,'reported_available_offers'),unavailable=sum(p,'reported_unavailable_offers'),unknown=sum(p,'availability_unknown_offers');
  const jobs=sum(w,'jobs'),hours=sum(w,'scenario_requested_gpu_hours'),gpuCounts=new Map();
  w.forEach(row=>gpuCounts.set(row.native_gpu_name,(gpuCounts.get(row.native_gpu_name)??0)+Number(row.scenario_requested_gpu_hours)));
  const demand=[...gpuCounts].sort((a,b)=>b[1]-a[1]); const max=Math.max(...demand.map(x=>x[1]),1);
  const availableAngle=listings ? available/listings*360 : 0, unavailableAngle=listings ? (available+unavailable)/listings*360 : 0;
  const capture=snapshotText(p),totalElapsed=Math.max(providers.elapsed,workloads.elapsed,organizations.elapsed,gpus.elapsed);
  const topOrgs=o.slice(0,4);
  $('#view').innerHTML = `<div class="metrics">${metric('Workload jobs',number(jobs),'Imported workload trace','layers')}${metric('Scenario GPU-hours',compact(hours),'Whole-job request assumption','demand',true)}${metric('Rental listings',number(listings),`${number(p.length)} marketplace${p.length===1?'':'s'} · latest offer revisions`,'market')}${metric('Organizations',number(o.length),'Distinct trace organizations','people')}</div>
  <div class="dashboard-grid"><section class="panel"><div class="panel-header"><div><h2>Where compute demand lives</h2><p>Scenario GPU-hours by native workload GPU label</p></div><span class="mini-pill">${number(demand.length)} GPU types</span></div>${demand.length ? `<div class="chart-bars" role="img" aria-label="GPU-hour demand: ${escape(demand.map(([label,value])=>`${label}: ${number(value)} GPU-hours`).join('; '))}">${demand.slice(0,8).map(([label,value])=>`<div class="chart-row"><span class="bar-label" title="${escape(label)}">${escape(label)}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.max(.7,value/max*100)}%;display:block"></span></span><span class="bar-value">${compact(value)}</span></div>`).join('')}</div><div class="chart-axis"><span>0</span><span>${compact(max/2)}</span><span>${compact(max)} GPU-h</span></div>` : `<div class="empty-state"><p>No workload rows have been imported.</p></div>`}<div class="panel-bottom"><span>HP and Spot trace priorities combined</span><a class="panel-link" href="#workloads">Explore demand ↗</a></div></section>
  <section class="panel"><div class="panel-header"><div><h2>A snapshot of supply</h2><p>Reported availability across stored listings</p></div><span class="mini-pill">Saved data</span></div><div class="supply-body"><div class="donut" style="background:conic-gradient(#678953 0deg ${availableAngle}deg,#dce5c9 ${availableAngle}deg ${unavailableAngle}deg,#d5b780 ${unavailableAngle}deg 360deg)" role="img" aria-label="${available} available, ${unavailable} unavailable, ${unknown} unknown"><div class="donut-center"><span class="donut-value">${number(available)}</span><span class="donut-caption">reported available</span></div></div><div class="legend"><div class="legend-row"><span class="legend-dot" style="background:#678953"></span>Available<strong>${number(available)}</strong></div><div class="legend-row"><span class="legend-dot" style="background:#dce5c9"></span>Unavailable<strong>${number(unavailable)}</strong></div><div class="legend-row"><span class="legend-dot" style="background:#d5b780"></span>Unknown<strong>${number(unknown)}</strong></div></div></div><div class="snapshot-strip">${icon('clock')}<span>${capture ? `Latest stored observation: <strong>${escape(date(capture))}</strong>. ` : ''}Each offer uses its latest stored quote; dates can differ. This is not a live stock check.</span></div><div class="panel-bottom"><span>${g.length} reviewed GPU identit${g.length===1?'y':'ies'}</span><a class="panel-link" href="#rentals">Browse rentals ↗</a></div></section></div>
  <section class="panel"><div class="panel-header"><div><h2>The largest compute footprints</h2><p>Organizations ranked by scenario requested GPU-hours</p></div><a class="panel-link" href="#organizations">All organizations ↗</a></div><div class="table-scroll"><table><thead><tr><th>Organization</th><th>Jobs</th><th>GPU types</th><th>HP jobs</th><th>Spot-priority jobs</th><th>Scenario GPU-hours</th></tr></thead><tbody>${topOrgs.map(row=>`<tr><td class="cell-main">${shortId(row.organization_id)}</td><td>${number(row.jobs)}</td><td>${number(row.native_gpu_types)}</td><td>${number(row.hp_jobs)}</td><td>${number(row.spot_priority_jobs)}</td><td class="cell-number">${number(row.scenario_requested_gpu_hours,1)}</td></tr>`).join('') || '<tr><td colspan="6">No organization demand is available.</td></tr>'}</tbody></table></div></section>
  <div class="workflow-grid"><a class="workflow-card" href="#coverage"><div class="workflow-top">${icon('coverage')}<span class="workflow-number">01 / CONNECT</span><span>↗</span></div><h3>How much demand is covered?</h3><p>Find exact matches and make the gaps visible.</p></a><a class="workflow-card" href="#exposure"><div class="workflow-top">${icon('cost')}<span class="workflow-number">02 / COMPARE</span><span>↗</span></div><h3>What could those jobs cost?</h3><p>Compare eligible quotes without hiding unpriced jobs.</p></a><a class="workflow-card" href="#budget"><div class="workflow-top">${icon('budget')}<span class="workflow-number">03 / PLAN</span><span>↗</span></div><h3>What fits in the budget?</h3><p>Explore a fair-order shortlist with spending caps.</p></a></div>
  <div class="view-note">${icon('info')}<span><strong>Two datasets. One careful comparison.</strong> Alibaba traces describe workload demand; Lium captures describe rental supply. Only reviewed exact hardware mappings connect them. Overview loaded in ${number(totalElapsed,0)} ms; totals reflect the returned aggregate rows${[p,w,o,g].some(rows=>rows.length===1000)?' (a 1,000-row API limit was reached)':''}.</span></div>`;
}
function renderFilters(config, values) {
  return `<form id="filter-form" class="filters">${config.filters.map(f=>`<div class="field ${f.className ?? ''}"><label for="field-${f.key}">${escape(f.label)}</label>${f.options ? `<select id="field-${f.key}" name="${f.key}">${f.options.map(([value,label])=>`<option value="${escape(value)}" ${String(values[f.key]??'')===value?'selected':''}>${escape(label)}</option>`).join('')}</select>` : `<input id="field-${f.key}" name="${f.key}" type="${f.type??'text'}" value="${escape(values[f.key]??'')}" placeholder="${escape(f.placeholder??'')}" ${f.required?'required':''} ${f.min!==undefined?`min="${f.min}"`:''} ${f.max!==undefined?`max="${f.max}"`:''} ${f.step?`step="${f.step}"`:''} ${f.pattern?`pattern="${f.pattern}"`:''} ${!f.type?'maxlength="100"':''}>`}</div>`).join('')}<div class="filter-actions"><button type="button" class="button button-quiet" id="reset-filters">Reset</button><button type="submit" class="button button-primary">${icon(config.id==='10'?'play':'search')}${config.id==='10'?'Run scenario':config.id==='04'?'Load history':'Apply filters'}</button></div></form>`;
}
function bindFilters(config) {
  $('#filter-form').addEventListener('submit',event=>{
    event.preventDefault(); const values=Object.fromEntries(new FormData(event.currentTarget));
    if(config.id==='01' && values.max_price && !values.currency) { values.currency='USD'; toast('USD selected for the maximum-price filter.'); }
    if(config.id==='04' && values.since && values.until && new Date(values.since)>new Date(values.until)) { toast('The start time must be before the end time.'); return; }
    state.filters[state.view]=values; state.pages[state.view].offset=0; render();
  });
  $('#reset-filters').addEventListener('click',()=>{ delete state.filters[state.view]; state.pages[state.view].offset=0; render(); });
}
function requestTiming(result) { const cache=result.cache==='HIT'?' · cached':''; return `<span class="request-time" title="Browser-measured request including network and JSON parsing. ${escape(result.serverTiming??'')} ${result.cache ? 'Server cache: '+escape(result.cache)+'.':''}">${icon('clock')}${number(result.elapsed,1)} ms${cache}</span>`; }
function renderResults(config, result) {
  const {data,meta}=result; const offset=meta.offset,limit=meta.limit;
  const recorded=state.filters[state.view]?.quote_scope==='recorded';
  const emptyText=config.id==='10'?`No workload jobs have an eligible exact-hardware, ${recorded?'recorded':'available'} USD quote in the latest stored capture. Changing the budget cannot create a missing market match. ${recorded?'Review Market coverage to see the gaps.':'You can explore a cost-only scenario using recorded prices, with availability explicitly ignored.'}`:config.id==='04'?'No saved observations match this offer revision and date range. Choose an ID from Rental offers or widen the dates.':'No rows match these filters. Try clearing a filter, or check whether the database has been populated.';
  const emptyTitle=config.id==='10'?'No eligible candidates to allocate.':config.id==='04'?'No observations in this range.':'No matching rows.';
  const table=data.length ? `<div class="table-scroll" tabindex="0" aria-label="${escape(config.label)} results; scroll horizontally for more columns"><table><thead><tr>${config.columns.map(c=>`<th scope="col">${escape(c.label)}</th>`).join('')}<th scope="col">Actions</th></tr></thead><tbody>${data.map((row,index)=>`<tr>${config.columns.map(c=>`<td>${c.format ? c.format(row[c.key],row) : nullText(row[c.key])}</td>`).join('')}<td><div class="row-actions">${config.id==='01'?`<button class="row-link history-link" data-index="${index}">History ↗</button>`:''}<button class="row-link inspect-link" data-index="${index}" aria-label="Inspect row ${index+1}">Details</button></div></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty-state"><div class="empty-icon">${icon(config.icon)}</div><h3>${emptyTitle}</h3><p>${emptyText}</p>${config.id==='10'?`${recorded?'':'<button id="explore-recorded" class="button button-primary">Explore recorded prices</button> '}<a class="button button-light" href="#coverage">Review coverage ↗</a>`:''}</div>`;
  return `<section class="panel"><div class="results-header"><div class="results-heading"><h2>${escape(config.label)}</h2><span class="result-count">${number(data.length)} rows</span></div><div class="results-tools">${requestTiming(result)}<button class="button button-light button-small" id="export-csv" ${!data.length?'disabled':''}>${icon('export')}Export CSV</button></div></div>${table}<div class="table-footer"><span>${data.length ? `${number(offset+1)}–${number(offset+data.length)}` : '0'} rows shown · page ${Math.floor(offset/limit)+1}</span><div class="pagination"><label for="page-size" class="hint">Rows</label><select id="page-size">${[10,25,50,100,500,1000].map(n=>`<option value="${n}" ${n===limit?'selected':''}>${n}</option>`).join('')}</select><button id="previous-page" class="button button-light button-small" ${offset===0?'disabled':''}>← Previous</button><button id="next-page" class="button button-light button-small" ${data.length<limit||offset+limit>1000000?'disabled':''}>Next →</button></div></div></section>`;
}
function renderFeatureSummary(config,result,filters) {
  const rows=result.data;
  if(config.id==='04' && rows.length) {
    const last=rows.at(-1), priced=rows.filter(r=>r.price_per_gpu_hour!==null), uniqueCurrencies=new Set(priced.map(r=>r.currency));
    let chart='';
    if(priced.length===1) chart=`<section class="panel" style="margin-bottom:18px"><div class="history-single"><span class="single-dot"></span><strong>${escape(date(priced[0].observed_at,true))}</strong><span class="single-price">${money(priced[0].price_per_gpu_hour,4,priced[0].currency)}</span><span>One saved price / GPU-hour</span><p>A single observation is a point, not a trend. Additional captures will create a price history.</p></div></section>`;
    else if(priced.length>1 && uniqueCurrencies.size===1) {
      const times=priced.map(r=>Date.parse(r.observed_at)),prices=priced.map(r=>Number(r.price_per_gpu_hour)),minTime=Math.min(...times),maxTime=Math.max(...times),minPrice=Math.min(...prices),maxPrice=Math.max(...prices),range=maxPrice-minPrice||Math.max(maxPrice*.1,.1);
      const points=priced.map((r,i)=>({x:45+(times[i]-minTime)/(maxTime-minTime||1)*810,y:105-(prices[i]-minPrice)/range*75}));
      chart=`<section class="panel" style="margin-bottom:18px"><div class="panel-header"><div><h2>Captured price history</h2><p>${escape(priced[0].currency)} per GPU-hour · observations shown on this page</p></div><span class="mini-pill">${priced.length} priced observations</span></div><div class="history-chart"><svg viewBox="0 0 900 145" role="img" aria-label="${escape(priced.map(r=>date(r.observed_at)+': '+r.price_per_gpu_hour+' '+r.currency).join('; '))}"><path d="M45 20V115H855" stroke="#e0e8d3" fill="none"/><polyline points="${points.map(p=>`${p.x},${p.y}`).join(' ')}" fill="none" stroke="#779b56"/>${points.map((p,i)=>`<circle cx="${p.x}" cy="${p.y}" r="4" fill="#779b56" stroke="#fff"><title>${escape(priced[i].price_per_gpu_hour)} ${escape(priced[i].currency)}</title></circle>`).join('')}<text x="45" y="139" class="axis-text">${escape(date(priced[0].observed_at))}</text><text x="855" y="139" text-anchor="end" class="axis-text">${escape(date(priced.at(-1).observed_at))}</text><text x="32" y="30" text-anchor="end" class="axis-text">${number(maxPrice,2)}</text><text x="32" y="108" text-anchor="end" class="axis-text">${number(minPrice,2)}</text></svg></div></section>`;
    }
    return `<div class="history-summary"><span class="metric-icon">${icon('market')}</span><div><h2>${escape(last.gpu)}</h2><p>${escape(last.provider)} · Offer ${escape(last.offer_id)} · Revision ${escape(last.revision)} · ${number(last.gpu_count)} GPUs</p></div><div class="history-price">${money(last.price_per_gpu_hour,4,last.currency ?? '')}<small> / GPU-h</small></div></div>${chart}`;
  }
  if(config.id==='10') {
    const budget=Number(filters.budget_usd ?? 1000),fraction=Number(filters.organization_budget_fraction ?? .25),selected=rows.filter(r=>r.selected),last=rows.at(-1);
    return `<div class="budget-steps"><span><span class="step-number">1</span>Exact ${filters.quote_scope==='recorded'?'recorded':'available'} quotes</span><span class="step-arrow">→</span><span><span class="step-number">2</span>HP first within each organization</span><span class="step-arrow">→</span><span><span class="step-number">3</span>Round-robin budget checks</span></div><div class="budget-summary">${metric('Total budget',money(budget),'Configured scenario limit','budget')}${metric('Organization cap',money(budget*fraction),`${number(fraction*100,2)}% of the total budget`,'people')}${metric('Selected on this page',number(selected.length),rows.length ? `${moneyPlain(last.cumulative_selected_cost_usd)} cumulative through candidate ${last.position}` : 'No eligible candidates returned','check',true)}</div>`;
  }
  if(config.id==='07') return `<div class="metrics">${metric('Organizations shown',number(rows.length),'Current result page','people')}${metric('Jobs represented',number(sum(rows,'total_jobs')),'Across the displayed organizations','layers')}${metric('Matched jobs',number(sum(rows,'matched_jobs')),filters.quote_scope==='recorded'?'Exact saved USD quote; stock ignored':'Exact, available USD quote','coverage',true)}${metric('Fully covered',number(rows.filter(r=>r.all_requested_types_have_a_quote).length),'Every requested type has a quote','check')}</div>`;
  if(config.id==='08' && rows.length && sum(rows,'priced_jobs')===0) return `<div class="view-note caution">${icon('info')}<span><strong>These workloads currently have no eligible prices.</strong> The organizations remain in the results with their full job counts. “Not priced” is a coverage gap, not a zero-dollar estimate.</span></div>`;
  if(config.id==='09' && rows.length && sum(rows,'comparable_jobs')===0) {
    const recorded=filters.quote_scope==='recorded';
    return `<div class="view-note caution">${icon('info')}<span><strong>${recorded?'No comparable spot/on-demand pairs in these results.':'No available spot/on-demand pairs in these results.'}</strong> A savings figure requires ${recorded?'recorded':'available'} USD quotes for both modes on the same exact GPU. Inspect a row to see jobs covered by only one mode or neither mode.${recorded?'':' You can compare saved prices with availability explicitly ignored.<br><button id="compare-recorded" class="button button-light button-small" style="margin-top:10px">Compare recorded prices</button>'}</span></div>`;
  }
  return '';
}
function moneyPlain(value) { return value===null||value===undefined ? 'Not priced' : '$'+number(value,2); }
function bindRetry() {
  $('#retry-button')?.addEventListener('click',()=>{ checkHealth(); render(true); });
  $('#review-filters')?.addEventListener('click',()=>{
    const form=$('#filter-form');
    form?.scrollIntoView({block:'center'});
    $(':invalid',form ?? document)?.focus();
    if(form && !form.contains(document.activeElement)) $('input,select',form)?.focus();
  });
}
function bindResults() {
  $('#export-csv')?.addEventListener('click',exportCsv);
  $$('#explore-recorded,#compare-recorded').forEach(button=>button.addEventListener('click',()=>{state.filters[state.view].quote_scope='recorded';state.pages[state.view].offset=0;render();}));
  $('#previous-page')?.addEventListener('click',()=>{ state.pages[state.view].offset=Math.max(0,state.pages[state.view].offset-state.pages[state.view].limit); render(); });
  $('#next-page')?.addEventListener('click',()=>{ state.pages[state.view].offset+=state.pages[state.view].limit; render(); });
  $('#page-size')?.addEventListener('change',event=>{ state.pages[state.view]={limit:Number(event.target.value),offset:0}; render(); });
  $$('.history-link').forEach(button=>button.addEventListener('click',()=>{ state.filters.history={offer_id:String(state.rows[Number(button.dataset.index)].offer_id)}; state.pages.history={limit:25,offset:0}; location.hash='history'; }));
  $$('.inspect-link').forEach(button=>button.addEventListener('click',()=>inspectRow(state.rows[Number(button.dataset.index)])));
}
function titleCase(key) { return key.replace(/_/g,' ').replace(/\b\w/g,char=>char.toUpperCase()).replace(/Gpu/g,'GPU').replace(/Usd/g,'USD').replace(/Id\b/g,'ID'); }
function inspectRow(row) {
  const recorded=state.filters[state.view]?.quote_scope==='recorded';
  const fieldLabel=key=>key==='mapped_types_without_available_usd_quotes' ? `Mapped types without ${recorded?'a recorded':'an available'} USD quote` : titleCase(key);
  const renderValue=(value,key)=>{
    if(value===null || value===undefined) return '<span class="cell-null">Unknown / not applicable</span>';
    if(typeof value==='boolean') return bool(value);
    if(Array.isArray(value)) return tags(value);
    if(key.endsWith('_url') || key==='website') { try { const u=new URL(value); if(['http:','https:'].includes(u.protocol)) return `<a href="${escape(u.href)}" target="_blank" rel="noopener noreferrer">${escape(value)} ↗</a>`; } catch {} }
    if(key.endsWith('_at')) return escape(date(value,true));
    return escape(value);
  };
  showDialog('A closer look',`<p>All fields returned for this row. Exact numeric values and source identifiers are preserved here.${recorded?' This is a recorded-price scenario; availability is ignored.':''}</p><dl class="detail-grid">${Object.entries(row).map(([key,value])=>`<dt>${escape(fieldLabel(key))}</dt><dd>${renderValue(value,key)}</dd>`).join('')}</dl>`,`QUERY ${views[state.view].id} · ${views[state.view].label.toUpperCase()}`);
}
function exportCsv() {
  if(!state.rows.length) return;
  const columns=Object.keys(state.rows[0]);
  const cell=value=>{ let raw=value===null||value===undefined ? '' : Array.isArray(value) ? value.join('; ') : String(value); if(/^[=+\-@\t\r]/.test(raw)) raw="'"+raw; return '"'+raw.replace(/"/g,'""')+'"'; };
  const csv='\uFEFF'+[columns.map(cell).join(','),...state.rows.map(row=>columns.map(key=>cell(row[key])).join(','))].join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download=`computescope-${state.view}${state.filters[state.view]?.quote_scope==='recorded'?'-recorded-prices':''}-page-${Math.floor(state.result.meta.offset/state.result.meta.limit)+1}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast(`Exported ${state.rows.length} rows from this page.`);
}
function queryDetails() {
  const config=views[state.view]; if(!config) return;
  const result=state.result;
  const recorded=state.filters[state.view]?.quote_scope==='recorded';
  const explanation=recorded ? config.explanation.replace('available USD','recorded USD') : config.explanation;
  const file={ '01':'01_rental_prices.sql','02':'02_gpu_catalog.sql','03':'03_provider_summary.sql','04':'04_offer_history.sql','05':'05_workload_summary.sql','06':'06_organization_demand.sql','07':'07_workload_market_coverage.sql','08':'08_organization_price_exposure.sql','09':'09_spot_on_demand_comparison.sql','10':'10_budget_allocation_scenario.sql'}[config.id];
  showDialog(config.label,`<p>${escape(explanation)}</p><div class="query-methods">${config.methods.map(method=>`<span class="pill dark">${escape(method)}</span>`).join('')}</div><div class="method-note">${recorded?'<strong>Uses recorded prices regardless of availability. Cost scenario; does not establish rentable capacity.</strong> ':''}${escape(activeNote(config))}</div><h3>Current request</h3><div class="code-box">GET ${escape(result?.url ?? config.endpoint ?? '/api/offers/{offerId}/history')}</div>${result?`<p class="hint" style="margin-top:10px">Browser request: ${number(result.elapsed,1)} ms${result.cache?` · server cache: ${escape(result.cache)}`:''}${result.serverTiming?`<br>Server timing: ${escape(result.serverTiming)}`:''}. Browser timing includes transport and JSON parsing and is not a controlled SQL benchmark.</p>`:''}<div class="filter-actions" style="justify-content:space-between;margin-top:20px"><a class="button button-light" href="https://github.com/akashew32/ComputeScope/blob/main/sql_queries/${file}" target="_blank" rel="noopener noreferrer">Read SQL source ↗</a><button id="run-uncached" class="button button-primary">${icon('refresh')}Run uncached</button></div>`,`QUERY ${config.id} · HOW IT WORKS`);
  $('#run-uncached').addEventListener('click',()=>{ $('#detail-dialog').close(); render(true); });
}
function sourcesDialog() {
  showDialog('Know what the data can say.',`<div class="source-grid"><section class="source-card"><h3>Alibaba workload trace</h3><p>Job-level GPU requests, worker counts, durations, trace priorities, and organization identifiers from a pinned source release.</p><a href="https://github.com/alibaba/clusterdata/tree/3858992ca41bf92082e6d6522ddf0bebd14e838b/cluster-trace-v2026-spot-gpu" target="_blank" rel="noopener noreferrer">View source trace ↗</a></section><section class="source-card"><h3>Lium rental captures</h3><p>Saved public node-feed observations. Prices are normalized per GPU-hour and offer revisions preserve configuration changes.</p><a href="https://docs.lium.io/developers/public-nodes-feed" target="_blank" rel="noopener noreferrer">View feed documentation ↗</a></section></div><h3>Exact hardware, explicit uncertainty</h3><p>Only reviewed hardware identities connect workloads to offers. A similar name is not enough. Unknown values remain unknown. Available-quotes mode requires reported availability. Recorded-prices mode explicitly ignores stock for a cost-only scenario and does not establish rentable capacity.</p><h3>Demand is a scenario</h3><p>GPU-hours use the whole-job request assumption: <strong>gpu_request × duration_seconds ÷ 3,600</strong>. Worker counts are not multiplied. Relative trace times are not calendar timestamps, and the trace’s Spot priority is separate from rental pricing mode.</p><h3>Saved quotes are not reservations</h3><p>Market availability refers to a capture timestamp. Scenario costs exclude capacity limits, minimum billing, interruptions, retries, and other charges. An empty shortlist is a valid result when no eligible quote exists.</p><a class="button button-light" href="https://github.com/akashew32/ComputeScope/blob/main/docs/data/README.md" target="_blank" rel="noopener noreferrer">Full data contract ↗</a>`,'PROVENANCE & ASSUMPTIONS');
}
function demoDialog() {
  const steps=[['overview','Start with the big picture','Introduce the two data sources and the GPU-hours assumption.','15 sec'],['rentals','Browse the rental market','Filter GPU offers, check saved availability, and open an offer’s history.','25 sec'],['gpus','Review hardware and providers','Show exact GPU identities, then the provider summary.','15 sec'],['history','Inspect a saved price history','Explain LAG and show actual observed points.','15 sec'],['workloads','Explore workload demand','Compare GPU types, trace priority, and organization demand.','30 sec'],['coverage','Explain the coverage gap','Show exact-match criteria and preserve unmatched jobs.','25 sec'],['exposure','Compare cost scenarios','Explain low/median/high quotes and unpriced jobs.','20 sec'],['spot','Compare rental modes','Use the same workload subset; show missing modes.','15 sec'],['budget','Run a budget scenario','Change the budget and organization cap; explain recursive allocation.','25 sec']];
  showDialog('A clear demo, in under four minutes.',`<p>This route covers all ten queries in about three minutes. Leave the remaining time for measured optimization results. At least one group member should narrate the recorded walkthrough.</p><div class="demo-list">${steps.map(([key,title,description,time],index)=>`<a class="demo-step" href="#${key}"><span class="step-number">${index+1}</span><div><h3>${title}</h3><p>${description}</p></div><span class="demo-duration">${time}</span></a>`).join('')}</div><p class="hint" style="margin-top:16px">Request timings are shown on each result. Use the separate controlled before/after benchmark for optimization claims.</p>`,'PRESENTATION ROUTE');
  $$('.demo-step',$('#detail-dialog')).forEach(a=>a.addEventListener('click',()=>$('#detail-dialog').close()));
}
$('#dialog-close').addEventListener('click',()=>$('#detail-dialog').close());
$('#detail-dialog').addEventListener('click',event=>{ if(event.target===$('#detail-dialog')) { const rect=event.target.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom) event.target.close(); } });
$('#refresh-button').addEventListener('click',()=>{checkHealth();render(true);});
$('#query-info').addEventListener('click',queryDetails);
$('#sources-button').addEventListener('click',sourcesDialog);
$('#demo-button').addEventListener('click',demoDialog);
$('#menu-button').addEventListener('click',()=>setSidebar(!$('#sidebar').classList.contains('open')));
document.addEventListener('click',event=>{ if(innerWidth<=760&&!event.target.closest('#sidebar')&&!event.target.closest('#menu-button')) setSidebar(false); });
document.addEventListener('keydown',event=>{ if(event.key==='Escape') setSidebar(false); });
window.addEventListener('resize',()=>setSidebar($('#sidebar').classList.contains('open')));
window.addEventListener('hashchange',()=>{render();window.scrollTo({top:0,behavior:'instant'});});
checkHealth(); render();
