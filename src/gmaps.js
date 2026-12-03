/* ---------- Optional Google map underneath the app's own layer ----------
   The user pastes a key in Settings. The key lives only in this browser (localStorage).
   The Google map is only the picture: the app's canvas (routes, pins, vans) sits on top and
   drives Google's camera, so both always show the same place. Without a key, or if Google
   rejects it, the OpenStreetMap picture is used. */
const GMaps = {
  key: '', status: 'off', error: '', loadingP: null, timer: 0,
  init() {
    try { this.key = (store.get('gkey', '') || '').trim(); } catch (e) { this.key = ''; }
    window.gm_authFailure = () => this.fail('Google did not accept this key. Check that the Maps JavaScript API is allowed for it.');
    if (this.key) this.load();
  },
  ready() { return this.status === 'ready'; },
  set(status, error) {
    this.status = status; this.error = error || '';
    Bus.emit('tiles'); Bus.emit('gmaps');
  },
  fail(msg) {
    if (this.status === 'failed' && this.error === msg) return;
    clearTimeout(this.timer);
    this.set('failed', msg);
    toast(msg + ' Using OpenStreetMap instead.', 'warn');
  },
  setKey(k) {
    k = (k || '').trim();
    this.key = k;
    try { store.set('gkey', k); } catch (e) { /* storage blocked */ }
    if (!k) { this.set('off'); return Promise.resolve(); }
    if (this.status === 'ready' && this.loadingP) { toast('Key saved. Reload the page to switch to the new key.', 'good'); return Promise.resolve(); }
    this.loadingP = null; this.status = 'idle';
    return this.load();
  },
  load() {
    if (this.loadingP) return this.loadingP;
    if (!this.key) return Promise.resolve();
    this.set('loading');
    this.loadingP = new Promise(resolve => {
      const done = () => resolve();
      window.__gmReady = async () => {
        try {
          if (!(window.google && google.maps)) throw new Error('no maps');
          if (!google.maps.Map && google.maps.importLibrary) await google.maps.importLibrary('maps');
          if (!google.maps.Map) throw new Error('no map class');
          clearTimeout(this.timer);
          if (this.status !== 'failed') this.set('ready');
        } catch (e) { this.fail('Google Maps could not start.'); }
        done();
      };
      const s = document.createElement('script');
      s.async = true;
      s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(this.key) + '&v=weekly&callback=__gmReady';
      s.onerror = () => { this.fail('Google Maps could not be reached.'); done(); };
      document.head.appendChild(s);
      this.timer = setTimeout(() => { if (this.status === 'loading') { this.fail('Google Maps took too long to load.'); done(); } }, 15000);
    });
    return this.loadingP;
  },
  // Make sure the view has a Google map div sized to its wrapper, in the right colour scheme.
  attach(view) {
    const dark = Theme.current() === 'dark';
    let g = view.gm;
    if (g && g.dark !== dark) { g.div.remove(); g = view.gm = null; }
    if (!g) {
      const div = document.createElement('div');
      div.className = 'gmap';
      view.wrap.insertBefore(div, view.wrap.firstChild);
      let map;
      try {
        map = new google.maps.Map(div, {
          mapId: 'DEMO_MAP_ID', disableDefaultUI: true, gestureHandling: 'none', keyboardShortcuts: false,
          clickableIcons: false, draggable: false, scrollwheel: false, disableDoubleClickZoom: true,
          colorScheme: (google.maps.ColorScheme || {})[dark ? 'DARK' : 'LIGHT'] || (dark ? 'DARK' : 'LIGHT'),
          center: { lat: 0, lng: 0 }, zoom: 3
        });
      } catch (e) { div.remove(); this.fail('Google Maps could not start.'); return null; }
      g = view.gm = { div, map, dark };
    }
    g.div.hidden = false;
    return g;
  },
  sync(view) {
    const g = this.attach(view);
    if (!g) return false;
    const c = Geo.unmerc(view.view.cx, view.view.cy);
    try { g.map.moveCamera({ center: { lat: c.lat, lng: c.lng }, zoom: view.view.zoom }); } catch (e) { return false; }
    return true;
  },
  hide(view) { if (view.gm) view.gm.div.hidden = true; }
};
