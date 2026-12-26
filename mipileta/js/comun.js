/* ==========================================================================
   App de dueños Mi pileta — conexión, utilidades y pantalla de ingreso
   (misma cuenta que la videoteca: Supabase de la web)
   ========================================================================== */
var SUPABASE_URL = 'https://jxdvrwjkcluskdaeockt.supabase.co';
var SUPABASE_KEY = 'sb_publishable_exDDyjuvHrCqCGd1i4IHfg_X1HfuSct';
var SITIO = 'https://www.josecarrizoehijos.ar/';
var APP = 'https://mipileta.josecarrizoehijos.ar/';
var BUCKET = 'dp-fotos';
var DEMO = /[?&]demo=1/.test(location.search) || !window.supabase;
var sb = !DEMO ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

var $ = function(s, r){ return (r || document).querySelector(s); };
var $$ = function(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(m){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]; }); }
function peso(n){ return '$' + Math.round(+n || 0).toLocaleString('es-AR'); }
function ymd(d){ return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
function hoy(){ return ymd(new Date()); }
function fechaTxt(f, largo){ var d = new Date(f + 'T12:00'); return d.toLocaleDateString('es-AR', largo ? { weekday:'long', day:'numeric', month:'long' } : { day:'numeric', month:'short' }); }
var DIAS = ['Sin día fijo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
var DN = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
var MES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
function uid(){ return (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(36).slice(2) + Date.now()); }

// Teléfonos argentinos al formato de WhatsApp (549 + área + número)
function waNum(t){
  var d = String(t || '').replace(/\D/g, ''); if(!d) return '';
  if(d.indexOf('54') === 0) d = d.slice(2);
  if(d.charAt(0) === '9' && d.length === 11) d = d.slice(1);
  d = d.replace(/^0/, '');
  var m = d.match(/^(\d{2,4})15(\d+)$/); if(m && m[1].length + m[2].length === 10) d = m[1] + m[2];
  return d.length === 10 ? '549' + d : d;
}
function wa(tel, txt){ return 'https://wa.me/' + waNum(tel) + '?text=' + encodeURIComponent(txt || ''); }

var toastT;
function toast(t){ var e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function(){ e.classList.remove('on'); }, 2800); }

/* ---------- Hoja inferior ---------- */
function sheet(html){
  var s = $('#sheet'); s.classList.remove('sheet--plan'); $('#sheetBody').innerHTML = '<i class="grab"></i><button type="button" class="sheet__x" aria-label="Cerrar" onclick="cerrarSheet()">×</button>' + html;
  s.classList.add('on'); document.body.style.overflow = 'hidden';
  var p = $('.sheet__p', s); p.scrollTop = 0; p.style.transform = '';
  armarArrastreSheet(p);
}
// Bajar la hoja arrastrándola desde arriba (o cuando ya está scrolleada hasta arriba)
function armarArrastreSheet(p){
  if(p.dataset.arrastre) return; p.dataset.arrastre = '1';
  var y0 = null, dy = 0, activo = false;
  p.addEventListener('touchstart', function(e){
    var t = e.touches[0], arriba = t.clientY - p.getBoundingClientRect().top < 64;
    if(e.target.closest('input,textarea,select,[contenteditable]')) { y0 = null; return; }
    y0 = (arriba || p.scrollTop <= 0) ? t.clientY : null; dy = 0; activo = false;
  }, { passive: true });
  p.addEventListener('touchmove', function(e){
    if(y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if(!activo && dy > 8 && p.scrollTop <= 0){ activo = true; p.style.transition = 'none'; }
    if(activo){ if(e.cancelable) e.preventDefault(); p.style.transform = 'translateY(' + Math.max(0, dy) + 'px)'; }
  }, { passive: false });
  p.addEventListener('touchend', function(){
    if(!activo){ y0 = null; return; }
    p.style.transition = ''; activo = false; y0 = null;
    if(dy > 110){ cerrarSheet(); setTimeout(function(){ p.style.transform = ''; }, 350); } else p.style.transform = '';
  });
}
function cerrarSheet(){ $('#sheet').classList.remove('on'); document.body.style.overflow = ''; var p = $('.sheet__p', $('#sheet')); if(p) setTimeout(function(){ p.style.transform = ''; }, 350); }
document.addEventListener('click', function(e){ if(e.target.id === 'sheet') cerrarSheet(); });
document.addEventListener('keydown', function(e){ if(e.key === 'Escape') cerrarSheet(); });

/* ---------- Fotos: achicar antes de subir ---------- */
function achicar(file, max){
  max = max || 1200;
  return new Promise(function(ok, no){
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function(){
      var k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(function(b){ b ? ok(b) : no(new Error('No se pudo leer la foto')); }, 'image/jpeg', .8);
    };
    img.onerror = function(){ no(new Error('No se pudo leer la foto')); };
    img.src = url;
  });
}
// Enlaces firmados de las fotos: duran 7 días y se guardan en el celular, así la foto de la pileta aparece al instante
// (el service worker además guarda la imagen). Se renuevan cuando les quedan menos de 2 días.
var urlCache = {};
var URLS_GUARD = {}; try { URLS_GUARD = JSON.parse(localStorage.getItem('dp_urls') || '{}'); } catch(e){}
function urlGuardada(p){ var x = URLS_GUARD[p]; return x && x[1] > Date.now() + 2 * 864e5 ? x[0] : null; }
function guardarUrls(lista){ var ahora = Date.now(); lista.forEach(function(x){ URLS_GUARD[x[0]] = [x[1], ahora + 7 * 864e5]; });
  var ks = Object.keys(URLS_GUARD); if(ks.length > 300) ks.sort(function(a, b){ return URLS_GUARD[a][1] - URLS_GUARD[b][1]; }).slice(0, ks.length - 300).forEach(function(k){ delete URLS_GUARD[k]; });
  try { localStorage.setItem('dp_urls', JSON.stringify(URLS_GUARD)); } catch(e){} }
function urlsFotos(paths){
  paths = (paths || []).filter(Boolean);
  if(!paths.length) return Promise.resolve([]);
  if(DEMO) return Promise.resolve(paths.map(function(p){ return urlCache[p] || p; }));
  paths.forEach(function(p){ if(!urlCache[p]){ var g = urlGuardada(p); if(g) urlCache[p] = g; } });
  var faltan = paths.filter(function(p){ return !urlCache[p]; });
  var pr = faltan.length ? sb.storage.from(BUCKET).createSignedUrls(faltan, 7 * 86400).then(function(r){
    var nuevas = []; (r.data || []).forEach(function(x){ if(x.signedUrl){ urlCache[x.path] = x.signedUrl; nuevas.push([x.path, x.signedUrl]); } }); guardarUrls(nuevas);
  }) : Promise.resolve();
  return pr.then(function(){ return paths.map(function(p){ return urlCache[p]; }).filter(Boolean); });
}

/* ---------- Pantalla de ingreso ---------- */
function pantallaIngreso(cfg){
  // cfg: { titulo, texto, alEntrar }
  var modo = cfg.modo || 'login';
  var g = $('#gate'), T0 = Date.now(), FALLOS = 0, ESPERA = 0;
  function pintar(){
    g.innerHTML = '<div class="gate__box">' +
      '<img class="logo" src="img/logo.png" alt="José Carrizo e Hijos">' +
      '<h1>' + cfg.titulo + '</h1><p>' + (modo === 'reset' ? 'Te mandamos un mail para crear una contraseña nueva.' : cfg.texto) + '</p>' +
      (modo !== 'reset' ? '<button class="btn-google" type="button" id="gIn"><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continuar con Google</button><div class="o-sep">o con tu email</div>' : '') +
      '<form id="fIn" novalidate>' +
        '<label class="f"><span>Email</span><input name="email" type="email" inputmode="email" autocomplete="email" maxlength="120" required></label>' +
        (modo === 'registro' ? '<label class="f"><span>Celular (opcional)</span><input name="tel" type="tel" autocomplete="tel" placeholder="223 555-1234"></label>' : '') +
        (modo !== 'reset' ? '<label class="f"><span>Contraseña' + (modo === 'registro' ? ' <small>(8 o más, con letras y números)</small>' : '') + '</span><input name="pass" type="password" autocomplete="' + (modo === 'registro' ? 'new-password' : 'current-password') + '" minlength="' + (modo === 'registro' ? 8 : 6) + '" maxlength="72" required></label>' : '') +
        // Trampa para robots: un campo que la gente no ve ni completa
        '<label class="hp" aria-hidden="true">Tu sitio web<input name="web" tabindex="-1" autocomplete="off"></label>' +
        (modo === 'registro' ? '<p class="gate__legal">Al crear tu cuenta aceptás los <a href="terminos.html" target="_blank" rel="noopener">Términos y condiciones</a> y la <a href="privacidad.html" target="_blank" rel="noopener">Política de privacidad</a>.</p>' : '') +
        '<p class="err" id="inErr"></p>' +
        '<button class="btn btn--brand" type="submit">' + (modo === 'registro' ? 'Crear cuenta' : modo === 'reset' ? 'Mandar mail' : 'Ingresar') + '</button>' +
      '</form>' +
      '<p class="gate__sw">' + (modo === 'registro' ? '¿Ya tenés cuenta? <button data-m="login">Ingresá</button>'
        : modo === 'reset' ? '<button data-m="login">Volver</button>'
        : '¿Primera vez? <button data-m="registro">Creá tu cuenta</button> · <button data-m="reset">Olvidé mi contraseña</button>') + '</p>' +
    '</div>';
    g.hidden = false; T0 = Date.now();
    $$('[data-m]', g).forEach(function(b){ b.onclick = function(){ modo = b.dataset.m; pintar(); }; });
    var gb = $('#gIn');
    if(gb) gb.onclick = function(){
      if(DEMO){ $('#inErr').textContent = 'En la vista de muestra no se puede ingresar.'; return; }
      gb.disabled = true;
      sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href.split('#')[0] } }).then(function(r){
        if(r.error){ gb.disabled = false; $('#inErr').textContent = 'No se pudo abrir Google. Probá de nuevo.'; }
      });
    };
    $('#fIn').onsubmit = function(e){
      e.preventDefault();
      var f = e.target, err = $('#inErr'), btn = $('button[type=submit]', f);
      var email = f.email.value.trim().toLowerCase(), pass = f.pass ? f.pass.value : '';
      // Contra spam: si completó el campo trampa o mandó el formulario en menos de 2 segundos, es un robot
      if(f.web && f.web.value){ err.textContent = 'No se pudo enviar.'; return; }
      if(modo === 'registro' && Date.now() - T0 < 2000){ err.textContent = 'Esperá un segundo y probá de nuevo.'; return; }
      if(Date.now() < ESPERA){ err.textContent = 'Muchos intentos seguidos. Probá de nuevo en ' + Math.ceil((ESPERA - Date.now()) / 1000) + ' segundos.'; return; }
      if(!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) || email.length > 120){ err.textContent = 'Revisá el email: tiene que ser como nombre@gmail.com.'; f.email.focus(); return; }
      if(modo === 'registro'){
        if(pass.length < 8 || !/[a-zA-Z]/.test(pass) || !/\d/.test(pass)){ err.textContent = 'La contraseña tiene que tener al menos 8 caracteres, con letras y números.'; f.pass.focus(); return; }
        var tel = f.tel.value.replace(/\D/g, ''); if(tel && (tel.length < 8 || tel.length > 13)){ err.textContent = 'Revisá el celular (con característica, por ejemplo 223 555-1234).'; f.tel.focus(); return; }
      } else if(modo !== 'reset' && pass.length < 6){ err.textContent = 'Revisá la contraseña.'; f.pass.focus(); return; }
      btn.disabled = true; err.textContent = '';
      var volver = location.href.split('#')[0];
      var p = modo === 'login' ? sb.auth.signInWithPassword({ email: email, password: pass })
        : modo === 'registro' ? sb.auth.signUp({ email: email, password: pass, options: { emailRedirectTo: volver, data: { telefono: f.tel.value.replace(/[^\d +-]/g, '').trim() } } })
        : sb.auth.resetPasswordForEmail(email, { redirectTo: APP });
      p.then(function(r){
        btn.disabled = false;
        if(r.error){
          var m = r.error.message || ''; FALLOS++; if(FALLOS >= 5){ ESPERA = Date.now() + 30000; FALLOS = 0; }
          err.textContent = /Invalid login/i.test(m) ? 'Email o contraseña incorrectos.' : /already registered/i.test(m) ? 'Ese email ya tiene cuenta: ingresá.' : /confirm/i.test(m) ? 'Confirmá tu email con el link que te mandamos.' : /rate limit|too many|seconds/i.test(m) ? 'Muchos intentos seguidos. Esperá unos minutos y probá de nuevo.' : /password/i.test(m) ? 'Elegí una contraseña más segura (8 o más, con letras y números).' : /invalid.*email|email.*invalid/i.test(m) ? 'Revisá el email.' : 'No se pudo: ' + m;
          return;
        }
        if(modo === 'reset'){ err.style.color = 'var(--ok)'; err.textContent = 'Listo, revisá tu mail.'; return; }
        if(modo === 'registro' && !r.data.session){ err.style.color = 'var(--ok)'; err.textContent = 'Te mandamos un mail para confirmar tu cuenta. Después volvé a este link.'; return; }
        g.hidden = true; cfg.alEntrar(r.data.session.user);
      });
    };
  }
  pintar();
}
