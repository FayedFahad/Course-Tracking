import { createClient } from '@supabase/supabase-js';
import { projectUrl, publishableKey } from './cloud-config.js';
import { $ } from './ui.js';
import { readWorkspace } from './workspace.js';

const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const client = createClient(projectUrl, publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'trackpace-public' },
});
export function connectStorage({ openLocal, apply, close, snapshot, exportDraft, confirmDiscard }) {
  let generation = 0,
    revision = 0,
    pending = null,
    saving = false,
    blocked = '',
    pulling = false;
  let mode = 'opening';
  const draftKey = 'course-ledger:draft:shared';
  const sharedRecords = () => client.from('tracker_workspaces').select('revision,payload');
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
  function gate(error) {
    close();
    $('#auth-page').hidden = false;
    $('#boot').hidden = true;
    $('#account-error').textContent = error;
    $('#open-local').hidden = !localHost;
  }
  function show(data, local = false) {
    $('#auth-page').hidden = true;
    $('#boot').hidden = true;
    $('#app-shell').hidden = false;
    $('#open-shared').hidden = !local;
    apply(data, !local);
  }
  function storeDraft() {
    try {
      if (pending) sessionStorage.setItem(draftKey, JSON.stringify({ revision, data: pending }));
      else sessionStorage.removeItem(draftKey);
    } catch {
      // The live draft is still available to export.
    }
  }
  async function load() {
    const turn = ++generation;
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
      const { data, error } = await sharedRecords().maybeSingle();
      if (turn !== generation) return;
      if (error) throw error;
      if (!data) throw new Error('The shared tracker is unavailable. Please try again later.');
      revision = data.revision;
      const clean = readWorkspace(data.payload);
      let draft;
      try {
        draft = JSON.parse(sessionStorage.getItem(draftKey));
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
            ? 'This tab has unsynced edits. Retry saving them to the shared tracker.'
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
  async function flush() {
    if (saving || blocked || !pending || mode !== 'cloud') return;
    const turn = generation;
    saving = true;
    status('Saving…');
    try {
      while (pending && turn === generation) {
        const writing = pending;
        const { data, error } = await client.rpc('save_shared_tracker', {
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
      const { data, error } = await sharedRecords().gt('revision', seen).maybeSingle();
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
  $('#open-local').onclick = useLocal;
  $('#open-shared').onclick = load;
  $('#retry-load').onclick = load;
  $('#retry-save').onclick = () => {
    blocked = '';
    void flush();
  };
  $('#download-draft').onclick = () => exportDraft(snapshot(), 'unsynced-edits');
  $('#reload-cloud').onclick = async () => {
    if (!confirmDiscard('Replace the unsynced edits in this tab with the latest cloud records?')) return;
    const turn = generation;
    const { data: latest, error: readError } = await sharedRecords().single();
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
  if (localHost) void useLocal();
  else void load();
  return {
    get local() {
      return mode === 'local';
    },
    save(data) {
      if (mode === 'cloud') {
        pending = structuredClone(data);
        storeDraft();
        void flush();
        return true;
      }
      if (mode !== 'local') throw new Error('Wait for the tracker to load before changing records.');
      return false;
    },
    localStatus(ok) {
      status(ok ? 'On this device' : 'Device save failed', ok ? 'local' : 'warning');
    },
  };
}
