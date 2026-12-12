for (const spoiler of document.querySelectorAll<HTMLElement>('.spoiler')) {
  spoiler.tabIndex = 0;
  spoiler.setAttribute('role', 'button');
  spoiler.setAttribute('aria-label', 'Hidden hint, activate to reveal');
  const reveal = (): void => {
    spoiler.classList.add('revealed');
    spoiler.removeAttribute('role');
    spoiler.removeAttribute('aria-label');
    spoiler.removeAttribute('tabindex');
  };
  spoiler.addEventListener('click', reveal);
  spoiler.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      reveal();
    }
  });
}

if (navigator.clipboard) {
  for (const block of document.querySelectorAll<HTMLElement>('.code-block')) {
    const pre = block.querySelector('pre');
    if (!pre) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-button';
    button.textContent = 'Copy';
    button.addEventListener('click', async () => {
      const text = Array.from(pre.querySelectorAll('.line'), (line) => line.textContent ?? '').join('\n');
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copied';
      } catch {
        button.textContent = 'Failed';
      }
      setTimeout(() => {
        button.textContent = 'Copy';
      }, 1500);
    });
    block.appendChild(button);
  }
}

const sidebarToggle = document.querySelector<HTMLElement>('.sidebar-toggle');
if (sidebarToggle) {
  const sidebar = document.getElementById('sidebar');
  sidebarToggle.addEventListener('click', () => {
    if (!sidebar) return;
    const open = sidebar.classList.toggle('open');
    sidebarToggle.setAttribute('aria-expanded', String(open));
  });
}
