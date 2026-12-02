/* CareOps — sign-in, sign-up, password reset and "connect your backend" screens, shared by all apps. */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, UI = SN.ui, B = SN.backend;
  const esc = U.esc;
  const A = (SN.authUI = { mode: 'signin', notice: '', title: 'CareOps', tagline: '', onSignedIn: null, labels: {} });
  A.setup = (o) => Object.assign(A, o);
  const L = (k, fallback) => (A.labels && A.labels[k]) || fallback;

  const input = (name, label, type, attrs) =>
    '<div class="field"><label for="au-' + name + '">' + esc(label) + '</label><input id="au-' + name + '" name="' + name + '" type="' + type + '" ' + (attrs || '') + '></div>';
  const form = (name, fields, submit, foot) =>
    '<form class="stack" data-form="' + name + '" novalidate>' + fields + '<div class="form-err" data-err></div><button class="btn primary block lg" type="submit">' + esc(submit) + '</button></form>' + (foot ? '<div class="auth-links">' + foot + '</div>' : '');
  const link = (mode, text) => '<button class="linkbtn" type="button" data-act="auth-mode" data-m="' + mode + '">' + esc(text) + '</button>';

  A.shell = (body) =>
    '<div class="auth"><div class="auth-card"><div class="auth-brand"><span class="brand-mark">' + UI.icon('heartFill', 18) + '</span><div><div class="auth-title">' + esc(A.title) + '</div>' +
    (A.tagline ? '<div class="auth-tag">' + esc(A.tagline) + '</div>' : '') + '</div></div>' +
    (A.notice ? '<div class="banner info">' + UI.icon('info', 18) + '<div>' + esc(A.notice) + '</div></div>' : '') + body + '</div></div>';

  A.view = () => {
    let body;
    if (A.mode === 'signup') {
      body = '<h2 class="auth-h">' + esc(L('signupTitle', 'Create your account')) + '</h2>' + form('auth-signup',
        input('name', L('name', 'Your name'), 'text', 'autocomplete="name" maxlength="80" autofocus') +
        input('email', L('email', 'Email'), 'email', 'autocomplete="email" inputmode="email" maxlength="120"') +
        input('password', L('newPassword', 'Choose a password (8+ characters)'), 'password', 'autocomplete="new-password" minlength="8" maxlength="72"'),
        L('signup', 'Create account'), esc(L('haveAccount', 'Already have an account?')) + ' ' + link('signin', L('signin', 'Sign in')));
    } else if (A.mode === 'reset') {
      body = '<h2 class="auth-h">' + esc(L('resetTitle', 'Reset your password')) + '</h2><p class="muted small">' + esc(L('resetHint', 'We will email you a link to choose a new password.')) + '</p>' +
        form('auth-reset', input('email', L('email', 'Email'), 'email', 'autocomplete="email" inputmode="email" autofocus'), L('resetSend', 'Send reset link'), link('signin', L('back', 'Back to sign in')));
    } else if (A.mode === 'newpass') {
      body = '<h2 class="auth-h">' + esc(L('newPassTitle', 'Choose a new password')) + '</h2>' +
        form('auth-newpass', input('password', L('newPassword', 'New password (8+ characters)'), 'password', 'autocomplete="new-password" minlength="8" autofocus'), L('save', 'Save password'));
    } else if (A.mode === 'check') {
      body = '<h2 class="auth-h">' + esc(L('checkTitle', 'Check your email')) + '</h2><p class="ink2">' + esc(L('checkText', 'We sent you a link to confirm your email address. Open it, then come back here and sign in.')) + '</p><div class="auth-links">' + link('signin', L('signin', 'Sign in')) + '</div>';
    } else {
      body = '<h2 class="auth-h">' + esc(L('signinTitle', 'Sign in')) + '</h2>' + form('auth-signin',
        input('email', L('email', 'Email'), 'email', 'autocomplete="username" inputmode="email" autofocus') +
        input('password', L('password', 'Password'), 'password', 'autocomplete="current-password"'),
        L('signin', 'Sign in'), link('reset', L('forgot', 'Forgot password?')) + '<span class="spacer"></span>' + esc(L('newHere', 'New here?')) + ' ' + link('signup', L('createAccount', 'Create an account')));
    }
    return A.shell(body);
  };

  A.connectView = (appName) => A.shell(
    '<h2 class="auth-h">Connect your backend</h2><p class="ink2 small">' + esc(appName) + ' needs a Supabase project. Paste its Project URL and anon (or publishable) key from <b>Supabase → Project Settings → API</b>. They are saved in this browser only. To set them for everyone, put them in <code>shared/config.js</code> instead.</p>' +
    form('backend-connect', input('url', 'Project URL', 'url', 'placeholder="https://your-project.supabase.co" autocomplete="off" autofocus') +
      input('key', 'Anon / publishable key', 'text', 'autocomplete="off" spellcheck="false"'), 'Connect'));

  A.messageView = (title, html, actions) => A.shell('<h2 class="auth-h">' + esc(title) + '</h2><div class="stack tight ink2">' + html + '</div>' + (actions ? '<div class="stack tight" style="margin-top:16px">' + actions + '</div>' : ''));
  A.loadingView = (text) => '<div class="auth"><div class="loading"><span class="spinner" aria-hidden="true"></span><span>' + esc(text || 'Loading…') + '</span></div></div>';

  function busy(formEl, on) {
    const btn = formEl.querySelector('button[type=submit]');
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = L('wait', 'Please wait…'); btn.disabled = true; }
    else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
  }
  async function guarded(formEl, fn) {
    UI.formError(formEl, '');
    busy(formEl, true);
    try { await fn(); } catch (e) { UI.formError(formEl, e.message); } finally { if (formEl.isConnected) busy(formEl, false); }
  }
  const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '').trim());

  UI.act({ 'auth-mode'(el) { A.mode = el.dataset.m; A.notice = ''; UI.render(); } });
  UI.form({
    'auth-signin'(f, fd) {
      return guarded(f, async () => {
        if (!validEmail(fd.get('email'))) throw new Error(L('badEmail', 'Please enter a valid email.'));
        if (!fd.get('password')) throw new Error(L('needPassword', 'Please enter your password.'));
        const session = await B.auth.signIn(fd.get('email'), fd.get('password'));
        A.notice = '';
        if (A.onSignedIn) await A.onSignedIn(session);
      });
    },
    'auth-signup'(f, fd) {
      return guarded(f, async () => {
        const name = String(fd.get('name') || '').trim();
        if (name.length < 2) throw new Error(L('needName', 'Please enter your name.'));
        if (!validEmail(fd.get('email'))) throw new Error(L('badEmail', 'Please enter a valid email.'));
        if (String(fd.get('password') || '').length < 8) throw new Error(L('shortPassword', 'Use at least 8 characters for your password.'));
        const data = await B.auth.signUp(fd.get('email'), fd.get('password'), name);
        if (data.session) { A.notice = ''; if (A.onSignedIn) await A.onSignedIn(data.session); }
        else { A.mode = 'check'; UI.render(); }
      });
    },
    'auth-reset'(f, fd) {
      return guarded(f, async () => {
        if (!validEmail(fd.get('email'))) throw new Error(L('badEmail', 'Please enter a valid email.'));
        await B.auth.resetPassword(fd.get('email'));
        A.mode = 'signin';
        A.notice = L('resetSent', 'If that email has an account, a reset link is on its way.');
        UI.render();
      });
    },
    'auth-newpass'(f, fd) {
      return guarded(f, async () => {
        if (String(fd.get('password') || '').length < 8) throw new Error(L('shortPassword', 'Use at least 8 characters for your password.'));
        await B.auth.updatePassword(fd.get('password'));
        A.mode = 'signin';
        A.notice = L('passwordSaved', 'Password updated.');
        if (A.onSignedIn) await A.onSignedIn(await B.auth.session());
      });
    },
    'backend-connect'(f, fd) {
      return guarded(f, async () => { B.saveConfig(fd.get('url'), fd.get('key')); G.location.reload(); });
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
