/* Mock Cisco IOS console app for the homepage.
   Opens in its own draggable window with its own dock icon.
   Relies on helpers the main page exposes as window.KIM. */
(function () {
  'use strict';
  var K = window.KIM;
  if (!K) return;
  var el = K.el, reduce = K.reduce;

  /* ================= window + dock icon ================= */
  var win = el('section', 'term ios floating closed');
  win.setAttribute('aria-label', 'Cisco IOS console');
  win.innerHTML =
    '<div class="bar">' +
      '<div class="lights">' +
        '<button class="light close" aria-label="Close IOS console" title="Close"><i></i></button>' +
        '<button class="light minimize" aria-label="Minimize IOS console" title="Minimize"><i></i></button>' +
        '<button class="light maximize" aria-label="Maximize IOS console" title="Maximize"><i></i></button>' +
      '</div>' +
      '<span class="bar-title">CORE-SW1 — console</span>' +
    '</div>' +
    '<div class="screen" tabindex="-1">' +
      '<div class="ios-out" aria-live="polite"></div>' +
      '<form class="prompt" autocomplete="off" hidden>' +
        '<span class="p"></span>' +
        '<input type="text" spellcheck="false" autocapitalize="off" autocorrect="off" enterkeyhint="send" aria-label="IOS command">' +
      '</form>' +
    '</div>';
  document.body.append(win);

  var bar = win.querySelector('.bar'), screen = win.querySelector('.screen'), out = win.querySelector('.ios-out'),
      form = win.querySelector('form'), input = win.querySelector('input'), ps = win.querySelector('.p'),
      title = win.querySelector('.bar-title');

  var icon = el('button', 'app ios-app', 'IOS');
  icon.setAttribute('aria-label', 'Cisco IOS console');
  icon.title = 'Cisco IOS console';
  K.dock.after(icon);

  var wstate = 'closed'; // closed | open | min
  function toggleMax() { win.classList.toggle('max'); scrollEnd(); }
  K.draggable(win, bar, toggleMax);
  win.querySelector('.close').addEventListener('click', closeWin);
  win.querySelector('.minimize').addEventListener('click', minWin);
  win.querySelector('.maximize').addEventListener('click', toggleMax);
  icon.addEventListener('click', function () {
    icon.classList.remove('bounce'); void icon.offsetWidth; icon.classList.add('bounce');
    if (wstate === 'open') minWin(); else openWin('console');
  });

  function place() {
    win.classList.remove('max');
    var w = Math.min(680, innerWidth - 24);
    win.style.width = w + 'px';
    var t = K.term.getBoundingClientRect();
    var x = t.width ? t.left + 48 : (innerWidth - w) / 2;
    var y = t.width ? t.top + 48 : 40;
    win.style.left = Math.max(12, Math.min(x, innerWidth - w - 12)) + 'px';
    win.style.top = Math.max(12, Math.min(y, innerHeight - 200)) + 'px';
  }
  function openWin(via) {
    if (wstate === 'closed') {
      place();
      wstate = 'open';
      win.classList.remove('closed', 'min');
      icon.classList.add('running');
      K.raise(win);
      start(via || 'console');
      return;
    }
    wstate = 'open';
    win.classList.remove('min');
    K.raise(win);
    focusInput();
  }
  function minWin() { if (wstate !== 'open') return; wstate = 'min'; win.classList.add('min'); }
  function closeWin() {
    wstate = 'closed';
    win.classList.add('closed');
    icon.classList.remove('running');
    sid++; // stops anything still running in the old session
    S = null;
  }

  /* ================= output ================= */
  function scrollEnd() { screen.scrollTop = screen.scrollHeight; }
  function line(t, cls) { var d = el('div', 'line' + (cls ? ' ' + cls : ''), t); out.append(d); scrollEnd(); return d; }
  function echo(p, t) { var d = el('div', 'line echo'); d.append(el('span', 'p', p), el('span', 'typed', t)); out.append(d); scrollEnd(); }
  function focusInput() { if (!form.hidden && K.fine && wstate === 'open') input.focus({ preventScroll: true }); }

  var sid = 0, S = null;
  function alive(id) { return S && S.sid === id && wstate !== 'closed'; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, reduce ? Math.min(ms, 30) : ms); }); }
  function nap(ms) {
    return new Promise(function (r) {
      var t0 = Date.now();
      (function tick() { if (!S || S.cancel || Date.now() - t0 >= ms) r(); else setTimeout(tick, 40); })();
    });
  }

  // questions (passwords, [confirm], Press RETURN)
  function ask(label, secret) {
    return new Promise(function (res) {
      S.pending = { res: res, label: label, secret: secret };
      ps.textContent = label;
      input.type = secret ? 'password' : 'text';
      input.value = '';
      form.hidden = false;
      scrollEnd();
      focusInput();
    });
  }
  function answer(v) {
    var p = S.pending; S.pending = null;
    echo(p.label, p.secret ? '' : v);
    input.type = 'text';
    form.hidden = true;
    p.res(v);
  }

  /* ================= switch state ================= */
  function IF(name, o) {
    var x = { name: name, desc: '', ip: '', shut: false, link: true, err: false, mode: 'access', vlan: 1,
              allowed: '', duplex: 'auto', speed: 'auto', portfast: false, l3: false };
    for (var k in o) x[k] = o[k];
    return x;
  }
  function freshCfg() {
    return {
      hostname: 'CORE-SW1',
      enablePw: 'cisco', enableSecret: '', pwEnc: false, domainLookup: true,
      vtyPw: 'cisco', vtyTransport: 'telnet', execTimeout: '',
      snmp: 'public', ntp: '127.127.1.1', http: true, stp: 'pvst', stpOff: [],
      vlans: { 1: 'default', 10: 'USERS', 20: 'VOIP', 99: 'NATIVE-DONT-ASK' },
      ifs: [
        IF('GigabitEthernet1/0/1', { desc: 'UPLINK - DO NOT TOUCH', mode: 'trunk', allowed: '1,10,20,99', duplex: 'full', speed: '1000', uplink: true }),
        IF('GigabitEthernet1/0/2', { desc: 'printer (why is it on the core)', vlan: 10, speed: '100', duplex: 'full' }),
        IF('GigabitEthernet1/0/3', { desc: 'flapping since 2019', vlan: 10, link: false }),
        IF('GigabitEthernet1/0/4', { desc: 'unknown - DO NOT UNPLUG', vlan: 1, duplex: 'half', speed: '10' }),
        IF('GigabitEthernet1/0/5', { shut: true, link: false }),
        IF('GigabitEthernet1/0/24', { desc: 'conference room', vlan: 10, err: true, portfast: true }),
        IF('TenGigabitEthernet1/1/1', { desc: 'the 10G link we paid for', mode: 'trunk', allowed: '1,10,20', duplex: 'full', speed: '100' }),
        IF('Vlan1', { desc: 'NEVER USE VLAN 1', ip: '192.168.1.1 255.255.255.0', l3: true }),
        IF('Vlan10', { desc: 'USERS', ip: '10.10.0.1 255.255.255.0', l3: true })
      ],
      routes: ['0.0.0.0 0.0.0.0 10.0.0.1', '192.168.99.0 255.255.255.0 Null0'],
      ospf: null, eigrp: null, rip: false, bgp: null,
      users: [],
      banner: '\n' + box(['AUTHORIZED ACCESS ONLY. Violators will be', 'prosecuted, persecuted, and made to fix the printer.']) + '\n'
    };
  }
  function box(lines) {
    var w = Math.max.apply(null, lines.map(function (l) { return l.length; })) + 6;
    var edge = '*'.repeat(w);
    return [edge].concat(lines.map(function (l) { return ('*  ' + l).padEnd(w - 1) + '*'; }), [edge]).join('\n');
  }
  function blankCfg() {
    var c = freshCfg();
    c.hostname = 'Switch'; c.enablePw = ''; c.vtyPw = ''; c.snmp = ''; c.ntp = ''; c.banner = '';
    c.vlans = { 1: 'default' }; c.routes = [];
    c.ifs.forEach(function (i) { i.desc = ''; i.mode = i.l3 ? 'access' : 'access'; i.allowed = ''; i.vlan = 1; i.shut = false; if (i.l3) i.ip = ''; });
    c.ifs = c.ifs.filter(function (i) { return i.name !== 'Vlan10'; });
    return c;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function dirty() { return JSON.stringify(S.cfg) !== JSON.stringify(S.saved); }

  function newSession(via) {
    sid++;
    S = { sid: sid, via: via, cfg: freshCfg(), mode: 'user', iface: null, hist: [], hi: 0, arp: {},
          hung: false, reloadIn: 0, busy: false, cancel: false, pending: null, start: Date.now(),
          erased: false, enableFails: 0 };
    S.saved = clone(S.cfg);
  }

  /* ================= clock & logs ================= */
  var BOOT = Date.UTC(1993, 2, 1, 0, 13, 37);
  function now() { return new Date(BOOT + (Date.now() - (S ? S.start : Date.now()))); }
  function z(n, w) { return String(n).padStart(w || 2, '0'); }
  function stamp() {
    var d = now();
    return '*Mar  1 ' + z(d.getUTCHours()) + ':' + z(d.getUTCMinutes()) + ':' + z(d.getUTCSeconds()) + '.' + z(d.getUTCMilliseconds(), 3) + ': ';
  }
  function log(msg) { line(stamp() + msg, 'ios-log'); }

  /* ================= interfaces ================= */
  var TYPES = [['gigabitethernet', 'GigabitEthernet', 'Gi'], ['tengigabitethernet', 'TenGigabitEthernet', 'Te'], ['vlan', 'Vlan', 'Vl']];
  function ifName(args) {
    var s = args.join('').toLowerCase(), m = s.match(/^([a-z-]+)(\d[\d\/]*)$/);
    if (!m) return null;
    var t = TYPES.filter(function (x) { return x[0].indexOf(m[1]) === 0; });
    if (t.length !== 1) return null;
    return t[0][1] + m[2];
  }
  function getIf(name) { return S.cfg.ifs.filter(function (i) { return i.name === name; })[0]; }
  function short(name) { return name.replace('TenGigabitEthernet', 'Te').replace('GigabitEthernet', 'Gi'); }
  function ifUp(i) { return !i.shut && !i.err && i.link; }

  /* ================= show outputs ================= */
  function showVersion() {
    var up = Math.floor((Date.now() - S.start) / 60000);
    return [
      'Cisco IOS Software, Catalyst L3 Switch Software (CAT3K_CAA-UNIVERSALK9-M), Version 16.3.7, RELEASE SOFTWARE (fc4)',
      'Technical Support: please do not',
      '',
      'ROM: IOS-XE ROMMON',
      S.cfg.hostname + ' uptime is 6 years, 4 weeks, 2 days, 13 hours, ' + (37 + up) + ' minutes',
      'Uptime for this control processor is the same. nobody dares to reboot it.',
      'System returned to ROM by power-on (someone unplugged it to charge a phone)',
      'System image file is "flash:packages.conf"',
      'Last reload reason: see above',
      '',
      'cisco WS-C3850-48P (MIPS) processor with 4194304K bytes of physical memory.',
      '48 Gigabit Ethernet interfaces',
      '4 Ten Gigabit Ethernet interfaces',
      'End-of-Support date: a long time ago (it is fine. it is fine.)',
      '',
      'Configuration register is 0x2102'
    ].join('\n');
  }
  function showClock() {
    var d = now(), days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return '*' + z(d.getUTCHours()) + ':' + z(d.getUTCMinutes()) + ':' + z(d.getUTCSeconds()) + '.' + z(d.getUTCMilliseconds(), 3) +
      ' UTC ' + days[d.getUTCDay()] + ' Mar ' + d.getUTCDate() + ' 1993';
  }
  function showIpIntBrief() {
    var rows = ['Interface              IP-Address      OK? Method Status                Protocol'];
    S.cfg.ifs.forEach(function (i) {
      var st = i.shut ? 'administratively down' : ifUp(i) ? 'up' : 'down';
      var ip = i.ip ? i.ip.split(' ')[0] : 'unassigned';
      rows.push((i.name + ' ').padEnd(23) + ip.padEnd(16) + 'YES ' + (i.ip ? 'NVRAM ' : 'unset ') + ' ' + st.padEnd(22) + (ifUp(i) ? 'up' : 'down'));
    });
    return rows.join('\n');
  }
  function showIntStatus() {
    var rows = ['Port         Name               Status       Vlan       Duplex  Speed Type'];
    S.cfg.ifs.forEach(function (i) {
      if (i.l3) return;
      var st = i.shut ? 'disabled' : i.err ? 'err-disabled' : i.link ? 'connected' : 'notconnect';
      var up = ifUp(i);
      var dup = up ? 'a-' + i.duplex : 'auto', spd = up ? 'a-' + i.speed : 'auto';
      if (!up) { dup = 'auto'; spd = 'auto'; }
      var type = /^Ten/.test(i.name) ? 'SFP-10GBase-SR' : '10/100/1000BaseTX';
      rows.push(short(i.name).padEnd(13) + i.desc.slice(0, 18).padEnd(19) + st.padEnd(13) +
        (i.mode === 'trunk' ? 'trunk' : String(i.vlan)).padEnd(11) + dup.padStart(6) + spd.padStart(7) + ' ' + type);
    });
    return rows.join('\n');
  }
  function showInterfaces(args) {
    var list = S.cfg.ifs;
    if (args.length) {
      var n = ifName(args), i = n && getIf(n);
      if (!i) return null;
      list = [i];
    }
    return list.map(function (i) {
      var up = ifUp(i);
      var lines = [
        i.name + ' is ' + (i.shut ? 'administratively down' : up ? 'up' : 'down') + ', line protocol is ' + (up ? 'up (connected)' : 'down (' + (i.err ? 'err-disabled' : 'notconnect') + ')'),
        '  Hardware is ' + (i.l3 ? 'Ethernet SVI' : /^Ten/.test(i.name) ? 'Ten Gigabit Ethernet' : 'Gigabit Ethernet') + ', address is dead.beef.' + z((S.cfg.ifs.indexOf(i) + 1).toString(16), 4)
      ];
      if (i.desc) lines.push('  Description: ' + i.desc);
      if (i.ip) lines.push('  Internet address is ' + i.ip.split(' ')[0] + '/' + (i.ip.indexOf('255.255.255.252') > -1 ? 30 : 24));
      lines.push('  MTU 1500 bytes, BW ' + (i.speed === 'auto' ? 1000000 : i.speed * 1000) + ' Kbit/sec, DLY 10 usec,');
      if (!i.l3) lines.push('  ' + (i.duplex === 'half' ? 'Half' : 'Full') + '-duplex, ' + (i.speed === 'auto' ? 'Auto' : i.speed + 'Mb/s') + ', media type is ' + (/^Ten/.test(i.name) ? 'SFP-10GBase-SR' : '10/100/1000BaseTX'));
      if (i.name === 'GigabitEthernet1/0/4') {
        lines.push('     ' + '48213 input errors, 48213 CRC, 0 frame, 0 overrun, 0 ignored');
        lines.push('     ' + '0 output errors, 19385 collisions, 3 interface resets   (half duplex. in this decade.)');
      } else if (i.name === 'TenGigabitEthernet1/1/1') {
        lines.push('     ' + '5 minute output rate 94000000 bits/sec   (we paid for 10G. we are getting 100M.)');
      } else {
        lines.push('     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored');
      }
      return lines.join('\n');
    }).join('\n');
  }
  function showVlanBrief() {
    var rows = ['VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------'];
    Object.keys(S.cfg.vlans).sort(function (a, b) { return a - b; }).forEach(function (v) {
      var ports = S.cfg.ifs.filter(function (i) { return !i.l3 && i.mode === 'access' && String(i.vlan) === v; }).map(function (i) { return short(i.name); }).join(', ');
      rows.push(v.padEnd(5) + S.cfg.vlans[v].padEnd(33) + 'active    ' + ports);
    });
    rows.push('1002 fddi-default                     act/unsup', '1003 token-ring-default               act/unsup   (we kept these for nostalgia)');
    return rows.join('\n');
  }
  function showRoute() {
    var r = [
      'Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP',
      '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area',
      '       E1 - OSPF external type 1, E2 - OSPF external type 2',
      '       * - candidate default',
      ''
    ];
    var def = S.cfg.routes.filter(function (x) { return x.indexOf('0.0.0.0 0.0.0.0') === 0; })[0];
    r.push(def ? 'Gateway of last resort is ' + def.split(' ')[2] + ' to network 0.0.0.0' : 'Gateway of last resort is not set   (we are all a little lost)');
    r.push('');
    if (def) r.push('S*    0.0.0.0/0 [1/0] via ' + def.split(' ')[2]);
    r.push('C     10.0.0.0/30 is directly connected, GigabitEthernet1/0/1');
    S.cfg.ifs.forEach(function (i) { if (i.l3 && i.ip && ifUp(i)) r.push('C     ' + net(i.ip) + ' is directly connected, ' + i.name); });
    S.cfg.routes.forEach(function (x) {
      if (x === def) return;
      var p = x.split(' ');
      r.push('S     ' + p[0] + '/' + bits(p[1]) + (p[2] === 'Null0' ? ' is directly connected, Null0   (where packets go to die)' : ' [1/0] via ' + p[2]));
    });
    r.push('O E2  172.16.0.0/16 [110/20] via 10.0.0.1, 2y13w, GigabitEthernet1/0/1   (nobody knows what this is. do not remove.)');
    r.push('R     10.99.0.0/16 [120/15] via 10.0.0.1, 00:00:12, GigabitEthernet1/0/1   (hop count 15. one more and it is infinity.)');
    return r.join('\n');
  }
  function bits(mask) { return mask.split('.').reduce(function (n, o) { return n + (+o).toString(2).split('1').length - 1; }, 0); }
  function net(ip) { var p = ip.split(' '), a = p[0].split('.'), m = p[1].split('.'); return a.map(function (o, i) { return o & m[i]; }).join('.') + '/' + bits(p[1]); }

  function showCdp() {
    return [
      'Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge',
      '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone',
      '',
      'Device ID         Local Intrfce   Holdtme  Capability  Platform     Port ID',
      'EDGE-RTR1         Gig 1/0/1        157       R S I     ISR4331      Gig 0/0/1',
      'printer-3rd-floor Gig 1/0/2        120       H         LaserJet     Port 1',
      'SW-UNDER-DESK     Gig 1/0/4        170       S         WS-C2950-24  Fas 0/24   (end of life in 2013. still the STP root.)',
      'SEP00AB12CD34EF   Gig 1/0/2        133       H P       IP Phone     Port 1     (phone daisy-chained through the printer)',
      '',
      'Total cdp entries displayed : 4'
    ].join('\n');
  }
  function showMac() {
    return [
      '          Mac Address Table',
      '-------------------------------------------',
      '',
      'Vlan    Mac Address       Type        Ports',
      '----    -----------       --------    -----',
      '   1    0000.0c00.0001    DYNAMIC     Gi1/0/4',
      '   1    dead.beef.cafe    DYNAMIC     Gi1/0/2    (it was on Gi1/0/4 a second ago. it is a loop. it is always a loop.)',
      '  10    c0ff.ee00.0001    DYNAMIC     Gi1/0/2    (the break room)',
      '  10    bad0.c0de.1337    DYNAMIC     Gi1/0/2',
      '  10    0011.2233.4455    STATIC      Gi1/0/24   (port security from 2016. the laptop is long gone.)',
      'Total Mac Addresses for this criterion: 5'
    ].join('\n');
  }
  function showArp() {
    return [
      'Protocol  Address          Age (min)  Hardware Addr   Type   Interface',
      'Internet  10.0.0.1                 0   0000.0c00.0042  ARPA   GigabitEthernet1/0/1',
      'Internet  10.10.0.1                -   dead.beef.0009  ARPA   Vlan10',
      'Internet  10.10.0.42               3   c0ff.ee00.0001  ARPA   Vlan10',
      'Internet  10.10.0.66               0   bad0.c0de.1337  ARPA   Vlan10',
      'Internet  10.10.0.254              0   Incomplete      ARPA          (someone hardcoded this as their gateway)'
    ].join('\n');
  }
  function showStp() {
    var off = S.cfg.stpOff.length ? '\n\n! spanning tree is disabled on VLAN ' + S.cfg.stpOff.join(',') + '. listen closely: that is the sound of a broadcast storm.' : '';
    return [
      'VLAN0001',
      '  Spanning tree enabled protocol ' + (S.cfg.stp === 'rapid-pvst' ? 'rstp' : 'ieee'),
      '  Root ID    Priority    32769',
      '             Address     0000.0c00.0001',
      '             Cost        100',
      '             Port        4 (GigabitEthernet1/0/4)',
      '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec',
      '',
      '  Bridge ID  Priority    32769  (priority 32768 sys-id-ext 1)',
      '             Address     dead.beef.0001',
      '',
      '! the root bridge is SW-UNDER-DESK, a 2950 someone plugged in years ago.',
      '! it won the election with the lowest MAC address. democracy.',
      '',
      'Interface           Role Sts Cost      Prio.Nbr Type',
      '------------------- ---- --- --------- -------- --------------------------------',
      'Gi1/0/1             Altn BLK 4         128.1    P2p',
      'Gi1/0/2             Desg FWD 19        128.2    P2p',
      'Gi1/0/4             Root FWD 100       128.4    Shr   (the core uplink is blocked. the desk switch forwards.)'
    ].join('\n') + off;
  }
  function showLogging() {
    return [
      'Syslog logging: enabled (0 messages dropped, 0 flushes, 0 overruns)',
      '    Console logging: level debugging, 48213 messages logged',
      '    Buffer logging:  level debugging, 48213 messages logged   (nobody has read them)',
      '',
      'Log Buffer (4096 bytes):',
      '*Mar  1 00:00:42.001: %SYS-5-RESTART: System restarted',
      '*Mar  1 00:04:20.000: %LINK-3-UPDOWN: Interface GigabitEthernet1/0/3, changed state to up',
      '*Mar  1 00:04:21.000: %LINK-3-UPDOWN: Interface GigabitEthernet1/0/3, changed state to down',
      '*Mar  1 00:04:22.000: %LINK-3-UPDOWN: Interface GigabitEthernet1/0/3, changed state to up',
      '*Mar  1 00:04:23.000: %LINK-3-UPDOWN: Interface GigabitEthernet1/0/3, changed state to down',
      '*Mar  1 03:14:15.926: %PM-4-ERR_DISABLE: bpduguard error detected on Gi1/0/24, putting Gi1/0/24 in err-disable state   (someone brought a home router to the meeting)',
      '*Mar  1 04:04:04.404: %SW_MATM-4-MACFLAP_NOTIF: Host dead.beef.cafe in vlan 1 is flapping between port Gi1/0/2 and port Gi1/0/4',
      '*Mar  1 05:00:00.000: %CDP-4-DUPLEX_MISMATCH: duplex mismatch discovered on GigabitEthernet1/0/4 (not half duplex), with SW-UNDER-DESK FastEthernet0/24 (half duplex).',
      '*Mar  1 06:06:06.666: %SEC_LOGIN-4-LOGIN_FAILED: Login failed [user: admin] [Source: 10.10.0.66] [localport: 23] [Reason: Login Authentication Failed]',
      '*Mar  1 06:06:07.666: %SEC_LOGIN-5-LOGIN_SUCCESS: Login Success [user: admin] [Source: 10.10.0.66] [localport: 23]   (second try: cisco)',
      '*Mar  1 07:00:00.000: %SYS-5-CONFIG_I: Configured from console by intern on vty0 (10.10.0.42)',
      '*Mar  1 07:00:01.000: %SYS-5-CONFIG_I: Configured from console by intern on vty0 (10.10.0.42)',
      '*Mar  1 07:00:02.000: %SYS-5-CONFIG_I: Configured from console by intern on vty0 (10.10.0.42)',
      '*Mar  1 08:53:00.053: %DNS-3-RESOLVE: it was DNS',
      '*Mar  1 09:00:00.000: %SYS-3-CPUHOG: Task is running for (2001)msecs, more than (2000)msecs (0/0),process = Spanning Tree'
    ].join('\n');
  }
  function showCpu() {
    return [
      'CPU utilization for five seconds: 99%/97%; one minute: 98%; five minutes: 98%',
      ' PID Runtime(ms)     Invoked      uSecs   5Sec   1Min   5Min TTY Process',
      '  42    13370000    99999999        133 61.23% 60.10% 59.99%   0 Spanning Tree',
      '  88     4200000     1234567       3402 22.01% 21.87% 21.50%   0 IP Input        (process switching like it is 1999)',
      ' 101      999999      888888       1125  9.40%  9.00%  9.10%   0 SNMP ENGINE     (community "public", polled by 6 NMS)',
      ' 161       53530       53530       1000  4.20%  4.20%  4.20%   0 DNS Resolver    (it was DNS)',
      ' 404           0           0          0  0.00%  0.00%  0.00%   0 Documentation'
    ].join('\n');
  }
  function showEnv() {
    return [
      'FAN 1 is OK',
      'FAN 2 is NOT PRESENT   (borrowed for the other switch in 2020)',
      'SYSTEM TEMPERATURE is OK',
      'Inlet Temperature Value: 47 Degree Celsius   (the closet has no AC. it has a desk fan.)',
      'POWER SUPPLY 1 is OK',
      'POWER SUPPLY 2 is NOT PRESENT   (redundancy is a state of mind)'
    ].join('\n');
  }
  function showLicense() {
    return [
      'Smart Licensing is ENABLED',
      '',
      'Registration:',
      '  Status: UNREGISTERED',
      '  Export-Controlled Functionality: NOT ALLOWED',
      '',
      'License Authorization:',
      '  Status: EVAL MODE',
      '  Evaluation Period Remaining: -2190 days   (it is fine)'
    ].join('\n');
  }
  function showUsers() {
    var me = S.via === 'console' ? '*  0 con 0                idle                 00:00:00' : '   0 con 0                idle                 3w2d';
    var vty = S.via === 'console' ? '' : '\n*  2 vty 1     admin      idle                 00:00:00 10.10.0.99';
    return '    Line       User       Host(s)              Idle       Location\n' + me +
      '\n   1 vty 0     intern     idle                 3w2d       10.10.0.42   (still logged in. exec-timeout 0 0.)' + vty;
  }
  function showTech() {
    var r = [
      '------------------ show clock ------------------', '', showClock(), '',
      '------------------ show version ------------------', '', showVersion(), '',
      '------------------ show running-config ------------------', '', runningConfig(S.cfg).split('\n').slice(0, 12).join('\n'),
      '', '[output truncated: 48,213 more lines]',
      '! nobody has ever read the whole thing. TAC will still ask you for it.'
    ];
    return r.join('\n');
  }

  function runningConfig(c, startup) {
    var r = [];
    if (!startup) r.push('Building configuration...', '');
    r.push((startup ? 'Using 4242 out of 524288 bytes' : 'Current configuration : 4242 bytes'), '!',
      '! Last configuration change at 07:00:02 UTC Mon Mar 1 1993 by intern', '!',
      'version 16.3', 'no service pad', 'service timestamps debug datetime msec', 'service timestamps log datetime msec',
      (c.pwEnc ? '' : 'no ') + 'service password-encryption', '!', 'hostname ' + c.hostname, '!');
    if (c.enableSecret) r.push('enable secret 9 $9$m30w$cG9zaXRpdmVseW5vdGF0dXRvcmlhbA');
    if (c.enablePw) r.push(c.pwEnc ? 'enable password 7 0822455D0A16' : 'enable password ' + c.enablePw);
    if (c.users.length) c.users.forEach(function (u) { r.push('username ' + u + ' privilege 15 secret 9 $9$m30w$aHVudGVyMg'); });
    r.push('!', 'no aaa new-model', (c.domainLookup ? '' : 'no ') + 'ip domain lookup', 'ip domain name corp.local', '!');
    if (c.http) r.push('ip http server');
    r.push('!', 'spanning-tree mode ' + c.stp, 'spanning-tree extend system-id');
    c.stpOff.forEach(function (v) { r.push('no spanning-tree vlan ' + v); });
    r.push('!');
    Object.keys(c.vlans).forEach(function (v) { if (v !== '1') r.push('vlan ' + v, ' name ' + c.vlans[v], '!'); });
    c.ifs.forEach(function (i) {
      r.push('interface ' + i.name);
      if (i.desc) r.push(' description ' + i.desc);
      if (!i.l3) {
        if (i.mode === 'trunk') {
          if (i.allowed) r.push(' switchport trunk allowed vlan ' + i.allowed);
          r.push(' switchport mode trunk');
        } else {
          if (String(i.vlan) !== '1') r.push(' switchport access vlan ' + i.vlan);
          r.push(' switchport mode access');
        }
        if (i.duplex !== 'auto' && i.duplex !== 'full') r.push(' duplex ' + i.duplex);
        if (i.speed === '10') r.push(' speed 10');
        if (i.portfast) r.push(' spanning-tree portfast', ' spanning-tree bpduguard enable');
      }
      if (i.ip) r.push(' ip address ' + i.ip);
      else if (i.l3) r.push(' no ip address');
      if (i.shut) r.push(' shutdown');
      r.push('!');
    });
    if (c.ospf) { r.push('router ospf ' + c.ospf.id); c.ospf.nets.forEach(function (n) { r.push(' network ' + n); }); r.push('!'); }
    if (c.eigrp) { r.push('router eigrp ' + c.eigrp.id); c.eigrp.nets.forEach(function (n) { r.push(' network ' + n); }); r.push('!'); }
    if (c.rip) r.push('router rip', ' version 2', '!');
    if (c.bgp) { r.push('router bgp ' + c.bgp.as); c.bgp.lines.forEach(function (n) { r.push(' ' + n); }); r.push('!'); }
    c.routes.forEach(function (x) { r.push('ip route ' + x); });
    r.push('!');
    if (c.snmp) r.push('snmp-server community ' + c.snmp + ' RO');
    if (c.ntp) r.push('ntp server ' + c.ntp + (c.ntp === '127.127.1.1' ? '   ! syncing time with itself. it is always right.' : ''));
    if (c.banner) r.push('!', 'banner motd ^C' + c.banner + '^C');
    r.push('!', 'line con 0', ' logging synchronous', ' ! no password. physical security is the security.',
      'line vty 0 4');
    if (c.execTimeout) r.push(' exec-timeout ' + c.execTimeout);
    if (c.vtyPw) r.push(' password ' + (c.pwEnc ? '7 060506324F41' : c.vtyPw));
    r.push(' login', ' transport input ' + c.vtyTransport, 'line vty 5 15', ' login', '!', 'end');
    return r.join('\n');
  }

  /* ================= command helpers ================= */
  function confirm(label) {
    return ask(label || '[confirm]').then(function (v) { v = (v || '').trim().toLowerCase(); return v === '' || v === 'y' || v === 'yes'; });
  }
  async function yesNo(label) {
    for (;;) {
      var v = ((await ask(label)) || '').trim().toLowerCase();
      if (v === 'y' || v === 'yes') return true;
      if (v === 'n' || v === 'no') return false;
      line("% Please answer 'yes' or 'no'.");
    }
  }
  function isIp(s) { return /^\d{1,3}(\.\d{1,3}){3}$/.test(s); }

  async function translating(word) {
    if (!S.cfg.domainLookup) return line('% Unknown command or computer name, or unable to find computer address');
    line('Translating "' + word + '"...domain server (255.255.255.255)');
    await nap(4000);
    if (S.cancel) return line('% Name lookup aborted');
    line('% Bad IP address or host name');
    line('% Unknown command or computer name, or unable to find computer address');
    line('(tip: "no ip domain-lookup" in config mode makes this stop.)', 'dim');
  }

  async function ping(args) {
    var host = args[0];
    if (!host) return line('% Incomplete command.');
    if (!isIp(host)) {
      if (!S.cfg.domainLookup) return line('% Unrecognized host or address, or protocol not running.');
      line('Translating "' + host + '"...domain server (255.255.255.255)');
      await nap(3000);
      return line('% Unrecognized host or address, or protocol not running.');
    }
    line('Type escape sequence to abort.');
    line('Sending 5, 100-byte ICMP Echos to ' + host + ', timeout is 2 seconds:');
    var res = line('');
    var dead = /^192\.168\.99\./.test(host) || /^10\.10\.0\.254$/.test(host);
    var first = !S.arp[host];
    S.arp[host] = true;
    var ok = 0;
    for (var i = 0; i < 5; i++) {
      await nap(dead ? 2000 : 260);
      if (S.cancel) break;
      var hit = !dead && !(first && i === 0);
      if (hit) ok++;
      res.textContent += hit ? '!' : '.';
    }
    var tries = S.cancel ? res.textContent.length : 5;
    line('Success rate is ' + Math.round(ok / Math.max(tries, 1) * 100) + ' percent (' + ok + '/' + tries + ')' +
      (ok ? ', round-trip min/avg/max = 1/2/4 ms' : ''));
  }
  async function traceroute(args) {
    var host = args[0];
    if (!host) return line('% Incomplete command.');
    line('Type escape sequence to abort.');
    line('Tracing the route to ' + host);
    line('VRF info: (vrf in name/id, vrf out name/id)');
    var hops = ['10.0.0.1 1 msec 1 msec 1 msec', '100.64.0.1 8 msec 9 msec 8 msec   (carrier-grade NAT. you are not on the internet, you are near it.)',
      '* * *', '* * *   (ICMP rate-limited. not dead. probably.)', host + ' 14 msec 12 msec 13 msec'];
    for (var i = 0; i < hops.length; i++) {
      await nap(500);
      if (S.cancel) return;
      line('  ' + (i + 1) + ' ' + hops[i]);
    }
  }

  async function enable() {
    var pw = S.cfg.enableSecret || S.cfg.enablePw;
    if (!pw) { S.mode = 'priv'; return; }
    for (var i = 0; i < 3; i++) {
      var v = await ask('Password: ', true);
      if (v === null) return;
      if (v === pw) { S.mode = 'priv'; S.enableFails = 0; return; }
    }
    line('% Bad secrets');
    if (++S.enableFails >= 1) line('(default passwords are a classic.)', 'dim');
  }

  async function bootSeq(fromVty) {
    var id = S.sid;
    if (fromVty) {
      line('[Connection to 192.168.1.1 closed by foreign host]', 'dim');
      line('', '');
      line('... 11 minutes of pinging it from your laptop later ...', 'dim');
      await sleep(900);
      if (!alive(id)) return;
      line('Trying 192.168.1.1 ... Open');
    } else {
      var steps = ['Initializing Hardware ...', '', 'System Bootstrap, Version 16.3.7, RELEASE SOFTWARE (P)',
        'Loading "flash:packages.conf" ...'];
      for (var s of steps) { line(s); await sleep(250); if (!alive(id)) return; }
      var bar = line('');
      for (var b = 0; b < 30; b++) { bar.textContent += '##'; await sleep(40); if (!alive(id)) return; }
      bar.textContent += ' [OK]';
      line('(this normally takes 11 minutes. we skipped that part.)', 'dim');
      line('cisco WS-C3850-48P (MIPS) processor with 4194304K bytes of physical memory.');
      await sleep(300);
    }
    if (S.erased) {
      S.cfg = blankCfg(); S.saved = clone(S.cfg); S.erased = false;
      line('', '');
      line('         --- System Configuration Dialog ---');
      line('');
      var ans = await ask('Would you like to enter the initial configuration dialog? [yes/no]: ');
      if (!alive(id)) return;
      line(/^y/i.test(ans || '') ? '% nobody has ever said yes to this. skipping it anyway.' : '% correct answer.', 'dim');
    } else {
      var lost = dirty();
      S.cfg = clone(S.saved);
      if (lost) line('% your unsaved changes are gone. you forgot to "wr mem". we have all been there.', 'warn');
    }
    S.mode = 'user'; S.hung = false; S.reloadIn = 0;
    await greet(fromVty);
  }

  async function greet(vty) {
    var id = S.sid;
    if (vty) {
      if (S.cfg.banner) line(S.cfg.banner, 'pre');
      line('');
      line('User Access Verification');
      line('');
      for (var i = 0; i < 3; i++) {
        var u = await ask('Username: ');
        if (!alive(id) || u === null) return;
        var p = await ask('Password: ', true);
        if (!alive(id) || p === null) return;
        if (S.cfg.vtyPw && p === S.cfg.vtyPw) { line(''); return; }
        if (!S.cfg.vtyPw) { line('% Login disabled on line 2, until \'password\' is set'); break; }
        line('% Login invalid');
        line('');
      }
      line('% Bad passwords', 'err');
      line('(the classics: cisco / cisco)', 'dim');
      line('[Connection to 192.168.1.1 closed by foreign host]', 'dim');
      await ask('Press RETURN to reconnect');
      if (!alive(id)) return;
      return greet(true);
    }
    line('');
    await ask('Press RETURN to get started!');
    if (!alive(id)) return;
    if (S.cfg.banner) line(S.cfg.banner, 'pre');
  }

  async function endSession() {
    var id = S.sid;
    S.mode = 'user';
    if (S.via === 'console') {
      line('');
      line(S.cfg.hostname + ' con0 is now available');
      line('');
      line('');
      await greet(false);
    } else {
      line('[Connection to 192.168.1.1 closed by foreign host]', 'dim');
      await ask('Press RETURN to reconnect');
      if (!alive(id)) return;
      await greet(true);
    }
  }

  async function reload(args) {
    if (args[0] === 'cancel') {
      if (!S.reloadIn) return line('% No reload is scheduled.');
      S.reloadIn = 0;
      return line('***\n*** --- SHUTDOWN ABORTED ---\n***');
    }
    if (dirty()) {
      var save = await yesNo('System configuration has been modified. Save? [yes/no]: ');
      if (save) { S.saved = clone(S.cfg); line('Building configuration...\n[OK]'); }
    }
    if (args[0] === 'in') {
      var m = parseInt(args[1], 10);
      if (!m) return line('% Incomplete command.');
      line('Reload scheduled in ' + m + ' minutes by ' + (S.via === 'console' ? 'console' : 'admin on vty1'));
      if (!(await confirm('Proceed with reload? [confirm]'))) return line('% reload aborted');
      S.reloadIn = m;
      return line('(smart. this is how you avoid driving to the datacenter.)', 'dim');
    }
    if (!(await confirm('Proceed with reload? [confirm]'))) return line('% reload aborted');
    line('');
    log('%SYS-5-RELOAD: Reload requested by ' + (S.via === 'console' ? 'console' : 'admin on vty1') + '. Reload Reason: Reload Command.');
    await bootSeq(S.via !== 'console');
  }

  async function debugAll() {
    var go = await yesNo('This may severely impact network performance. Continue? (yes/[no]): ').catch(function () { return false; });
    if (!go) return;
    line('All possible debugging has been turned on');
    var id = S.sid;
    for (var i = 0; i < 60; i++) {
      log(DEBUG[i % DEBUG.length]);
      await sleep(25);
      if (!alive(id)) return;
    }
    line('% the console has stopped responding. the switch is now a space heater.', 'warn');
    S.hung = true;
  }
  var DEBUG = [
    'IP: s=10.10.0.42 (Vlan10), d=255.255.255.255, len 328, rcvd 2',
    'STP: VLAN0001 Gi1/0/4 -> listening',
    'CDP-PA: Packet received from SW-UNDER-DESK on interface GigabitEthernet1/0/4',
    'ARP: rcvd req src 10.10.0.66 bad0.c0de.1337, dst 10.10.0.254 Vlan10',
    'SNMP: Packet received via UDP from 10.10.0.5 on Vlan10 (community: public)',
    'IP: s=10.10.0.42 (Vlan10), d=224.0.0.251, len 92, mDNS. so much mDNS.',
    'DHCPD: DHCPDISCOVER received from client 0100.1122.3344.55 on interface Vlan10',
    'DHCPD: no address pool for 10.10.0.0. (it was the other switch)',
    'STP: VLAN0001 Gi1/0/4 -> learning',
    '%SYS-3-CPUHOG: Task is running for (60000)msecs, more than (2000)msecs (6/6),process = Exec'
  ];

  /* ================= command tables ================= */
  function T(k, h, f, a, ah) { return { k: k, kt: k.split(' '), h: h, f: f, a: !!a, ah: ah }; }
  function out$(s) { return function () { return s(); }; }

  var SHOW_USER = [
    T('show version', 'System hardware and software status', out$(showVersion)),
    T('show clock', 'Display the system clock', out$(showClock)),
    T('show ip interface brief', 'Brief summary of IP status and configuration', out$(showIpIntBrief)),
    T('show ip route', 'IP routing table', out$(showRoute)),
    T('show cdp neighbors', 'CDP neighbor entries', out$(showCdp)),
    T('show arp', 'ARP table', out$(showArp)),
    T('show users', 'Display information about terminal lines', out$(showUsers)),
    T('show history', 'Display the session command history', function () { return S.hist.map(function (h) { return '  ' + h; }).join('\n'); })
  ];
  var SHOW_PRIV = SHOW_USER.concat([
    T('show running-config', 'Current operating configuration', function () { return runningConfig(S.cfg); }),
    T('show startup-config', 'Contents of startup configuration', function () {
      return S.erased ? 'startup-config is not present' : runningConfig(S.saved, true);
    }),
    T('show interfaces', 'Interface status and configuration', function (a) {
      var r = showInterfaces(a);
      if (r === null) { line('% Invalid input detected at \'^\' marker.'); return; }
      return r;
    }, true, ['WORD', 'Interface name, e.g. gi1/0/4']),
    T('show interfaces status', 'Show interface line status', out$(showIntStatus)),
    T('show vlan brief', 'VTP all VLAN status in brief', out$(showVlanBrief)),
    T('show spanning-tree', 'Spanning tree topology', out$(showStp)),
    T('show mac address-table', 'MAC forwarding table', out$(showMac)),
    T('show logging', 'Show the contents of logging buffers', out$(showLogging)),
    T('show processes cpu', 'Show CPU usage per process', out$(showCpu)),
    T('show environment', 'Environmental monitor statistics', out$(showEnv)),
    T('show license', 'Show license information', out$(showLicense)),
    T('show tech-support', 'Show system information for Tech-Support', out$(showTech))
  ]);

  var COMMON_EXEC = [
    T('ping', 'Send echo messages', ping, true, ['WORD', 'Ping destination address or hostname']),
    T('traceroute', 'Trace route to destination', traceroute, true, ['WORD', 'Trace route to destination address or hostname']),
    T('terminal length', 'Set number of lines on a screen', function () {}, true, ['<0-512>', 'Number of lines on screen (0 for no pausing)']),
    T('exit', 'Exit from the EXEC', endSession),
    T('logout', 'Exit from the EXEC', endSession),
    T('quit', 'Exit from the EXEC', endSession)
  ];
  var USER = COMMON_EXEC.concat(SHOW_USER, [
    T('enable', 'Turn on privileged commands', enable)
  ]);
  var PRIV = COMMON_EXEC.concat(SHOW_PRIV, [
    T('enable', 'Turn on privileged commands', function () {}),
    T('disable', 'Turn off privileged commands', function () { S.mode = 'user'; }),
    T('configure terminal', 'Configure from the terminal', function () {
      line('Enter configuration commands, one per line.  End with CNTL/Z.');
      S.mode = 'config';
    }),
    T('copy running-config startup-config', 'Copy from current system configuration', async function () {
      var v = await ask('Destination filename [startup-config]? ');
      if (v === null) return;
      line('Building configuration...');
      await sleep(500);
      S.saved = clone(S.cfg); S.erased = false;
      line('[OK]');
    }),
    T('write', 'Write running configuration to memory', function () { S.saved = clone(S.cfg); S.erased = false; line('Building configuration...\n[OK]'); }),
    T('write memory', 'Write to NV memory', function () { S.saved = clone(S.cfg); S.erased = false; line('Building configuration...\n[OK]'); }),
    T('write erase', 'Erase NV memory', eraseStartup),
    T('erase startup-config', 'Erase contents of configuration memory', eraseStartup),
    T('reload', 'Halt and perform a cold restart', reload),
    T('reload in', 'Reload after a time interval', function (a) { return reload(['in'].concat(a)); }, true, ['Delay', 'Delay before reload (mmm or hhh:mm)']),
    T('reload cancel', 'Cancel pending reload', function () { return reload(['cancel']); }),
    T('debug all', 'Enable all debugging', debugAll),
    T('undebug all', 'Disable all debugging', function () { line('All possible debugging has been turned off'); }),
    T('no debug all', 'Disable all debugging', function () { line('All possible debugging has been turned off'); }),
    T('terminal monitor', 'Copy debug output to the current terminal line', function () { line('% you will now see every log message. godspeed.', 'dim'); }),
    T('clear counters', 'Clear counters on one or all interfaces', async function () {
      if (await confirm('Clear "show interface" counters on all interfaces [confirm]')) {
        log('%CLEAR-5-COUNTERS: Clear counter on all interfaces by ' + (S.via === 'console' ? 'console' : 'admin on vty1'));
        line('(the CRC errors on Gi1/0/4 will be back in 5 minutes.)', 'dim');
      }
    })
  ]);
  async function eraseStartup() {
    if (!(await confirm('Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]'))) return;
    line('[OK]');
    line('Erase of nvram: complete');
    log('%SYS-7-NV_BLOCK_INIT: Initialized the geometry of nvram');
    line('(hope you have a backup. you do not have a backup.)', 'dim');
    S.erased = true;
  }

  var MODE_END = [
    T('end', 'Exit from configure mode', function () { S.mode = 'priv'; log('%SYS-5-CONFIG_I: Configured from ' + (S.via === 'console' ? 'console by console' : 'console by admin on vty1 (10.10.0.99)')); }),
    T('exit', 'Exit from current mode', function () { S.mode = S.mode === 'config' ? 'priv' : 'config'; if (S.mode === 'priv') log('%SYS-5-CONFIG_I: Configured from console by console'); })
  ];

  function say(msg) { return function () { line(msg, 'dim'); }; }

  var CONFIG = MODE_END.concat([
    T('hostname', 'Set system\'s network name', function (a) {
      if (!a[0]) return line('% Incomplete command.');
      S.cfg.hostname = a[0].slice(0, 63);
    }, true, ['WORD', 'This system\'s network name']),
    T('interface', 'Select an interface to configure', function (a) {
      var n = ifName(a);
      if (!n) return line('% Invalid input detected at \'^\' marker.');
      var i = getIf(n);
      if (!i && /^Vlan\d+$/.test(n)) {
        i = IF(n, { l3: true, link: true });
        S.cfg.ifs.push(i);
        log('%LINK-3-UPDOWN: Interface ' + n + ', changed state to up');
      }
      if (!i) return line('% Invalid input detected at \'^\' marker.');
      S.iface = i.name; S.mode = 'if';
    }, true, ['WORD', 'Interface, e.g. gi1/0/1, te1/1/1, vlan 10']),
    T('vlan', 'Vlan commands', function (a) {
      var v = parseInt(a[0], 10);
      if (!(v >= 1 && v <= 4094)) return line('% Invalid input detected at \'^\' marker.');
      if (v >= 1002 && v <= 1005) return line('% Default VLAN ' + v + ' may not have its name changed. (token ring is eternal)');
      if (!S.cfg.vlans[v]) S.cfg.vlans[v] = 'VLAN' + z(v, 4);
      S.vlan = v; S.mode = 'vlan';
      if (v === 1) line('(VLAN 1. the one everybody says never to use. and then uses.)', 'dim');
    }, true, ['<1-4094>', 'ISL VLAN IDs 1-1005']),
    T('no vlan', 'Delete a VLAN', function (a) {
      var v = parseInt(a[0], 10);
      if (v === 1) return line('%Default VLAN 1 may not be deleted.');
      delete S.cfg.vlans[v];
    }, true),
    T('router ospf', 'Open Shortest Path First (OSPF)', function (a) {
      if (!a[0]) return line('% Incomplete command.');
      if (!S.cfg.ospf) S.cfg.ospf = { id: a[0], nets: [] };
      S.proto = 'ospf'; S.mode = 'router';
    }, true, ['<1-65535>', 'Process ID']),
    T('router eigrp', 'Enhanced Interior Gateway Routing Protocol (EIGRP)', function (a) {
      if (!a[0]) return line('% Incomplete command.');
      if (!S.cfg.eigrp) S.cfg.eigrp = { id: a[0], nets: [] };
      S.proto = 'eigrp'; S.mode = 'router';
      line('(EIGRP: works great, as long as every box you ever buy is Cisco.)', 'dim');
    }, true, ['<1-65535>', 'Autonomous System']),
    T('router rip', 'Routing Information Protocol (RIP)', function () {
      S.cfg.rip = true; S.proto = 'rip'; S.mode = 'router';
      line('(RIP. in this economy? max hop count is 15 and you have 16 problems.)', 'dim');
    }),
    T('router bgp', 'Border Gateway Protocol (BGP)', function (a) {
      if (!a[0]) return line('% Incomplete command.');
      if (!S.cfg.bgp) S.cfg.bgp = { as: a[0], lines: [] };
      S.proto = 'bgp'; S.mode = 'router';
      line('(BGP: the internet runs on this, a handshake, and hope.)', 'dim');
    }, true, ['<1-4294967295>', 'Autonomous system number']),
    T('ip route', 'Establish static routes', function (a) {
      if (a.length < 3) return line('% Incomplete command.');
      S.cfg.routes.push(a.slice(0, 3).join(' '));
      if (/^null0$/i.test(a[2])) line('(packets sent here will be lovingly discarded.)', 'dim');
    }, true, ['A.B.C.D', 'Destination prefix']),
    T('no ip route', 'Remove a static route', function (a) {
      var k = a.slice(0, 3).join(' ');
      if (k.indexOf('0.0.0.0 0.0.0.0') === 0) line('(you just removed the default route. the internet says goodbye.)', 'dim');
      S.cfg.routes = S.cfg.routes.filter(function (x) { return x !== k; });
    }, true),
    T('no ip domain-lookup', 'Disable IP Domain Name System hostname translation', function () {
      S.cfg.domainLookup = false;
      line('(good. no more 30 seconds of "Translating..." every time you typo.)', 'dim');
    }),
    T('no ip domain lookup', 'Disable IP Domain Name System hostname translation', function () {
      S.cfg.domainLookup = false;
      line('(good. no more 30 seconds of "Translating..." every time you typo.)', 'dim');
    }),
    T('ip domain-lookup', 'Enable IP Domain Name System hostname translation', function () { S.cfg.domainLookup = true; line('(why would you do this to yourself)', 'dim'); }),
    T('ip domain lookup', 'Enable IP Domain Name System hostname translation', function () { S.cfg.domainLookup = true; line('(why would you do this to yourself)', 'dim'); }),
    T('ip http server', 'Enable HTTP server', function () { S.cfg.http = true; line('(the web UI. a brave choice.)', 'dim'); }),
    T('no ip http server', 'Disable HTTP server', function () { S.cfg.http = false; line('(good.)', 'dim'); }),
    T('enable password', 'Assign the privileged level password', function (a) {
      if (!a[0]) return line('% Incomplete command.');
      S.cfg.enablePw = a.join(' ');
      line('% Converting to a secret. Please use "enable secret" in the future.', 'dim');
      line('(just kidding. it is stored in plain text. it is not 1998. use "enable secret".)', 'dim');
    }, true, ['LINE', 'The UNENCRYPTED (cleartext) \'enable\' password']),
    T('enable secret', 'Assign the privileged level secret', function (a) {
      if (!a[0]) return line('% Incomplete command.');
      S.cfg.enableSecret = a.join(' ');
      if (S.cfg.enablePw) line('% The enable password you have chosen is the same as your enable secret.\n(it is not, but now the old one is ignored. good.)', 'dim');
    }, true, ['LINE', 'The UNENCRYPTED (cleartext) \'enable\' secret']),
    T('service password-encryption', 'Encrypt system passwords', function () {
      S.cfg.pwEnc = true;
      line('(type 7. reversible by any website in 0.2 seconds. but it does stop shoulder surfing.)', 'dim');
    }),
    T('no service password-encryption', 'Encrypt system passwords', function () { S.cfg.pwEnc = false; }),
    T('username', 'Establish User Name Authentication', function (a) {
      if (!a[0]) return line('% Incomplete command.');
      if (S.cfg.users.indexOf(a[0]) < 0) S.cfg.users.push(a[0]);
      if (/^(admin|cisco)$/i.test(a[0])) line('(the first two usernames every scanner on the internet tries.)', 'dim');
    }, true, ['WORD', 'User name']),
    T('snmp-server community', 'Enable SNMP; set community string and access privs', function (a) {
      if (!a[0]) return line('% Incomplete command.');
      S.cfg.snmp = a[0];
      if (/^public$/i.test(a[0])) line('("public". bold.)', 'dim');
      else if (/^private$/i.test(a[0])) line('("private". bolder. and probably RW.)', 'dim');
    }, true, ['WORD', 'SNMP community string']),
    T('ntp server', 'Configure NTP server', function (a) {
      if (!a[0]) return line('% Incomplete command.');
      S.cfg.ntp = a[0];
      line('(the clock will still say 1993 until it syncs. if it ever syncs.)', 'dim');
    }, true, ['A.B.C.D', 'IP address of peer']),
    T('banner motd', 'Set Message of the Day banner', function (a, raw) {
      var m = raw.match(/banner\s+motd\s+(\S)([\s\S]*)\1\s*$/i);
      if (!m) return line('% Incomplete command. (one-line form: banner motd #your text#)');
      S.cfg.banner = '\n' + m[2] + '\n';
    }, true, ['LINE', 'c banner-text c, where \'c\' is a delimiting character']),
    T('spanning-tree mode', 'Spanning tree operating mode', function (a) {
      var v = (a[0] || '').toLowerCase();
      if (!/^(pvst|rapid-pvst|mst)$/.test(v)) return line('% Invalid input detected at \'^\' marker.');
      S.cfg.stp = v;
      line(v === 'rapid-pvst' ? '(good. converging in 1 second instead of 50.)' : v === 'mst' ? '(MST. hope everyone agrees on the region name.)' : '(classic PVST. 50 seconds of listening and learning per change.)', 'dim');
    }, true, ['pvst | rapid-pvst | mst', 'Spanning tree mode']),
    T('no spanning-tree vlan', 'Disable spanning tree on a VLAN', function (a) {
      if (!a[0]) return line('% Incomplete command.');
      S.cfg.stpOff.push(a[0]);
      line('(spanning tree disabled on VLAN ' + a[0] + '. the broadcast storm will begin shortly.)', 'warn');
      setTimeout(function () {
        if (!S) return;
        for (var i = 0; i < 4; i++) log('%SW_MATM-4-MACFLAP_NOTIF: Host dead.beef.cafe in vlan ' + a[0] + ' is flapping between port Gi1/0/2 and port Gi1/0/4');
      }, 1200);
    }, true, ['WORD', 'vlan range']),
    T('crypto key generate rsa', 'Generate RSA keys', async function () {
      line('The name for the keys will be: ' + S.cfg.hostname + '.corp.local');
      var bits = parseInt(await ask('How many bits in the modulus [1024]: '), 10) || 1024;
      if (bits < 2048) line('(' + bits + ' bits. it is not 1999 anymore. try 2048.)', 'dim');
      line('% Generating ' + bits + ' bit RSA keys, keys will be non-exportable...');
      await sleep(bits >= 4096 ? 2500 : 900);
      line('[OK] (elapsed time was ' + (bits >= 4096 ? 47 : 1) + ' seconds)');
      log('%SSH-5-ENABLED: SSH 2.0 has been enabled');
    }),
    T('line vty', 'Virtual terminal', function () { S.mode = 'line'; S.lineType = 'vty'; }, true, ['<0-15>', 'First Line number']),
    T('line console', 'Primary terminal line', function () { S.mode = 'line'; S.lineType = 'con'; }, true, ['<0-0>', 'First Line number']),
    T('do', 'To run exec commands in config mode', function () {}, true, ['LINE', 'Exec Command'])
  ]);

  function curIf() { return getIf(S.iface); }
  function ifCmd(fn) { return function (a, raw) { return fn(curIf(), a, raw); }; }

  var IFMODE = MODE_END.concat([
    T('shutdown', 'Shutdown the selected interface', ifCmd(async function (i) {
      if (i.shut) return;
      i.shut = true;
      log('%LINK-5-CHANGED: Interface ' + i.name + ', changed state to administratively down');
      log('%LINEPROTO-5-UPDOWN: Line protocol on Interface ' + i.name + ', changed state to down');
      if (!i.uplink) return;
      if (S.via === 'console') return line('(half the building just went offline. the helpdesk phone is ringing.)', 'warn');
      var id = S.sid;
      await sleep(600);
      if (!alive(id)) return;
      line('');
      line('% you shut down the interface you were connected through.', 'warn');
      if (S.reloadIn) {
        line('(' + S.reloadIn + ' minutes later, your "reload in ' + S.reloadIn + '" kicks in and the switch comes back with the saved config. nice save.)', 'dim');
        await bootSeq(true);
      } else {
        line('% someone now has to drive to the datacenter with a console cable.', 'warn');
        line('... 2 hours later ...', 'dim');
        await sleep(900);
        if (!alive(id)) return;
        S.via = 'console';
        S.mode = 'user';
        setTitle();
        line('(you are now on the console. the uplink is still shut. you may want to fix that.)', 'dim');
        await greet(false);
      }
    })),
    T('no shutdown', 'Bring the interface up', ifCmd(async function (i) {
      var wasShut = i.shut;
      i.shut = false;
      if (!wasShut) return;
      var id = S.sid;
      if (i.err) {
        i.err = false;
        log('%LINK-3-UPDOWN: Interface ' + i.name + ', changed state to up');
        await sleep(1300);
        if (!alive(id)) return;
        i.err = true;
        log('%PM-4-ERR_DISABLE: bpduguard error detected on ' + short(i.name) + ', putting ' + short(i.name) + ' in err-disable state');
        line('(the home router is still plugged in.)', 'dim');
        return;
      }
      if (!i.link) {
        if (i.name === 'GigabitEthernet1/0/3') {
          i.link = true;
          log('%LINK-3-UPDOWN: Interface ' + i.name + ', changed state to up');
          await sleep(1000);
          if (!alive(id)) return;
          i.link = false;
          log('%LINK-3-UPDOWN: Interface ' + i.name + ', changed state to down');
          line('(flapping since 2019. it is the cable. it has always been the cable.)', 'dim');
          return;
        }
        log('%LINK-3-UPDOWN: Interface ' + i.name + ', changed state to down');
        line('(nothing is plugged in. nothing has ever been plugged in.)', 'dim');
        return;
      }
      log('%LINK-3-UPDOWN: Interface ' + i.name + ', changed state to up');
      log('%LINEPROTO-5-UPDOWN: Line protocol on Interface ' + i.name + ', changed state to up');
    })),
    T('description', 'Interface specific description', ifCmd(function (i, a) { i.desc = a.join(' ').slice(0, 200); }), true, ['LINE', 'Up to 200 characters describing this interface']),
    T('ip address', 'Set the IP address of an interface', ifCmd(function (i, a) {
      if (!i.l3) return line('% IP addresses may not be configured on L2 links.');
      if (a.length < 2) return line('% Incomplete command.');
      i.ip = a[0] + ' ' + a[1];
      if (a[1] === '255.255.255.255') line('(a /32 on an SVI. lonely.)', 'dim');
    }), true, ['A.B.C.D', 'IP address']),
    T('no ip address', 'Remove the IP address', ifCmd(function (i) { i.ip = ''; })),
    T('switchport mode access', 'Set trunking mode to ACCESS unconditionally', ifCmd(function (i) { if (i.l3) return line('% Invalid input detected at \'^\' marker.'); i.mode = 'access'; })),
    T('switchport mode trunk', 'Set trunking mode to TRUNK unconditionally', ifCmd(function (i) { if (i.l3) return line('% Invalid input detected at \'^\' marker.'); i.mode = 'trunk'; })),
    T('switchport access vlan', 'Set VLAN when interface is in access mode', ifCmd(function (i, a) {
      var v = parseInt(a[0], 10);
      if (!v) return line('% Incomplete command.');
      i.vlan = v;
      if (!S.cfg.vlans[v]) { S.cfg.vlans[v] = 'VLAN' + z(v, 4); line('% Access VLAN does not exist. Creating vlan ' + v); }
    }), true, ['<1-4094>', 'VLAN ID of the VLAN when this port is in access mode']),
    T('switchport trunk allowed vlan', 'Set allowed VLANs when interface is in trunking mode', ifCmd(function (i, a) {
      if (!a[0]) return line('% Incomplete command.');
      var w = a[0].toLowerCase();
      if (w === 'add') { i.allowed = (i.allowed ? i.allowed + ',' : '') + (a[1] || ''); return; }
      if (w === 'remove') { var rm = (a[1] || '').split(','); i.allowed = i.allowed.split(',').filter(function (v) { return rm.indexOf(v) < 0; }).join(','); return; }
      if (w === 'all') { i.allowed = ''; return; }
      var old = i.allowed;
      i.allowed = a[0];
      if (old && i.mode === 'trunk') {
        var gone = old.split(',').filter(function (v) { return a[0].split(',').indexOf(v) < 0; });
        if (gone.length) {
          line('% you replaced the allowed list instead of adding to it.', 'warn');
          line('% VLANs ' + gone.join(',') + ' just went dark on ' + short(i.name) + '. (you meant "switchport trunk allowed vlan add")', 'warn');
          log('%LINEPROTO-5-UPDOWN: Line protocol on Interface Vlan' + gone[0] + ', changed state to down');
        }
      }
    }), true, ['WORD', 'VLAN IDs of the allowed VLANs (or add | remove | all)']),
    T('switchport nonegotiate', 'Device will not engage in negotiation protocol on this interface', ifCmd(function () { line('(DTP off. good. nobody should be negotiating anything with you.)', 'dim'); })),
    T('duplex', 'Configure duplex operation', ifCmd(function (i, a) {
      var v = (a[0] || '').toLowerCase();
      if (!/^(auto|full|half)$/.test(v)) return line('% Invalid input detected at \'^\' marker.');
      i.duplex = v;
      if (v === 'half') line('(half duplex. what year is it?)', 'dim');
      if (v === 'full' && i.name === 'GigabitEthernet1/0/4') line('(now the far side is half and you are full. enjoy your late collisions.)', 'dim');
    }), true, ['auto | full | half', 'Duplex mode']),
    T('speed', 'Configure speed operation', ifCmd(function (i, a) {
      var v = (a[0] || '').toLowerCase();
      if (!/^(auto|10|100|1000|10000)$/.test(v)) return line('% Invalid input detected at \'^\' marker.');
      if (/^Ten/.test(i.name) && v === '10000') { i.speed = '10000'; return line('(it was a bad SFP the whole time. 10G at last.)', 'dim'); }
      i.speed = v;
      if (v === '10') line('(10 Mbps. retro.)', 'dim');
    }), true, ['auto | 10 | 100 | 1000', 'Speed']),
    T('spanning-tree portfast', 'Portfast on the interface', ifCmd(function (i) {
      i.portfast = true;
      line('%Warning: portfast should only be enabled on ports connected to a single host.\n Connecting a switch or hub to this port while portfast is on can cause a temporary bridging loop.\n (someone will connect a switch to this port.)');
    })),
    T('spanning-tree bpduguard enable', 'Enable BPDU guard for this interface', ifCmd(function () { line('(good. now the home routers get err-disabled instead of the whole floor.)', 'dim'); })),
    T('channel-group', 'Etherchannel/port bundling configuration', ifCmd(function (i, a) {
      if (!a[0]) return line('% Incomplete command.');
      line('Creating a port-channel interface Port-channel ' + a[0]);
      line('(one member will stay suspended forever because the far side is set to "on".)', 'dim');
    }), true, ['<1-48>', 'Channel group number']),
    T('do', 'To run exec commands in config mode', function () {}, true)
  ]);

  var ROUTER = MODE_END.concat([
    T('network', 'Enable routing on an IP network', async function (a) {
      if (!a[0]) return line('% Incomplete command.');
      var p = S.proto, id = S.sid;
      if (p === 'ospf') {
        var ai = a.indexOf('area');
        if (ai < 0 || !a[ai + 1]) return line('% Incomplete command.');
        S.cfg.ospf.nets.push(a.join(' '));
        if (a[ai + 1] !== '0' && a[ai + 1] !== '0.0.0.0' && !S.cfg.ospf.nets.some(function (n) { return / area (0|0\.0\.0\.0)$/.test(n); })) {
          return line('(area ' + a[ai + 1] + ' with no area 0. every area has to touch the backbone.)', 'dim');
        }
        await sleep(1000); if (!alive(id)) return;
        log('%OSPF-5-ADJCHG: Process ' + S.cfg.ospf.id + ', Nbr 10.0.0.1 on GigabitEthernet1/0/1 from EXSTART to EXSTART');
        line('(stuck in EXSTART. it is MTU. it is always MTU.)', 'dim');
        await sleep(1200); if (!alive(id)) return;
        log('%OSPF-5-ADJCHG: Process ' + S.cfg.ospf.id + ', Nbr 10.0.0.1 on GigabitEthernet1/0/1 from LOADING to FULL, Loading Done');
      } else if (p === 'bgp') {
        S.cfg.bgp.lines.push('network ' + a.join(' '));
        if (a[0] === '0.0.0.0') line('(congratulations, you are now the default route for the internet. see: every BGP leak ever.)', 'warn');
      } else if (p === 'eigrp') {
        S.cfg.eigrp.nets.push(a.join(' '));
        await sleep(900); if (!alive(id)) return;
        log('%DUAL-5-NBRCHANGE: EIGRP-IPv4 ' + S.cfg.eigrp.id + ': Neighbor 10.0.0.1 (GigabitEthernet1/0/1) is up: new adjacency');
      } else {
        line('(RIP will now tell its neighbors everything it knows. every 30 seconds. forever.)', 'dim');
      }
    }, true, ['A.B.C.D', 'Network number']),
    T('neighbor', 'Specify a neighbor router', async function (a) {
      if (S.proto !== 'bgp') return line('% Invalid input detected at \'^\' marker.');
      if (a.length < 3) return line('% Incomplete command.');
      S.cfg.bgp.lines.push('neighbor ' + a.join(' '));
      var id = S.sid;
      await sleep(1200); if (!alive(id)) return;
      log('%BGP-5-ADJCHANGE: neighbor ' + a[0] + ' Up');
      if (a[2] === S.cfg.bgp.as) line('(iBGP. remember the full mesh. or a route reflector. or regret.)', 'dim');
    }, true, ['A.B.C.D', 'Neighbor address']),
    T('router-id', 'router-id for this process', function () { line('(the router-id only changes after "clear ip ospf process". nobody remembers this.)', 'dim'); }, true, ['A.B.C.D', 'Router ID in IP address format']),
    T('passive-interface', 'Suppress routing updates on an interface', function () {}, true, ['WORD', 'Interface']),
    T('redistribute', 'Redistribute information from another routing protocol', function (a) {
      line('(redistributing ' + (a[0] || 'something') + '. a routing loop is now one bad metric away.)', 'dim');
    }, true, ['WORD', 'Protocol']),
    T('version', 'Set routing protocol version', function () {}, true),
    T('do', 'To run exec commands in config mode', function () {}, true)
  ]);

  var LINEMODE = MODE_END.concat([
    T('password', 'Set a password', function (a) {
      if (!a[0]) return line('% Incomplete command.');
      if (S.lineType === 'vty') S.cfg.vtyPw = a.join(' ');
      else line('(a console password. someone will lose it and have to do password recovery.)', 'dim');
    }, true, ['LINE', 'The UNENCRYPTED (cleartext) line password']),
    T('login', 'Enable password checking', function () {}),
    T('login local', 'Local password checking', function () { if (!S.cfg.users.length) line('(no usernames are configured. you are about to lock yourself out.)', 'warn'); }),
    T('transport input', 'Define which protocols to use when connecting to the terminal server', function (a) {
      var v = (a[0] || '').toLowerCase();
      if (!/^(ssh|telnet|all|none)$/.test(v)) return line('% Invalid input detected at \'^\' marker.');
      S.cfg.vtyTransport = v;
      line({ telnet: '(telnet. passwords now travel the network in plain text.)', ssh: '(ssh. good.)', all: '("all". sure, why not.)', none: '(none. a very secure switch nobody can manage.)' }[v], 'dim');
    }, true, ['ssh | telnet | all | none', 'Protocol']),
    T('exec-timeout', 'Set the EXEC timeout', function (a) {
      S.cfg.execTimeout = a.join(' ');
      if (a[0] === '0' && (a[1] || '0') === '0') line('(sessions will never time out. the intern\'s vty from 3 weeks ago thanks you.)', 'dim');
    }, true, ['<0-35791>', 'Timeout in minutes']),
    T('logging synchronous', 'Synchronized message output', function () { line('(the single best command in IOS.)', 'dim'); }),
    T('do', 'To run exec commands in config mode', function () {}, true)
  ]);

  var VLANMODE = MODE_END.concat([
    T('name', 'Ascii name of the VLAN', function (a) {
      if (!a[0]) return line('% Incomplete command.');
      S.cfg.vlans[S.vlan] = a[0].slice(0, 32);
    }, true, ['WORD', 'The ascii name for the VLAN']),
    T('do', 'To run exec commands in config mode', function () {}, true)
  ]);

  var TABLES = { user: USER, priv: PRIV, config: CONFIG, if: IFMODE, router: ROUTER, line: LINEMODE, vlan: VLANMODE };
  var WORDS = {
    show: 'Show running system information', ip: 'IP information', interfaces: 'Interface status and configuration',
    configure: 'Enter configuration mode', copy: 'Copy from one file to another', write: 'Write running configuration to memory',
    reload: 'Halt and perform a cold restart', debug: 'Debugging functions', undebug: 'Disable debugging functions',
    terminal: 'Set terminal line parameters', clear: 'Reset functions', router: 'Enable a routing process',
    no: 'Negate a command or set its defaults', 'spanning-tree': 'Spanning Tree Subsystem', switchport: 'Set switching mode characteristics',
    line: 'Configure a terminal line', enable: 'Modify enable password parameters', service: 'Modify use of network based services',
    'snmp-server': 'Modify SNMP engine parameters', ntp: 'Configure NTP', banner: 'Define a login banner', crypto: 'Encryption module',
    cdp: 'CDP information', mac: 'MAC configuration', processes: 'Active process statistics', erase: 'Erase a filesystem',
    vlan: 'VTP VLAN status', mode: 'Set trunking mode of the interface', access: 'Set access mode characteristics of the interface',
    trunk: 'Set trunking characteristics of the interface', key: 'Long term key operations', generate: 'Generate new keys',
    'domain-lookup': 'Enable IP Domain Name System hostname translation', domain: 'IP DNS Resolver', http: 'HTTP server configuration',
    'running-config': 'Copy from current system configuration', address: 'Set the IP address of an interface', route: 'Establish static routes',
    interface: 'Interface status and configuration', brief: 'Brief summary of IP status and configuration'
  };

  /* ================= parser ================= */
  function tokenize(s) {
    var re = /\S+/g, m, r = [];
    while ((m = re.exec(s))) r.push({ t: m[0], pos: m.index });
    return r;
  }
  function match(table, toks) {
    var full = [], partial = false, depth = 0;
    table.forEach(function (e) {
      var kt = e.kt, i;
      for (i = 0; i < kt.length; i++) {
        if (i >= toks.length) { partial = true; return; }
        if (kt[i].indexOf(toks[i].t.toLowerCase()) !== 0) { if (i > depth) depth = i; return; }
      }
      if (toks.length > kt.length && !e.a) { if (kt.length > depth) depth = kt.length; return; }
      var ex = 0;
      for (i = 0; i < kt.length; i++) if (kt[i] === toks[i].t.toLowerCase()) ex++;
      full.push({ e: e, n: kt.length, ex: ex });
    });
    if (!full.length) return { err: partial ? 'incomplete' : 'invalid', depth: depth };
    full.sort(function (a, b) { return b.n - a.n || b.ex - a.ex; });
    if (full.length > 1 && full[0].n === full[1].n && full[0].ex === full[1].ex) return { err: 'ambiguous' };
    return { e: full[0].e, args: toks.slice(full[0].n).map(function (t) { return t.t; }) };
  }
  function tableFor(toks) {
    var t = TABLES[S.mode];
    if (S.mode !== 'user' && S.mode !== 'priv' && toks.length && toks[0].t.toLowerCase() === 'do') return { table: PRIV, toks: toks.slice(1), isDo: true };
    return { table: t, toks: toks };
  }
  function caret(p, toks, depth, raw) {
    var pos = depth < toks.length ? toks[depth].pos : raw.length;
    line(' '.repeat(p.length + pos) + '^');
    line('% Invalid input detected at \'^\' marker.');
  }
  function filter(text, pipe) {
    var m = pipe.match(/^(\S+)\s*(.*)$/);
    if (!m) return text;
    var how = m[1].toLowerCase(), re;
    try { re = new RegExp(m[2], 'i'); } catch (e) { re = new RegExp(m[2].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); }
    var lines = text.split('\n');
    if ('include'.indexOf(how) === 0) return lines.filter(function (l) { return re.test(l); }).join('\n');
    if ('exclude'.indexOf(how) === 0) return lines.filter(function (l) { return !re.test(l); }).join('\n');
    if ('begin'.indexOf(how) === 0) { var i = lines.findIndex(function (l) { return re.test(l); }); return i < 0 ? '' : lines.slice(i).join('\n'); }
    if ('section'.indexOf(how) === 0) {
      var outL = [], on = false;
      lines.forEach(function (l) { if (!/^\s/.test(l)) on = re.test(l); if (on) outL.push(l); });
      return outL.join('\n');
    }
    return null;
  }

  async function dispatch(raw, p) {
    var bar = raw.indexOf('|'), pipe = null, left = raw;
    if (bar > -1) { pipe = raw.slice(bar + 1).trim(); left = raw.slice(0, bar); }
    var t = tableFor(tokenize(left));
    if (!t.toks.length) return line('% Incomplete command.');
    var r = match(t.table, t.toks);
    // like real IOS: in a sub-mode (config-if etc.) unknown commands fall back to global config
    if (r.err && !t.isDo && /^(if|router|line|vlan)$/.test(S.mode)) {
      var g = match(CONFIG, t.toks);
      if (!g.err) { S.mode = 'config'; r = g; }
    }
    if (r.err === 'ambiguous') return line('% Ambiguous command:  "' + left.trim() + '"');
    if (r.err === 'incomplete') return line('% Incomplete command.');
    if (r.err === 'invalid') {
      if ((S.mode === 'user' || S.mode === 'priv') && t.toks.length === 1 && !pipe) return translating(t.toks[0].t);
      return caret(p, t.toks, r.depth, left);
    }
    var res = await r.e.f(r.args, raw.trim());
    if (typeof res === 'string') {
      if (pipe) {
        var f = filter(res, pipe);
        if (f === null) return caret(p, tokenize(raw), tokenize(raw).length - 1, raw);
        res = f;
      }
      if (res) line(res, 'pre');
    }
  }

  /* ================= help (?) and tab ================= */
  function nextWords(text) {
    var endsSpace = /\s$/.test(text) || text === '';
    var t = tableFor(tokenize(text));
    var toks = t.toks;
    if (t.isDo && !toks.length && !endsSpace) return { rows: [['do', 'To run exec commands in config mode']], partial: 'do' };
    var n = endsSpace ? toks.length : toks.length - 1;
    var part = endsSpace ? '' : toks[toks.length - 1].t.toLowerCase();
    var seen = {}, rows = [], cr = false;
    t.table.forEach(function (e) {
      for (var i = 0; i < n; i++) {
        if (i >= e.kt.length) { if (e.a) { if (e.ah && !seen[e.ah[0]] && i === e.kt.length) { seen[e.ah[0]] = 1; rows.push(e.ah); } cr = true; } return; }
        if (e.kt[i].indexOf(toks[i].t.toLowerCase()) !== 0) return;
      }
      if (n === e.kt.length) {
        if (endsSpace) { if (e.a && e.ah && !seen[e.ah[0]]) { seen[e.ah[0]] = 1; rows.push(e.ah); } cr = true; }
        return;
      }
      var k = e.kt[n];
      if (k.indexOf(part) !== 0 || seen[k]) return;
      seen[k] = 1;
      rows.push([k, n === e.kt.length - 1 ? e.h : (WORDS[k] || '')]);
    });
    rows.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
    if (endsSpace && cr) rows.push(['<cr>', '']);
    return { rows: rows, partial: part, endsSpace: endsSpace };
  }
  function help(text) {
    echo(promptStr(), text + '?');
    var r = nextWords(text);
    if (!r.rows.length) return line('% Unrecognized command');
    if (!r.endsSpace) return line(r.rows.map(function (x) { return x[0]; }).join('  '));
    var w = Math.max.apply(null, r.rows.map(function (x) { return x[0].length; })) + 2;
    line(r.rows.map(function (x) { return '  ' + x[0].padEnd(w) + x[1]; }).join('\n'));
  }
  function tab() {
    var v = input.value;
    if (!v || /\s$/.test(v)) return;
    var r = nextWords(v);
    var words = r.rows.map(function (x) { return x[0]; }).filter(function (k) { return k[0] !== '<' && /^[a-z]/.test(k); });
    if (words.length !== 1) return;
    input.value = v.slice(0, v.length - r.partial.length) + words[0] + ' ';
  }

  /* ================= prompt + input loop ================= */
  var MODES = { user: '>', priv: '#', config: '(config)#', if: '(config-if)#', router: '(config-router)#', line: '(config-line)#', vlan: '(config-vlan)#' };
  function promptStr() { return S.cfg.hostname + (MODES[S.mode] || '>'); }
  function setTitle() { title.textContent = S.cfg.hostname + ' — ' + (S.via === 'console' ? 'console' : S.via + ' 192.168.1.1'); }
  function ready() {
    if (!S || S.pending) return;
    S.busy = false;
    ps.textContent = promptStr();
    setTitle();
    form.hidden = false;
    scrollEnd();
    focusInput();
  }

  async function exec(raw) {
    var p = promptStr(), id = S.sid;
    var cmd = raw.trim();
    if (!S.hung && cmd.slice(-1) === '?') {
      var before = raw.slice(0, raw.lastIndexOf('?'));
      help(before);
      input.value = before;
      return ready();
    }
    echo(p, raw);
    if (S.hung) {
      if (/^(u|un|und|undeb|undebug|no\s+debug)\s+al?l?$/i.test(cmd)) {
        S.hung = false;
        line('All possible debugging has been turned off');
        line('(you typed "u all" blind. respect.)', 'dim');
      } else {
        for (var j = 0; j < 3; j++) log(DEBUG[(Math.random() * DEBUG.length) | 0]);
      }
      return ready();
    }
    if (!cmd || cmd[0] === '!') return ready();
    S.hist.push(cmd); S.hi = S.hist.length;
    S.busy = true; S.cancel = false;
    form.hidden = true;
    screen.focus({ preventScroll: true });
    try { await dispatch(raw, p); }
    catch (e) { line('% internal error: ' + e.message); }
    if (!alive(id)) return;
    ready();
  }

  async function start(via) {
    out.textContent = '';
    newSession(via);
    var id = S.sid;
    form.hidden = true;
    setTitle();
    if (via === 'console') {
      line('Initializing Hardware ...', 'dim');
      await sleep(300);
      if (!alive(id)) return;
      line('CORE-SW1 con0 is now available', 'dim');
      await greet(false);
    } else {
      line('Trying 192.168.1.1 ... Open');
      if (via === 'ssh') line('(ssh. good. but the transport on this box is still telnet.)', 'dim');
      await greet(true);
    }
    if (!alive(id)) return;
    line('(type ? for help. ' + (via === 'console' ? 'try "en" to enable.' : 'try "en" to enable.') + ')', 'dim');
    ready();
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!S) return;
    var v = input.value;
    input.value = '';
    if (S.pending) return answer(v);
    if (S.busy) return;
    exec(v);
  });
  input.addEventListener('keydown', function (e) {
    if (!S) return;
    if (S.pending) {
      if (e.ctrlKey && /^c$/i.test(e.key)) { e.preventDefault(); answer(null); }
      return;
    }
    if (e.key === '?') { e.preventDefault(); var v = input.value; help(v); input.value = v; return; }
    if (e.key === 'Tab') { e.preventDefault(); tab(); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); S.hi = Math.max(0, S.hi - 1); input.value = S.hist[S.hi] || ''; return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); S.hi = Math.min(S.hist.length, S.hi + 1); input.value = S.hist[S.hi] || ''; return; }
    if (e.ctrlKey && /^[zc]$/i.test(e.key)) {
      e.preventDefault();
      echo(promptStr(), input.value + '^' + e.key.toUpperCase());
      input.value = '';
      if (S.mode !== 'user' && S.mode !== 'priv') { S.mode = 'priv'; log('%SYS-5-CONFIG_I: Configured from console by console'); }
      ready();
    }
  });
  // escape sequence: Ctrl+Shift+6 (and Ctrl+C, because we are nice)
  win.addEventListener('keydown', function (e) {
    if (!S || !S.busy || S.pending) return;
    var esc6 = e.ctrlKey && e.shiftKey && (e.key === '^' || e.key === '6' || e.code === 'Digit6');
    if (esc6 || (e.ctrlKey && /^c$/i.test(e.key))) {
      e.preventDefault();
      if (!esc6) line('(it is Ctrl+Shift+6 on Cisco. but fine.)', 'dim');
      S.cancel = true;
    }
  });
  screen.addEventListener('mouseup', function () {
    if (!form.hidden && !getSelection().toString()) input.focus({ preventScroll: true });
  });

  window.IOS = { open: openWin };
})();
