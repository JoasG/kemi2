// Studieportalen • gemensam navigering, sökning och lokal lagring.
(() => {
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const byId = (id) => document.getElementById(id);
  const direct = $('#topic');

  // Ett kapitel som öppnas direkt leder till rätt tankekarta i portalen.
  if (direct) {
    if (location.protocol === 'file:' && parent !== window) {
      parent.postMessage({ topic: direct.innerHTML }, '*');
    } else {
      location.replace('../index.html' + (location.hash || '#' + direct.dataset.start));
    }
    return;
  }

  // Samma nycklar som i den tidigare versionen med en enda HTML-fil.
  const store = {
    get(key, fallback) {
      try {
        return JSON.parse(localStorage.getItem('kemi2-study-' + key)) ?? fallback;
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem('kemi2-study-' + key, JSON.stringify(value));
      } catch {
        /* Privat läge kan blockera lagring. */
      }
    },
  };
  const notes = store.get('notes', {});
  const done = store.get('done', {});
  let dark = store.get('dark', false);

  function theme() {
    document.body.classList.toggle('dark', dark);
    const button = $('#theme');
    button.textContent = dark ? 'Läge: Mörkt' : 'Läge: Ljust';
    button.title = dark ? 'Byt till ljust läge' : 'Byt till mörkt läge';
    button.setAttribute('aria-label', button.title);
  }
  theme();
  $('#theme').onclick = () => {
    dark = !dark;
    theme();
    store.set('dark', dark);
  };

  function shuffle(items) {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const norm = (s) =>
    s
      .toLocaleLowerCase('sv-SE')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  // Lokalt får fetch normalt inte läsa file:-adresser. Läs då varje lokalt
  // kapitel i en tillfällig ram. Acceptera bara svar från just den ramen.
  function readLocal(url) {
    return new Promise((resolve, reject) => {
      const frame = document.createElement('iframe');
      frame.hidden = true;
      frame.src = url;
      const timer = setTimeout(() => finish(null), 8000);
      function finish(html) {
        clearTimeout(timer);
        window.removeEventListener('message', receive);
        frame.remove();
        if (html) resolve(html);
        else reject(new Error('Kunde inte öppna ' + url));
      }
      function receive(e) {
        if (
          e.source === frame.contentWindow &&
          ['null', 'file://'].includes(e.origin) &&
          typeof e.data?.topic === 'string'
        )
          finish(e.data.topic);
      }
      window.addEventListener('message', receive);
      frame.onerror = () => finish(null);
      document.body.append(frame);
    });
  }

  // Alla kapitel läses in från samma webbplats så att sökning och
  // direktlänkar fungerar även innan användaren har besökt ett ämne.
  async function load(link) {
    const url = new URL(link.href);
    if (url.protocol !== location.protocol || url.origin !== location.origin) throw Error(url);
    const template = document.createElement('template');
    if (url.protocol === 'file:') {
      template.innerHTML = await readLocal(url);
    } else {
      const response = await fetch(url, { mode: 'same-origin', cache: 'no-cache' });
      if (!response.ok) throw Error(response.status + ' ' + url);
      const html = new DOMParser().parseFromString(await response.text(), 'text/html');
      const source = html.getElementById('topic');
      if (!source) throw Error('Saknar kapitel i ' + url);
      template.content.append(source.content);
    }
    const root = template.content;
    const nav = root.querySelector('div[id]');
    const data = JSON.parse(root.querySelector('script[type="application/json"]').textContent);
    const pages = Array.from(root.querySelectorAll('section.page'));
    if (!nav || !pages.length || !data.chapters) throw Error('Ofullständigt kapitel ' + url);
    return {
      ...link.dataset,
      nav,
      data,
      pages,
      style: root.querySelector('style')?.textContent,
      code: root.querySelector('script:not([type])')?.textContent,
    };
  }

  const topics = [];
  const routes = new Map();
  const hubs = {};
  const failures = [];
  let active;
  function mount(topic) {
    const { nav, data, pages, style } = topic;
    for (const page of pages) {
      if (!page.id || byId(page.id)) throw Error('Dubbelt sid-id ' + page.id);
    }
    if (style) {
      const sheet = document.createElement('style');
      sheet.textContent = style;
      document.head.append(sheet);
    }
    $('#sidebar nav').append(nav);
    for (const page of pages) {
      routes.set(page.id, topic);
      $('.footer').before(page);
    }
    Object.assign(hubs, data.hubs);
    topics.push(topic);
  }

  // Räkna från själva kapitlen så att ett ändrat antal frågor inte
  // kräver en separat ändring på startsidan.
  function updateTotals() {
    for (const label of $$('[data-total]')) {
      const [subject, key] = label.dataset.total.split('.');
      const group = topics.filter((t) => t.subject === subject);
      if (!group.length) continue;
      const count = group.reduce((sum, topic) => {
        if (key === 'topics') return sum + 1;
        if (key === 'tasks')
          return (
            sum +
            topic.pages.reduce((n, page) => n + page.querySelectorAll('[data-physics-task]').length, 0)
          );
        return sum + (topic.data[key]?.length || 0);
      }, 0);
      label.textContent = count;
    }
  }

  function progress() {
    let count = 0,
      total = 0;
    for (const subject of new Set(topics.map((t) => t.subject))) {
      const chapters = topics.filter((t) => t.subject === subject).flatMap((t) => t.data.chapters);
      const n = chapters.filter((c) => done[c.id]).length;
      if (!active || active.subject === subject) {
        count += n;
        total += chapters.length;
      }
      const bar = byId(subject + 'PortalBar'),
        label = byId(subject + 'PortalText');
      if (bar) bar.style.width = (100 * n) / chapters.length + '%';
      if (label) label.textContent = n + ' / ' + chapters.length + ' avsnitt klara';
    }
    $('#progressText').textContent = count + ' av ' + total + ' avsnitt klara';
    $('#progressBar').style.width = (total ? (100 * count) / total : 0) + '%';
    for (const x of $$('[data-check]')) {
      const id = x.dataset.check;
      x.textContent = (hubs[id] || [id]).every((key) => done[key]) ? '✓' : '';
    }
    for (const x of $$('[data-complete]')) x.checked = !!done[x.dataset.complete];
  }

  function bindStudyTools() {
    for (const x of $$('[data-complete]')) {
      x.onchange = () => {
        done[x.dataset.complete] = x.checked;
        store.set('done', done);
        progress();
      };
    }
    for (const x of $$('[data-note]')) {
      x.value = notes[x.dataset.note] || '';
      x.oninput = () => {
        notes[x.dataset.note] = x.value;
        store.set('notes', notes);
      };
    }
  }

  function closeMenu() {
    $('#sidebar').classList.remove('open');
    $('#menu').setAttribute('aria-expanded', 'false');
  }
  $('#menu').onclick = () => {
    const bottom = Math.max(0, $('.topbar').getBoundingClientRect().bottom);
    document.documentElement.style.setProperty('--mobile-menu-top', bottom + 'px');
    const open = $('#sidebar').classList.toggle('open');
    $('#menu').setAttribute('aria-expanded', String(open));
  };
  document.addEventListener(
    'click',
    (e) => {
      if (!$('#sidebar').classList.contains('open') || e.target.closest('#menu')) return;
      if (e.target.closest('#sidebar')) {
        const a = e.target.closest('a[href^="#"]');
        if (a) {
          if (a.hash === location.hash) e.preventDefault();
          closeMenu();
        }
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
    },
    true,
  );
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });

  function route() {
    let id;
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {
      id = 'portal';
    }
    if (!byId(id)?.classList.contains('page')) id = 'portal';
    active = routes.get(id) || topics.find((t) => t.course === id);
    for (const p of $$('.page')) p.hidden = p.id !== id;
    for (const a of $$('.navlink')) {
      const selected = a.hash === '#' + id;
      a.classList.toggle('active', selected);
      if (selected) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    for (const topic of topics) {
      if (topic.theme) document.body.classList.toggle(topic.theme, topic.theme === active?.theme);
      topic.nav.hidden = topic !== active;
    }
    document.body.classList.toggle('portal-mode', id === 'portal');
    for (const row of $$('[data-v7hub]')) {
      const hub = row.dataset.v7hub;
      row.hidden = !(id === hub || hubs[hub]?.includes(id));
    }
    closeMenu();
    $('#searchResults').hidden = true;
    $('#search').value = '';
    document.title =
      (byId(id).querySelector('h1')?.textContent || 'Studieportalen') + ' | Studieportalen';
    progress();
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }

  // Klick på logotypen ska även gå högst upp när startsidan redan visas.
  $('.brand').addEventListener('click', (event) => {
    if (location.hash === '#portal' && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      route();
    }
  });

  function bindSearch() {
    const entries = [
      ...topics.flatMap((t) => t.data.maps || []),
      ...topics.flatMap((t) => t.data.chapters),
      ...topics
        .slice()
        .reverse()
        .flatMap((t) => t.data.extra || []),
    ];
    const searchable = entries
      .filter((c) => byId(c.id))
      .map((c) => {
        const page = byId(c.id);
        return {
          ...c,
          words: norm(c.title + ' ' + c.desc + ' ' + (page.innerText || page.textContent)),
        };
      });
    const input = $('#search'),
      results = $('#searchResults');
    input.oninput = () => {
      const term = norm(input.value.trim());
      results.replaceChildren();
      results.hidden = !term;
      if (!term) return;
      const hits = searchable.filter((c) => c.words.includes(term));
      hits.sort((a, b) => Number(norm(b.title).includes(term)) - Number(norm(a.title).includes(term)));
      if (!hits.length) {
        const p = document.createElement('p');
        p.textContent = 'Inga träffar. Prova ett annat begrepp.';
        p.style.padding = '10px';
        results.append(p);
      }
      for (const c of hits) {
        const a = document.createElement('a');
        a.href = '#' + c.id;
        a.textContent = c.title;
        const sm = document.createElement('small');
        sm.textContent = c.desc;
        a.append(sm);
        a.onclick = () => {
          results.hidden = true;
          input.value = '';
        };
        results.append(a);
      }
    };
    input.onkeydown = (e) => {
      if (e.key === 'Escape') results.hidden = true;
      if (e.key === 'Enter' && !results.hidden) results.querySelector('a')?.click();
    };
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.searchbox')) results.hidden = true;
    });
  }

  async function start() {
    const links = $$('link[rel="study-topic"]');
    const result = await Promise.allSettled(links.map(load));
    result.forEach((item, i) => {
      try {
        if (item.status === 'rejected') throw item.reason;
        mount(item.value);
      } catch (error) {
        failures.push(links[i].getAttribute('href'));
        console.error(error);
      }
    });
    updateTotals();
    bindStudyTools();
    $('.layout').hidden = false;
    window.addEventListener('hashchange', route);
    route();
    bindSearch();
    for (const topic of topics) {
      if (!topic.code) continue;
      const script = document.createElement('script');
      script.portal = { $, $$, D: topic.data, store, shuffle, norm };
      script.textContent = topic.code;
      document.body.append(script);
      script.remove();
    }
    const status = $('#loadStatus');
    status.hidden = !failures.length;
    if (failures.length) {
      status.textContent =
        'Kunde inte läsa in ' +
        failures.join(', ') +
        '. Kontrollera att alla filer och mappar finns på rätt plats och ladda om sidan.';
    }
  }
  start().catch((error) => {
    console.error(error);
    $('#loadStatus').textContent =
      'Studieportalen kunde inte starta. Kontrollera filerna och ladda om sidan.';
  });
})();
