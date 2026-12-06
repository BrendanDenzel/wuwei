/* Contact form: validation and simple spam protection (honeypot plus minimum fill time) */
(function () {
  'use strict';

  var form = document.querySelector('form[data-form]');
  if (!form) return;

  var CFG = window.WUWEI || {};
  var opened = Date.now();
  var status = document.getElementById('form-status');
  var msg = form.dataset;
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function fields() { return Array.prototype.slice.call(form.querySelectorAll('[data-field]')); }

  function errorFor(input) {
    var v = input.type === 'checkbox' ? input.checked : input.value.trim();
    if (input.required && !v) return input.type === 'checkbox' ? msg.errChecked : msg.errRequired;
    if (input.type === 'email' && v && !EMAIL.test(v)) return msg.errEmail;
    var min = parseInt(input.getAttribute('minlength') || '0', 10);
    if (min && v && v.length < min) return (msg.errShort || '').replace('{n}', min);
    return '';
  }

  function show(input, text) {
    var out = document.getElementById('err-' + input.name);
    if (out) out.textContent = text;
    if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  }

  function validate() {
    var firstBad = null;
    fields().forEach(function (input) {
      var text = errorFor(input);
      show(input, text);
      if (text && !firstBad) firstBad = input;
    });
    if (firstBad) firstBad.focus();
    return !firstBad;
  }

  fields().forEach(function (input) {
    input.addEventListener('blur', function () { show(input, errorFor(input)); });
    input.addEventListener('input', function () {
      if (input.getAttribute('aria-invalid')) show(input, errorFor(input));
    });
  });

  function say(text) { if (status) status.textContent = text; }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!validate()) return;

    // Spam checks. A filled hidden field or a too-fast submit looks like a bot, so pretend it worked
    var trap = form.querySelector('[name="website"]');
    if ((trap && trap.value) || Date.now() - opened < 3000) { say(msg.ok); form.reset(); return; }

    if (!CFG.formEndpoint) { say(msg.unconfigured); return; }

    var btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    say(msg.sending);

    var data = {};
    fields().forEach(function (i) { data[i.name] = i.type === 'checkbox' ? i.checked : i.value.trim(); });
    if (CFG.formAccessKey) data.access_key = CFG.formAccessKey;

    fetch(CFG.formEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(data)
    }).then(function (r) {
      if (!r.ok) throw new Error('bad status');
      say(msg.ok);
      form.reset();
    }).catch(function () {
      say(msg.fail);
    }).then(function () {
      btn.disabled = false;
    });
  });
})();
