// Read the same .bib file used by the download link. Without dialog support
// the original links still download the files directly.
(function () {
  const dialog = document.createElement('dialog');
  if (!dialog.showModal || !window.fetch) return;

  dialog.id = 'bib-dialog';
  dialog.setAttribute('aria-labelledby', 'bib-heading');
  dialog.setAttribute('aria-describedby', 'bib-paper');
  dialog.innerHTML = `
    <div class="bib-panel">
      <div class="bib-header">
        <h2 id="bib-heading">BibTeX</h2>
        <button type="button" id="bib-close" autofocus>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M6 18L18 6"/></svg>
        </button>
      </div>
      <p id="bib-paper" lang="en"></p>
      <textarea id="bib-entry" readonly spellcheck="false" aria-labelledby="bib-heading" aria-describedby="bib-paper"></textarea>
      <p id="bib-status" role="status"></p>
      <div class="bib-actions">
        <a class="btn btn-outline" id="bib-download" download>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>
          <span></span>
        </a>
        <button class="btn btn-primary" type="button" id="bib-copy" disabled>
          <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H4v13h1"/></svg>
          <span aria-live="polite"></span>
        </button>
      </div>
    </div>`;
  document.body.append(dialog);

  const paper = document.getElementById('bib-paper');
  const entry = document.getElementById('bib-entry');
  const status = document.getElementById('bib-status');
  const close = document.getElementById('bib-close');
  const download = document.getElementById('bib-download');
  const copy = document.getElementById('bib-copy');
  const label = copy.querySelector('span');
  const text = (en, ja) => document.documentElement.lang === 'ja' ? ja : en;
  let version = 0;

  document.querySelectorAll('#publications a[aria-controls="bib-dialog"]').forEach(link => {
    link.addEventListener('click', async event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const current = ++version;
      const title = link.closest('.rep-card, li').querySelector('.rep-title, .ref-title');
      paper.lang = title.lang || 'en';
      paper.textContent = title.textContent;
      download.href = link.href;
      download.querySelector('span').textContent = text('Download .bib', '.bib を保存');
      close.setAttribute('aria-label', text('Close', '閉じる'));
      label.textContent = text('Copy', 'コピー');
      status.textContent = '';
      copy.disabled = true;
      entry.value = '';
      entry.placeholder = text('Loading citation…', '引用情報を読み込んでいます…');
      dialog.showModal();

      try {
        const response = await fetch(link.href);
        if (!response.ok) throw new Error('Citation unavailable');
        const bib = await response.text();
        if (!/^\s*@\w+\s*\{/.test(bib)) throw new Error('Invalid citation');
        if (!dialog.open || version !== current) return;
        entry.value = bib;
        entry.scrollTop = 0;
        copy.disabled = false;
      } catch {
        if (!dialog.open || version !== current) return;
        entry.placeholder = '';
        status.textContent = text('Preview unavailable. Download the .bib file below.',
                                  'プレビューを表示できません。下のボタンから .bib ファイルを保存してください。');
      }
    });
  });

  copy.addEventListener('click', async () => {
    const current = version;
    try {
      await navigator.clipboard.writeText(entry.value);
      if (!dialog.open || version !== current) return;
      label.textContent = text('Copied!', 'コピー済み');
      status.textContent = '';
    } catch {
      if (!dialog.open || version !== current) return;
      entry.focus();
      entry.select();
      label.textContent = text('Copy', 'コピー');
      status.textContent = text('Citation selected. Press Ctrl+C or ⌘C, or choose Copy.',
                                '引用情報を選択しました。Ctrl+C、⌘C、または「コピー」でコピーしてください。');
    }
  });

  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
})();
