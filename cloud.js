import { createClient } from '@supabase/supabase-js';
import { projectUrl, publishableKey } from './cloud-config.js';
import { $ } from './ui.js';
import { readWorkspace } from './workspace.js';

const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const client = createClient(projectUrl, publishableKey);
export function connectStorage({ openLocal, apply, close, snapshot, exportDraft, confirmDiscard }) {
  let account = null,
    generation = 0,
    revision = 0,
    pending = null,
    saving = false,
    blocked = '',
    pulling = false;
  let mode = 'opening',
    authMode = 'login',
    preferLogin = false;
  const draftKey = () => 'course-ledger:draft:' + account.id;
  const note = (message, kind = '') => {
    $('#sync-notice').hidden = !message;
    $('#sync-message').textContent = message;
    $('#retry-save').hidden = kind !== 'retry';
    $('#download-draft').hidden = !['retry', 'conflict'].includes(kind);
    $('#reload-cloud').hidden = kind !== 'conflict';
  };
  const status = (message, tone = '') => {
    $('#save-status').textContent = message;
    $('#save-status').dataset.tone = tone;
  };
  function setAuthMode(value) {
    authMode = value;
    const titles = {
      login: 'Sign in',
      signup: 'Create your account',
      recovery: 'Reset your password',
      change: 'Choose a new password',
    };
    $('#auth-title').textContent = titles[value];
    $('#auth-intro').textContent = {
      login: 'Use your tracker account on any device.',
      signup: 'Use the email assigned to your workspace.',
      recovery: 'Enter your email to request a reset link.',
      change: 'Set the password for your tracker account.',
    }[value];
    $('#auth-submit').textContent = {
      login: 'Sign in',
      signup: 'Create account',
      recovery: 'Send reset link',
      change: 'Save password',
    }[value];
    $('#auth-switch').textContent = value === 'login' ? 'First visit? Create an account' : 'Back to sign in';
    $('#auth-switch').hidden = value === 'change';
    $('#auth-reset').hidden = value !== 'login';
    $('#password-label').hidden = value === 'recovery';
    $('#auth-email').closest('label').hidden = value === 'change';
    $('#auth-email').required = value !== 'change';
    $('#auth-password').required = value !== 'recovery';
    $('#auth-password').minLength = ['signup', 'change'].includes(value) ? 8 : 1;
    $('#auth-password').autocomplete = value === 'login' ? 'current-password' : 'new-password';
    $('#auth-password').value = '';
    $('#auth-message').textContent = '';
  }
  function gate(error = '') {
    close();
    $('#auth-page').hidden = false;
    $('#boot').hidden = true;
    $('#auth-form').hidden = Boolean(error);
    $('#account-problem').hidden = !error;
    $('#account-error').textContent = error;
    $('#open-local').hidden = !localHost || Boolean(account);
  }
  function show(data, local = false) {
    $('#auth-page').hidden = true;
    $('#boot').hidden = true;
    $('#app-shell').hidden = false;
    $('#account-label').textContent = local ? 'Connect account' : 'Account';
    apply(data, local ? null : account.id);
  }
  function storeDraft() {
    if (!account) return;
    try {
      if (pending) sessionStorage.setItem(draftKey(), JSON.stringify({ revision, data: pending }));
      else sessionStorage.removeItem(draftKey());
    } catch {
      // The live draft is still available to export.
    }
  }
  async function load(session, force = false) {
    if (!force && account?.id === session.user.id && ['loading', 'cloud'].includes(mode)) return;
    const turn = ++generation;
    account = session.user;
    mode = 'loading';
    saving = false;
    pulling = false;
    blocked = '';
    pending = null;
    close();
    $('#auth-page').hidden = true;
    $('#boot').hidden = false;
    $('#boot').textContent = 'Loading your records…';
    try {
      const { data, error } = await client
        .from('tracker_workspaces')
        .select('revision,payload')
        .eq('owner_id', account.id)
        .maybeSingle();
      if (turn !== generation) return;
      if (error) throw error;
      if (!data)
        throw new Error(
          'This email has no assigned workspace. Sign in with the verified email used for your tracker.'
        );
      revision = data.revision;
      const clean = readWorkspace(data.payload);
      let draft;
      try {
        draft = JSON.parse(sessionStorage.getItem(draftKey()));
      } catch {
        draft = null;
      }
      mode = 'cloud';
      note('');
      status('Cloud saved', 'cloud');
      if (draft) {
        pending = readWorkspace(draft.data);
        blocked = draft.revision === revision ? 'retry' : 'conflict';
        revision = draft.revision;
        show(pending);
        status('Unsynced edits', 'warning');
        note(
          blocked === 'retry'
            ? 'This tab has unsynced edits. Retry saving them to your account.'
            : 'A newer cloud copy exists. Export your edits before loading it.',
          blocked
        );
      } else show(clean);
    } catch (error) {
      if (turn === generation) {
        mode = 'error';
        gate(error.message || 'Could not load the cloud workspace.');
      }
    }
  }
  async function useLocal() {
    const turn = ++generation;
    mode = 'loading';
    account = null;
    pending = null;
    blocked = '';
    note('');
    try {
      const data = await openLocal();
      if (turn !== generation) return;
      mode = 'local';
      show(data, true);
      status('On this device', 'local');
    } catch (error) {
      if (turn === generation) {
        mode = 'error';
        gate(error.message);
      }
    }
  }
  function leave() {
    generation++;
    account = null;
    pending = null;
    saving = false;
    pulling = false;
    revision = 0;
    blocked = '';
    mode = 'guest';
    note('');
    setAuthMode('login');
    gate();
  }
  async function handleAuth(event, session) {
    if (event === 'PASSWORD_RECOVERY' && session) {
      generation++;
      account = session.user;
      mode = 'recovery';
      setAuthMode('change');
      gate();
      return;
    }
    if (mode === 'recovery' && event !== 'SIGNED_OUT') return;
    if (session) {
      await load(session);
      return;
    }
    if (event === 'INITIAL_SESSION' && localHost && !preferLogin) {
      await useLocal();
      return;
    }
    leave();
  }
  async function flush() {
    if (saving || blocked || !pending || mode !== 'cloud') return;
    const turn = generation;
    saving = true;
    status('Saving…');
    try {
      while (pending && turn === generation) {
        const writing = pending;
        const { data, error } = await client.rpc('save_course_tracker', {
          expected_revision: revision,
          new_payload: writing,
        });
        if (turn !== generation) return;
        if (error) throw error;
        revision = data;
        if (pending === writing) pending = null;
        storeDraft();
      }
      if (turn === generation) {
        note('');
        status('Cloud saved', 'cloud');
      }
    } catch (error) {
      if (turn !== generation) return;
      blocked = error.code === 'PT409' ? 'conflict' : 'retry';
      storeDraft();
      status('Unsynced edits', 'warning');
      note(
        blocked === 'conflict'
          ? 'Another device saved changes. Export your edits, then load the cloud version to continue.'
          : 'Your edits are waiting in this tab. Check your connection and retry.',
        blocked
      );
    } finally {
      if (turn === generation) saving = false;
    }
  }
  async function refresh() {
    if (
      mode !== 'cloud' ||
      pulling ||
      pending ||
      saving ||
      document.hidden ||
      document.querySelector('dialog[open]') ||
      document.activeElement?.matches('input,select,textarea')
    )
      return;
    const turn = generation,
      seen = revision;
    pulling = true;
    try {
      const { data, error } = await client
        .from('tracker_workspaces')
        .select('revision,payload')
        .eq('owner_id', account.id)
        .gt('revision', seen)
        .maybeSingle();
      if (
        turn !== generation ||
        revision !== seen ||
        pending ||
        saving ||
        document.querySelector('dialog[open]')
      )
        return;
      if (error) throw error;
      if (data) {
        const updated = readWorkspace(data.payload);
        revision = data.revision;
        show(updated);
      }
      status('Cloud saved', 'cloud');
    } catch {
      if (turn === generation && !pending) status('Cloud sync unavailable', 'warning');
    } finally {
      if (turn === generation) pulling = false;
    }
  }
  $('#auth-switch').onclick = () => setAuthMode(authMode === 'login' ? 'signup' : 'login');
  $('#auth-reset').onclick = () => setAuthMode('recovery');
  $('#auth-form').onsubmit = async (event) => {
    event.preventDefault();
    const email = $('#auth-email').value.trim(),
      password = $('#auth-password').value;
    const button = $('#auth-submit');
    button.disabled = true;
    $('#auth-message').textContent = 'Please wait…';
    try {
      const redirectTo = location.origin + location.pathname;
      let result;
      if (authMode === 'signup')
        result = await client.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
      else if (authMode === 'recovery')
        result = await client.auth.resetPasswordForEmail(email, { redirectTo });
      else if (authMode === 'change') result = await client.auth.updateUser({ password });
      else result = await client.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      $('#auth-password').value = '';
      if (authMode === 'change') {
        mode = 'guest';
        const { data } = await client.auth.getSession();
        await load(data.session, true);
      } else if (authMode === 'signup' && !result.data.session) {
        setAuthMode('login');
        $('#auth-message').textContent =
          'Check your email to confirm your account, then return here to sign in.';
      } else if (authMode === 'recovery') {
        setAuthMode('login');
        $('#auth-message').textContent = 'Check your email for the password reset link.';
      } else $('#auth-message').textContent = '';
    } catch (error) {
      $('#auth-message').textContent = error.message || 'Sign-in failed. Please try again.';
    } finally {
      button.disabled = false;
    }
  };
  $('#open-local').onclick = useLocal;
  $('#account-button').onclick = () => {
    if (mode === 'local') {
      preferLogin = true;
      leave();
      return;
    }
    $('#account-info').textContent = account?.email || 'Signed in';
    $('#account-dialog').showModal();
  };
  document.querySelectorAll('[data-account-exit]').forEach(
    (button) =>
      (button.onclick = async () => {
        if (pending && !confirmDiscard('Sign out with unsynced edits? Export them first to keep a copy.'))
          return;
        $('#account-dialog').close();
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (error) {
          gate(error.message);
          return;
        }
        preferLogin = true;
        leave();
      })
  );
  $('#retry-load').onclick = async () => {
    const { data } = await client.auth.getSession();
    if (data.session) await load(data.session, true);
    else leave();
  };
  $('#retry-save').onclick = () => {
    blocked = '';
    void flush();
  };
  $('#download-draft').onclick = () => exportDraft(snapshot(), 'unsynced-edits');
  $('#reload-cloud').onclick = async () => {
    if (!confirmDiscard('Replace the unsynced edits in this tab with the latest cloud records?')) return;
    const turn = generation;
    const { data, error } = await client.auth.getSession();
    if (turn !== generation) return;
    if (error || !data.session) {
      note('Sign in again to reload. Your edits can still be exported.', 'conflict');
      return;
    }
    const { data: latest, error: readError } = await client
      .from('tracker_workspaces')
      .select('revision,payload')
      .eq('owner_id', account.id)
      .single();
    if (turn !== generation) return;
    if (readError) {
      note('Could not reach the cloud. Your edits are still available.', 'conflict');
      return;
    }
    const clean = readWorkspace(latest.payload);
    pending = null;
    blocked = '';
    revision = latest.revision;
    storeDraft();
    note('');
    show(clean);
    status('Cloud saved', 'cloud');
  };
  window.addEventListener('beforeunload', (event) => {
    if (pending) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 30000);
  client.auth.onAuthStateChange((event, session) => {
    setTimeout(() => void handleAuth(event, session), 0);
  });
  return {
    get local() {
      return mode === 'local';
    },
    get owner() {
      return account?.id;
    },
    save(data) {
      if (mode === 'cloud') {
        pending = structuredClone(data);
        storeDraft();
        void flush();
        return true;
      }
      if (mode !== 'local') throw new Error('Sign in before changing records.');
      return false;
    },
    localStatus(ok) {
      status(ok ? 'On this device' : 'Device save failed', ok ? 'local' : 'warning');
    },
  };
}
