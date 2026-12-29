(() => {
  'use strict';

  const DEFINITIONS = [
    { key:'articles', label:'Artikelen', singular:'Artikel', group:'Artikelen', icon:'▦', id:'artikel_id', fields:[['artikelnummer','Artikel nr','text',false],['naam','Naam','text',false],['aankoopprijs','Aankoopprijs','money',false],['verkoopprijs','Verkoopprijs','money',false],['minimumvoorraad','Minimumvoorraad','number',false]] },
    { key:'customers', label:'Klanten', singular:'Klant', group:'Relaties', icon:'♙', id:'klant_id', fields:[['klantnummer','Klant nr','customerNumber',false],['bedrijfsnaam','Bedrijfsnaam','text',false],['btw_nummer','BTW-nummer','text',false],['email','E-mailadres','email',false],['telefoon','Telefoon','tel',false],['adres','Adres','textarea',false]] },
    { key:'suppliers', label:'Leveranciers', singular:'Leverancier', group:'Relaties', icon:'⇄', id:'leverancier_id', fields:[['leveranciernummer','Leverancier nr','supplierNumber',false],['bedrijfsnaam','Bedrijfsnaam','text',false],['btw_nummer','BTW-nummer','text',false],['email','E-mailadres','email',false],['telefoon','Telefoon','tel',false],['adres','Adres','textarea',false]] },
    { key:'stock', label:'Voorraad', singular:'Voorraadrecord', group:'Voorraad', icon:'▤', id:'voorraad_id', fields:[['artikel_id','Artikel','article',false],['hoeveelheid','Totale hoeveelheid','quantity',false]] },
    { key:'purchaseOrders', label:'Inkooporders', singular:'Inkooporder', group:'Inkoop', icon:'⇩', id:'aankooporder_id', fields:[['leverancier_id','Leverancier','relation:suppliers',false],['orderdatum','Orderdatum','date',false],['status','Status','status',false]] },
    { key:'purchaseLines', label:'Inkoopregels', singular:'Inkoopregel', group:'Inkoop', icon:'☷', id:'aankoopregel_id', fields:[['aankooporder_id','Inkooporder','relation:purchaseOrders',false],['artikel_id','Artikel','relation:articles',false],['hoeveelheid','Hoeveelheid','number',false],['prijs','Prijs per stuk','money',false]] },
    { key:'salesOrders', label:'Verkooporders', singular:'Verkooporder', group:'Verkoop', icon:'⇧', id:'verkooporder_id', fields:[['klant_id','Klant','relation:customers',false],['orderdatum','Orderdatum','date',false],['status','Status','status',false]] },
    { key:'salesLines', label:'Verkoopregels', singular:'Verkoopregel', group:'Verkoop', icon:'☷', id:'verkoopregel_id', fields:[['verkooporder_id','Verkooporder','relation:salesOrders',false],['artikel_id','Artikel','relation:articles',false],['hoeveelheid','Hoeveelheid','number',false],['prijs','Prijs per stuk','money',false]] },
    { key:'invoices', label:'Facturen', singular:'Factuur', group:'Verkoop', icon:'▧', id:'factuur_id', fields:[['verkooporder_id','Verkooporder','relation:salesOrders',false],['factuurnummer','Factuurnummer','text',false],['factuurdatum','Factuurdatum','date',false],['totaal','Totaalbedrag','money',false]] },
    { key:'payments', label:'Betalingen', singular:'Betaling', group:'Verkoop', icon:'€', id:'betaling_id', fields:[['factuur_id','Factuur','relation:invoices',false],['betaaldatum','Betaaldatum','date',false],['bedrag','Bedrag','money',false],['betaalwijze','Betaalwijze','text',false]] }
  ];
  const NAV_GROUPS = ['Overzicht','Artikelen','Relaties','Voorraad','Inkoop','Verkoop'];
  const STATUS_OPTIONS = ['Concept','In behandeling','Verzonden','Afgerond','Geannuleerd'];
  const byKey = Object.fromEntries(DEFINITIONS.map(d => [d.key,d]));
  const LOCAL_DEMO = new URLSearchParams(location.search).get('mode') === 'local';
  const DEMO_STORAGE_PREFIX = 'kompas_demo_';
  const DEMO_SEED = {};
  const page = document.querySelector('#page-content');
  const nav = document.querySelector('#navigation');
  let state = Object.fromEntries(DEFINITIONS.map(d => [d.key, []]));
  let currentRoute = 'dashboard';
  let searchTerm = '';
  let menuOpen = false;
  const authScreen = document.querySelector('#auth-screen');
  const authForm = document.querySelector('#auth-form');
  const authMessage = document.querySelector('#auth-message');
  const resetRequestForm = document.querySelector('#reset-request-form');
  const resetPasswordForm = document.querySelector('#reset-password-form');
  const authTitle = document.querySelector('#auth-title');
  const authDescription = document.querySelector('#auth-description');
  const resetUrl = new URL(location.href);
  let resetToken = resetUrl.searchParams.get('token') || '';
  const resetLinkError = resetUrl.searchParams.get('error');
  if (resetToken || resetLinkError) {
    resetUrl.searchParams.delete('token');
    resetUrl.searchParams.delete('error');
    resetUrl.searchParams.delete('reset');
    history.replaceState(null, '', `${resetUrl.pathname}${resetUrl.search}${resetUrl.hash}`);
  }

  function setAuthMode(mode) {
    authForm.hidden = mode !== 'login';
    resetRequestForm.hidden = mode !== 'request';
    resetPasswordForm.hidden = mode !== 'reset';
    const labels = {
      login:['Inloggen','Log in met het account dat je beheerder voor je heeft aangemaakt.'],
      request:['Wachtwoord vergeten?','Vul het e-mailadres van je account in. Als er een account bestaat, sturen we een resetlink.'],
      reset:['Nieuw wachtwoord instellen','Kies een nieuw wachtwoord voor je account.']
    };
    [authTitle.textContent, authDescription.textContent] = labels[mode];
  }

  async function authRequest(path, options={}) {
    const response = await fetch(`/api/auth/${path}`, {
      credentials:'same-origin',
      cache:'no-store',
      ...options,
      headers:{ Accept:'application/json', ...(options.headers || {}) }
    });
    let result = {};
    try { result = await response.json(); } catch { /* The auth service may return an empty response. */ }
    if (!response.ok) {
      const error = new Error(result.message || result.error || 'De aanvraag is niet gelukt.');
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function showSignedOut(message='') {
    document.querySelector('#app-shell').hidden = true;
    authScreen.hidden = false;
    setAuthMode('login');
    authMessage.textContent = message;
    authMessage.classList.remove('success');
    authForm.reset();
    document.querySelector('#auth-email').focus();
  }

  function showSignedIn(user) {
    authScreen.hidden = true;
    document.querySelector('#app-shell').hidden = false;
    const label = user.name || user.email || 'Ingelogd';
    document.querySelector('#account-name').textContent = label;
    document.querySelector('.user-chip small').textContent = user.email || 'Ingelogd';
    const initials = label.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('nl-BE');
    document.querySelector('.avatar').textContent = initials || 'V';
  }

  async function checkSession() {
    let result;
    try {
      result = await authRequest('get-session');
    } catch (error) {
      showSignedOut('Inloggen kan momenteel niet worden gecontroleerd. Probeer het opnieuw.');
      return;
    }
    if (!result?.user) return showSignedOut();
    showSignedIn(result.user);
    try { await loadData(); render(); }
    catch (error) { showDataLoadError(error); }
  }

  function showDataLoadError(error) {
    page.innerHTML = `<section class="card"><h1>Neon niet bereikbaar</h1><p>${escapeHtml(error.message)}</p><button class="button button-primary" onclick="location.reload()">Opnieuw proberen</button></section>`;
  }

  authForm.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = authForm.querySelector('[type="submit"]');
    submit.disabled = true;
    authMessage.textContent = '';
    try {
      await authRequest('sign-in/email', {
        method:'POST',
        headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ email:authForm.elements.email.value.trim(), password:authForm.elements.password.value, rememberMe:true })
      });
      const result = await authRequest('get-session');
      if (!result?.user) throw new Error('Je sessie kon niet worden gestart. Probeer opnieuw in te loggen.');
      showSignedIn(result.user);
    } catch (error) {
      authMessage.textContent = error.status === 401 || error.status === 403
        ? 'E-mailadres of wachtwoord klopt niet.'
        : 'Inloggen is niet gelukt. Controleer je verbinding en probeer opnieuw.';
      return;
    } finally {
      submit.disabled = false;
    }
    try { await loadData(); render(); }
    catch (error) { showDataLoadError(error); }
  });

  document.querySelector('#sign-out').addEventListener('click', async () => {
    const button = document.querySelector('#sign-out');
    button.disabled = true;
    try {
      await authRequest('sign-out', { method:'POST' });
      showSignedOut();
    } catch {
      notify('Uitloggen is niet gelukt. Probeer opnieuw.', true);
    } finally {
      button.disabled = false;
    }
  });

  document.querySelector('#forgot-password').addEventListener('click', () => {
    document.querySelector('#reset-email').value = authForm.elements.email.value.trim();
    document.querySelector('#reset-request-message').textContent = '';
    setAuthMode('request');
    document.querySelector('#reset-email').focus();
  });

  document.querySelector('#back-to-login').addEventListener('click', () => showSignedOut());
  document.querySelector('#reset-back-to-login').addEventListener('click', () => showSignedOut());

  resetRequestForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = resetRequestForm.querySelector('[type="submit"]');
    const message = document.querySelector('#reset-request-message');
    button.disabled = true;
    message.textContent = '';
    message.classList.remove('success');
    try {
      await authRequest('request-password-reset', {
        method:'POST',
        headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ email:resetRequestForm.elements.email.value.trim(), redirectTo:`${location.origin}/?reset=1` })
      });
      message.textContent = 'Als er een account bestaat, is een resetlink naar dat e-mailadres gestuurd.';
      message.classList.add('success');
    } catch (error) {
      if (error.status === 403) message.textContent = 'Neon Auth weigert dit app-adres (403). Controleer de Trusted Origins in Neon Auth.';
      else if (error.status === 429) message.textContent = 'Er zijn te veel resetverzoeken gedaan. Wacht even en probeer opnieuw.';
      else if (error.status === 503) message.textContent = 'Neon Auth is niet ingesteld voor deze omgeving.';
      else if (error.status) message.textContent = `Neon Auth kon de resetmail niet versturen (${error.status}). Probeer het later opnieuw.`;
      else message.textContent = 'Neon Auth is niet bereikbaar. Controleer je verbinding en probeer opnieuw.';
    } finally {
      button.disabled = false;
    }
  });

  resetPasswordForm.addEventListener('submit', async event => {
    event.preventDefault();
    const message = document.querySelector('#reset-password-message');
    const newPassword = resetPasswordForm.elements.newPassword.value;
    const confirmPassword = resetPasswordForm.elements.confirmPassword.value;
    message.classList.remove('success');
    if (newPassword !== confirmPassword) {
      message.textContent = 'De wachtwoorden komen niet overeen.';
      return;
    }
    if (!resetToken) {
      message.textContent = 'Deze resetlink is ongeldig of verlopen. Vraag een nieuwe link aan.';
      return;
    }
    const button = resetPasswordForm.querySelector('[type="submit"]');
    button.disabled = true;
    message.textContent = '';
    try {
      await authRequest('reset-password', {
        method:'POST',
        headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ newPassword, token:resetToken })
      });
      resetToken = '';
      resetPasswordForm.reset();
      showSignedOut('Je wachtwoord is ingesteld. Je kunt nu inloggen.');
      authMessage.classList.add('success');
    } catch {
      message.textContent = 'Het wachtwoord kon niet worden ingesteld. De link is mogelijk verlopen; vraag dan een nieuwe aan.';
    } finally {
      button.disabled = false;
    }
  });

  async function loadData() {
    if (LOCAL_DEMO) {
      for (const def of DEFINITIONS) {
        const key = `${DEMO_STORAGE_PREFIX}${def.key}`;
        let rows;
        try {
          const saved = localStorage.getItem(key);
          rows = saved === null ? (DEMO_SEED[def.key] || []) : JSON.parse(saved);
          if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) rows = DEMO_SEED[def.key] || [];
      } catch { rows = DEMO_SEED[def.key] || []; }
        state[def.key] = rows;
        localStorage.setItem(key, JSON.stringify(rows));
      }
      for (const def of DEFINITIONS) {
        let nextId = state[def.key].reduce((max,row)=>Math.max(max,Number(row[def.id])||0),0)+1;
        for (const row of state[def.key]) {
          if (row[def.id]===undefined || row[def.id]===null || row[def.id]==='') row[def.id]=nextId++;
          idFor(row);
        }
      }
      return;
    }
    const response = await fetch('/api/data', { credentials:'same-origin', headers:{ Accept:'application/json' }, cache:'no-store' });
    if (!response.ok) throw new Error(`Laden uit Neon is mislukt (${response.status}).`);
    const rows = await response.json();
    const storedCollections = new Set();
    for (const row of rows) {
      if (byKey[row.collection]) {
        state[row.collection] = Array.isArray(row.data) ? row.data : [];
        storedCollections.add(row.collection);
      }
    }
    for (const def of DEFINITIONS) {
      if (!storedCollections.has(def.key)) state[def.key] ||= [];
    }
    for (const def of DEFINITIONS) {
      state[def.key] = state[def.key].filter(row => row && typeof row === 'object');
      let nextId = state[def.key].reduce((max,row)=>Math.max(max,Number(row[def.id])||0),0)+1;
      for (const row of state[def.key]) {
        if (row[def.id]===undefined || row[def.id]===null || row[def.id]==='') row[def.id]=nextId++;
        idFor(row);
      }
    }
  }
  async function persist(key) {
    if (LOCAL_DEMO) {
      try { localStorage.setItem(`${DEMO_STORAGE_PREFIX}${key}`, JSON.stringify(state[key])); return true; }
      catch { notify('Opslaan op dit apparaat is niet gelukt.', true); return false; }
    }
    try {
      const response = await fetch('/api/data', { method:'PUT', credentials:'same-origin', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({collection:key,data:state[key]}) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return true;
    } catch (error) { notify('Opslaan in Neon is niet gelukt. Controleer je verbinding en probeer opnieuw.', true); return false; }
  }
  function idFor(row) {
    if (!row._id) row._id = (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return row._id;
  }
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  }
  function routeHash() { return location.hash.replace(/^#/, '') || 'dashboard'; }
  function navigate(route) { location.hash = route; closeMenu(); }
  function closeMenu() {
    menuOpen = false;
    document.querySelector('#sidebar').classList.remove('open');
    document.querySelector('.nav-scrim')?.classList.remove('active');
  }
  function notify(message, error=false) {
    const item = document.createElement('div'); item.className = `toast${error?' error':''}`; item.textContent = message;
    document.querySelector('#toast-region').append(item); setTimeout(() => item.remove(), 3200);
  }
  function entityTitle(def, row) {
    if (!row) return '—';
    for (const field of ['naam','bedrijfsnaam','artikelnummer','factuurnummer','betaalwijze']) if (row[field]) return row[field];
    const relation = def.fields.find(([, ,type]) => type.startsWith('relation:'));
    if (relation && row[relation[0]] !== undefined && row[relation[0]] !== null && row[relation[0]] !== '') return `${relation[1]} ${relationText(relation[2].slice(9), row[relation[0]])}`;
    return `${def.singular} ${String(row[def.id] || '').slice(-6)}`;
  }
  function relationText(key, id) {
    const def = byKey[key]; const row = state[key].find(item => String(item[def.id]) === String(id));
    return row ? entityTitle(def, row) : 'Onbekend record';
  }
  function displayValue(def, field, type, value) {
    if (value === undefined || value === null || value === '') return '—';
    if (type === 'article') { const article=state.articles.find(item=>String(item.artikel_id)===String(value)); return article?entityTitle(byKey.articles,article):String(value); }
    if (type.startsWith('relation:')) return relationText(type.slice(9), value);
    if (type === 'money') return new Intl.NumberFormat('nl-BE',{style:'currency',currency:'EUR'}).format(Number(value)||0);
    if (type === 'number' || type === 'quantity') return new Intl.NumberFormat('nl-BE',{maximumFractionDigits:2}).format(Number(value)||0);
    if (type === 'date') { const date = new Date(`${value}T00:00:00`); return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('nl-BE',{day:'2-digit',month:'short',year:'numeric'}).format(date); }
    return String(value);
  }
  function buildNav() {
    const hiddenFromNav = new Set(['purchaseOrders','purchaseLines','salesOrders','salesLines','invoices','payments']);
    const groups = [{name:'Overzicht',items:[{key:'dashboard',label:'Dashboard',icon:'⌂'}]}, ...NAV_GROUPS.slice(1).map(name=>({name,items:DEFINITIONS.filter(d=>d.group===name&&!hiddenFromNav.has(d.key)).map(d=>({key:d.key,label:d.label,icon:d.icon,count:state[d.key].length}))})).filter(group=>group.items.length>0)];
    nav.innerHTML = groups.map(group => `<div class="nav-group">${['Overzicht','Relaties'].includes(group.name)?'':`<div class="nav-group-title">${escapeHtml(group.name)}</div>`}${group.items.map(item=>`<a href="#${item.key}" class="nav-link ${currentRoute===item.key?'active':''}" data-route="${item.key}"><span class="nav-icon">${item.icon}</span><span>${escapeHtml(item.label)}</span>${item.count!==undefined?`<span class="nav-count">${item.count}</span>`:''}</a>`).join('')}</div>`).join('');
  }
  function heading(title, description, button='') {
    return `<div class="page-heading"><div><div class="eyebrow">Kompas / ${escapeHtml(title)}</div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></div>${button}</div>`;
  }
  function dashboard() {
    const lowStock = state.stock.map(row => ({row, article:state.articles.find(a=>String(a.artikel_id)===String(row.artikel_id))})).filter(x=>x.article && Number(x.row.hoeveelheid)<Number(x.article.minimumvoorraad));
    const metrics = [
      ['Klanten',state.customers.length,'Geregistreerde klantrecords','♙'],
      ['Artikelen',state.articles.length,'Artikelen in catalogus','▦'],
      ['Leveranciers',state.suppliers.length,'Geregistreerde leveranciers','⇄'],
      ['Voorraad',state.stock.length,'Voorraadrecords','▤']
    ];
    const quick = [byKey.customers,byKey.suppliers,byKey.articles,byKey.stock];
    page.innerHTML = `${heading('Dashboard','Welkom terug. Dit is de actuele stand van je bedrijfsgegevens.')}
      <div class="stats-grid">${metrics.map(m=>`<article class="stat-card"><div class="stat-top"><span class="stat-label">${m[0]}</span><span class="stat-icon">${m[3]}</span></div><div class="stat-value">${m[1]}</div><div class="stat-note">${m[2]}</div></article>`).join('')}</div>
      <div class="dashboard-grid"><section class="panel"><div class="panel-heading"><div><h2>Snel naar beheer</h2><p>Veelgebruikte onderdelen van je administratie</p></div></div><div class="quick-grid">${quick.map(def=>`<a class="quick-link" href="#${def.key}"><span class="quick-icon">${def.icon}</span><span>${def.label}<small>${state[def.key].length} records beheren</small></span></a>`).join('')}</div></section>
      <section class="panel"><div class="panel-heading"><div><h2>Voorraad aandacht</h2><p>Artikelen onder de ingestelde minimumvoorraad</p></div><a class="text-link" href="#stock">Voorraad bekijken →</a></div><div class="stock-alerts">${lowStock.length?lowStock.slice(0,5).map(x=>`<div class="alert-row"><span class="alert-dot"></span><span class="alert-name">${escapeHtml(x.article.naam)}</span><span class="alert-meta">${escapeHtml(x.row.hoeveelheid)} / min. ${escapeHtml(x.article.minimumvoorraad)}</span></div>`).join(''):'<div class="empty-state">Geen voorraadwaarschuwingen. Voeg voorraad en minimumaantallen toe om waarschuwingen te zien.</div>'}</div></section></div>`;
  }
  function primaryCell(def,row) {
    const manualNumber=def.key==='customers'?row.klantnummer:def.key==='suppliers'?row.leveranciernummer:undefined;
    const title = ['customers','suppliers'].includes(def.key)?(manualNumber!==undefined&&manualNumber!==''?manualNumber:'—'):entityTitle(def,row); const subtitle = ['customers','suppliers'].includes(def.key)?'':row[def.id] !== undefined ? `${def.singular} #${row[def.id]}` : '';
    return `<div class="cell-primary">${escapeHtml(title)}</div>${subtitle?`<div class="cell-secondary">${escapeHtml(subtitle)}</div>`:''}`;
  }
  function badge(value) {
    const status = String(value||'').toLowerCase(); const cls = ['afgerond','verzonden'].includes(status)?'':'neutral';
    return `<span class="status-pill ${cls}">${escapeHtml(value||'—')}</span>`;
  }
  function renderTable(def) {
    const rows = state[def.key].filter(row => {
      const articleNumber=def.key==='stock'?state.articles.find(article=>String(article.artikel_id)===String(row.artikel_id))?.artikelnummer:'';
      const haystack = [entityTitle(def,row),articleNumber,...def.fields.map(([key,label,type])=>displayValue(def,key,type,row[key]))].join(' ').toLowerCase();
      return haystack.includes(searchTerm.toLowerCase());
    });
    const emptyAddLabel=def.key==='stock'?'Voorraad':`${def.singular} toevoegen`;
    const showPrimaryColumn=!['stock','articles'].includes(def.key);
    const visibleFields = def.key==='stock' ? [['artikelnummer','Artikel nr','articleNumber'],...def.fields.slice(0,4)] : def.fields.filter(([key])=>!((def.key==='customers'&&key==='klantnummer')||(def.key==='suppliers'&&key==='leveranciernummer'))).slice(0,4);
    const body = rows.length ? rows.map(row=>`<tr>${showPrimaryColumn?`<td>${primaryCell(def,row)}</td>`:''}${visibleFields.map(([key,label,type])=>`<td>${type==='status'?badge(row[key]):type==='articleNumber'?escapeHtml(state.articles.find(article=>String(article.artikel_id)===String(row.artikel_id))?.artikelnummer||'—'):escapeHtml(displayValue(def,key,type,row[key]))}</td>`).join('')}<td><div class="row-actions"><button class="action-button" data-action="view" data-id="${escapeHtml(idFor(row))}" title="Bekijken" aria-label="${escapeHtml(def.singular)} bekijken">◉</button><button class="action-button" data-action="edit" data-id="${escapeHtml(idFor(row))}" title="Bewerken" aria-label="${escapeHtml(def.singular)} bewerken">✎</button><button class="action-button delete" data-action="delete" data-id="${escapeHtml(idFor(row))}" title="Verwijderen" aria-label="${escapeHtml(def.singular)} verwijderen">×</button></div></td></tr>`).join('') : `<tr><td colspan="${visibleFields.length+(showPrimaryColumn?2:1)}"><div class="empty-table"><div class="empty-symbol">${def.icon}</div><h3>${searchTerm?'Geen resultaten gevonden':`Nog geen ${def.label.toLowerCase()}`}</h3><p>${searchTerm?'Pas je zoekopdracht aan.':'Voeg het eerste record toe om hier overzicht te krijgen.'}</p>${searchTerm?'':`<button class="primary-button" data-action="new"><span class="button-icon">＋</span>${emptyAddLabel}</button>`}</div></td></tr>`;
    const toolbarAddButton='';
    return `<div class="panel table-panel"><div class="table-toolbar"><div class="toolbar-left"><span class="record-count">${rows.length} ${rows.length===1?'record':'records'}</span><label class="search-wrap"><span class="search-icon">⌕</span><input id="table-search" type="search" placeholder="Zoeken in ${escapeHtml(def.label.toLowerCase())}..." value="${escapeHtml(searchTerm)}" aria-label="Zoeken in ${escapeHtml(def.label)}"></label></div>${toolbarAddButton}</div><div class="table-scroll"><table><thead><tr>${showPrimaryColumn?`<th>${escapeHtml(def.key==='customers'?'Klant nr':def.key==='suppliers'?'Leverancier nr':def.singular)}</th>`:''}${visibleFields.map(f=>`<th>${escapeHtml(f[1])}</th>`).join('')}<th style="text-align:right">ACTIES</th></tr></thead><tbody>${body}</tbody></table></div><div class="table-footer">${state[def.key].length} ${state[def.key].length===1?'record':'records'} ${LOCAL_DEMO?'lokaal opgeslagen':'opgeslagen in Neon'}</div></div>`;
  }
  function formField(def, field, row, readonly) {
    const [key,label,type] = field; const value = row?.[key] ?? '';
    if (type==='customerNumber') return `<div class="field"><label for="field-${key}">${escapeHtml(label)}</label><input id="field-${key}" name="${key}" type="number" min="1" step="1" value="${escapeHtml(value)}" ${readonly?'readonly':''}><span class="field-hint">Vul optioneel een uniek, positief geheel getal in.</span></div>`;
    if (type==='supplierNumber') return `<div class="field"><label for="field-${key}">${escapeHtml(label)}</label><input id="field-${key}" name="${key}" type="number" min="1" step="1" value="${escapeHtml(value)}" ${readonly?'readonly':''}><span class="field-hint">Vul optioneel een uniek, positief geheel getal in.</span></div>`;
    if (type==='article') {
      const article=state.articles.find(item=>String(item.artikel_id)===String(value));
      const inputValue=article?entityTitle(byKey.articles,article):value;
      return `<div class="field"><label for="field-${key}">${escapeHtml(label)}</label><input id="field-${key}" name="${key}" type="text" value="${escapeHtml(inputValue)}" placeholder="Artikelnaam, artikelnummer of ID" ${readonly?'readonly':''}><span class="field-hint">Vul de naam, het artikelnummer of het ID van een bestaand artikel in.</span></div>`;
    }
    if (type==='quantity') return `<div class="field"><label for="field-${key}">${escapeHtml(label)}</label><input id="field-${key}" name="${key}" type="text" inputmode="decimal" value="${escapeHtml(value)}" placeholder="Voer een hoeveelheid in" ${readonly?'readonly':''}></div>`;
    if (type.startsWith('relation:')) {
      const relatedKey = type.slice(9); const related = byKey[relatedKey]; const options = state[relatedKey];
      return `<div class="field"><label for="field-${key}">${escapeHtml(label)}</label><select id="field-${key}" name="${key}" ${readonly?'disabled':''}><option value="">Kies ${escapeHtml(label.toLowerCase())}</option>${options.map(item=>`<option value="${escapeHtml(item[related.id])}" ${String(item[related.id])===String(value)?'selected':''}>${escapeHtml(entityTitle(related,item))}</option>`).join('')}</select>${!options.length?`<span class="field-hint">Maak eerst een ${escapeHtml(related.singular.toLowerCase())} aan.</span>`:''}</div>`;
    }
    if (type==='status') return `<div class="field"><label for="field-${key}">${escapeHtml(label)}</label><select id="field-${key}" name="${key}" ${readonly?'disabled':''}><option value="">Kies status</option>${STATUS_OPTIONS.map(opt=>`<option ${opt===value?'selected':''}>${opt}</option>`).join('')}</select></div>`;
    if (type==='textarea') return `<div class="field full"><label for="field-${key}">${escapeHtml(label)}</label><textarea id="field-${key}" name="${key}" ${readonly?'readonly':''}>${escapeHtml(value)}</textarea></div>`;
    const inputType = type==='money'?'number':type;
    const attrs = type==='money'?'min="0" step="0.01"':type==='number'?'min="0" step="any"':'';
    return `<div class="field"><label for="field-${key}">${escapeHtml(label)}</label><input id="field-${key}" name="${key}" type="${inputType}" value="${escapeHtml(value)}" ${attrs} ${readonly?'readonly':''} ${type==='email'?'autocomplete="email"':''}></div>`;
  }
  function renderForm(def, mode, row) {
    const readonly = mode==='view'; const title = mode==='new'?`${def.singular} toevoegen`:mode==='edit'?`${def.singular} bewerken`:`${def.singular} bekijken`;
    page.innerHTML = `${heading(def.label,`${def.label} en bijbehorende gegevens beheren.`)}<div class="split-layout"><section class="form-card"><h2>${escapeHtml(title)}</h2><p class="form-intro">${readonly?'Bekijk de gegevens van dit record.':def.key==='customers'?'Klant nr is optioneel; een ingevuld nummer moet uniek zijn.':def.key==='suppliers'?'Leverancier nr is optioneel; een ingevuld nummer moet uniek zijn.':'Alle velden zijn optioneel.'}</p><form id="record-form" data-mode="${mode}" data-record-id="${row?escapeHtml(idFor(row)):''}"><div class="form-grid">${def.fields.map(field=>formField(def,field,row,readonly)).join('')}</div><div class="form-actions"><button type="button" class="secondary-button" data-action="cancel">Terug naar overzicht</button>${readonly?'':`<button type="submit" class="primary-button">${mode==='new'?'Record opslaan':'Wijzigingen opslaan'}</button>`}</div></form></section><aside class="form-side">${def.key==='stock'?'':`<div class="info-card"><h3>${LOCAL_DEMO?'Lokale opslag':'Neon database'}</h3><p>${LOCAL_DEMO?'Dit record wordt lokaal in deze browser opgeslagen.':'Dit record wordt online opgeslagen in de gedeelde Neon-database.'}</p></div>`}${def.key==='stock'?'':`<div class="info-card"><h3>Gegevens koppelen</h3><p>Gekoppelde records kies je via de keuzelijsten. Verwijzingen naar bestaande records worden gecontroleerd voordat je opslaat.</p></div>`}${def.key==='stock'?'<div class="info-card"><h3>Minimumvoorraad</h3><p>Stel het minimum in bij het artikel. Het dashboard toont een melding wanneer de voorraad daaronder komt.</p></div>':''}</aside></div>`;
  }
  function isLowStock(def,row) {
    if (def.key!=='stock') return false;
    const article = state.articles.find(item=>String(item.artikel_id)===String(row.artikel_id));
    return article && Number(row.hoeveelheid)<Number(article.minimumvoorraad);
  }
  function renderEntity(def) {
    const addButton=`<button class="primary-button" data-action="new"><span class="button-icon">＋</span>Toevoegen</button>`;
    page.innerHTML = `${heading(def.label,`Beheer ${def.label.toLowerCase()} en bekijk alle opgeslagen gegevens.`,addButton)}${renderTable(def)}`;
    if (def.key==='stock') {
      document.querySelectorAll('tbody tr').forEach(tr=>{ const button=tr.querySelector('[data-id]'); if(!button)return; const row=state.stock.find(x=>x._id===button.dataset.id); if(isLowStock(def,row)) { const td=tr.children[1]; if(td) td.innerHTML+=` <span class="status-pill warning">Laag</span>`; } });
    }
  }
  function render() {
    currentRoute=routeHash(); searchTerm=''; const def=byKey[currentRoute];
    document.querySelector('#current-section').textContent=def?def.label:'Dashboard';
    buildNav();
    if(currentRoute==='dashboard') dashboard();
    else if(def) renderEntity(def);
    else { currentRoute='dashboard'; dashboard(); }
  }
  function getRefsTo(key,id) {
    const refs=[];
    for(const def of DEFINITIONS) for(const [field,label,type] of def.fields) if(type===`relation:${key}`) {
      const matches=state[def.key].filter(row=>String(row[field])===String(id));
      if(matches.length) refs.push(`${matches.length} ${def.label.toLowerCase()}${matches.length===1?'':'records'}`);
    }
    return refs;
  }
  function validateReferences(def,data) {
    for(const [key,label,type] of def.fields) if(type.startsWith('relation:') && data[key]) {
      const related=byKey[type.slice(9)];
      if(!state[related.key].some(row=>String(row[related.id])===String(data[key]))) return `${label}: kies een bestaand record.`;
    }
    if(def.key==='stock' && data.artikel_id && state.stock.some(row=>row._id!==data._id && String(row.artikel_id)===String(data.artikel_id))) return 'Er bestaat al een voorraadrecord voor dit artikel. Bewerk dat record om de totaalhoeveelheid aan te passen.';
    return '';
  }
  async function handleSubmit(form) {
    const def=byKey[currentRoute]; if(!def)return;
    if(!form.reportValidity()) return;
    const mode=form.dataset.mode; const existing=state[def.key].find(row=>row._id===form.dataset.recordId);
    const previous=existing?{...existing}:null;
    const data={...(existing||{})};
    for(const [key,,type] of def.fields) {
      const input=form.elements.namedItem(key); if(!input) continue;
      if(type==='article') {
        const search=input.value.trim().toLocaleLowerCase('nl-BE');
        if(!search){data[key]='';continue;}
        const article=state.articles.find(item=>[item.naam,item.artikelnummer,item.artikel_id].some(value=>String(value??'').trim().toLocaleLowerCase('nl-BE')===search));
        if(!article){notify('Artikel: voer een bestaande artikelnaam, artikelnummer of ID in.',true);return;}
        data[key]=article.artikel_id;
      } else if(type==='customerNumber') {
        if(input.value===''){data[key]='';continue;}
        const customerNumber=Number(input.value);
        if(!Number.isSafeInteger(customerNumber)||customerNumber<1){notify('Klant nr: voer een positief geheel getal in.',true);return;}
        if(state.customers.some(row=>row._id!==data._id&&Number(row.klantnummer)===customerNumber)){notify('Klant nr is al in gebruik. Kies een ander getal.',true);return;}
        data[key]=customerNumber;
      } else if(type==='supplierNumber') {
        if(input.value===''){data[key]='';continue;}
        const supplierNumber=Number(input.value);
        if(!Number.isSafeInteger(supplierNumber)||supplierNumber<1){notify('Leverancier nr: voer een positief geheel getal in.',true);return;}
        if(state.suppliers.some(row=>row._id!==data._id&&Number(row.leveranciernummer)===supplierNumber)){notify('Leverancier nr is al in gebruik. Kies een ander getal.',true);return;}
        data[key]=supplierNumber;
      } else if(type==='quantity') {
        const quantityText=input.value.trim().replace(',','.');
        if(!quantityText){data[key]='';continue;}
        const quantity=Number(quantityText);
        if(!quantityText||!Number.isFinite(quantity)||quantity<0){notify('Totale hoeveelheid: voer een geldig getal van 0 of hoger in.',true);return;}
        data[key]=quantity;
      } else data[key]=(type==='number'||type==='money') ? (input.value===''?'':Number(input.value)) : input.value.trim();
    }
    const error=validateReferences(def,data); if(error){notify(error,true);return;}
    if(mode==='new') {
      data[def.id]=state[def.key].reduce((max,row)=>Math.max(max,Number(row[def.id])||0),0)+1;
      idFor(data); state[def.key].push(data);
    } else Object.assign(existing,data);
    if(!await persist(def.key)) { if(mode==='new') state[def.key].pop(); else if(existing) Object.assign(existing,previous); return; }
    notify(mode==='new'?`${def.singular} toegevoegd.`:`${def.singular} bijgewerkt.`); render();
  }
  async function deleteRecord(def,id) {
    const row=state[def.key].find(item=>item._id===id); if(!row)return;
    const refs=getRefsTo(def.key,row[def.id]);
    if(refs.length){notify(`Verwijderen kan niet: dit record wordt nog gebruikt door ${refs.join(', ')}.`,true);return;}
    if(!confirm(`Weet je zeker dat je ${entityTitle(def,row)} wilt verwijderen?`))return;
    const index=state[def.key].indexOf(row); state[def.key].splice(index,1);
    if(!await persist(def.key)){state[def.key].splice(index,0,row);return;}
    notify(`${def.singular} verwijderd.`);render();
  }
  function onClick(event) {
    const routeLink=event.target.closest('[data-route]');
    if(routeLink){event.preventDefault();navigate(routeLink.dataset.route);return;}
    const action=event.target.closest('[data-action]'); if(!action)return;
    const def=byKey[action.dataset.entity]||byKey[currentRoute]; const row=def?state[def.key].find(item=>item._id===action.dataset.id):null;
    if(action.dataset.action==='new'&&def)renderForm(def,'new',null);
    else if(action.dataset.action==='cancel'&&def)renderEntity(def);
    else if(action.dataset.action==='view'&&def&&row)renderForm(def,'view',row);
    else if(action.dataset.action==='edit'&&def&&row)renderForm(def,'edit',row);
    else if(action.dataset.action==='delete'&&def)deleteRecord(def,action.dataset.id);
  }
  function onInput(event) {
    if(event.target.id==='table-search') {
      const input=event.target; const cursor=input.selectionStart; searchTerm=input.value;
      const def=byKey[currentRoute]; if(def){renderEntity(def);const next=document.querySelector('#table-search');next?.focus();next?.setSelectionRange(cursor,cursor);}
    }
  }
  document.addEventListener('click',onClick);
  document.addEventListener('input',onInput);
  document.addEventListener('submit',event=>{if(event.target.id==='record-form'){event.preventDefault();handleSubmit(event.target);}});
  document.addEventListener('click',event=>{if(event.target.id==='menu-toggle'){menuOpen=!menuOpen;document.querySelector('#sidebar').classList.toggle('open',menuOpen);document.querySelector('.nav-scrim').classList.toggle('active',menuOpen);}});
  document.querySelector('.nav-scrim').addEventListener('click',closeMenu);
  window.addEventListener('hashchange',render);
  document.querySelector('#today-label').textContent=new Intl.DateTimeFormat('nl-BE',{weekday:'short',day:'numeric',month:'short',year:'numeric'}).format(new Date());
  document.querySelector('#connect-neon').addEventListener('click', () => {
    const url = new URL(location.href);
    if (LOCAL_DEMO) url.searchParams.delete('mode');
    else url.searchParams.set('mode', 'local');
    location.href = url;
  });
  if (LOCAL_DEMO) {
    document.querySelector('#app-shell').hidden = false;
    authScreen.hidden = true;
    document.querySelector('#sign-out').hidden = true;
    document.querySelector('#account-name').textContent = 'Lokaal';
    document.querySelector('.user-chip small').textContent = 'Op dit apparaat';
    document.querySelector('#connect-neon').hidden = false;
    document.querySelector('#connect-neon').textContent = 'Neon database gebruiken';
    document.querySelector('.local-badge strong').textContent = 'Lokale opslag';
    document.querySelector('.local-badge small').textContent = 'Alleen op dit apparaat';
    document.querySelector('.app-footer span:last-child').textContent = 'Alleen dit apparaat';
    loadData().then(render).catch(error => { page.innerHTML = `<section class="card"><h1>Lokale gegevens laden mislukt</h1><p>${escapeHtml(error.message)}</p></section>`; });
  } else {
    if (resetToken) {
      setAuthMode('reset');
      authScreen.hidden = false;
    } else if (resetLinkError) {
      setAuthMode('request');
      authScreen.hidden = false;
      document.querySelector('#reset-request-message').textContent = 'Deze resetlink is ongeldig of verlopen. Vraag een nieuwe link aan.';
    } else checkSession();
  }
})();
