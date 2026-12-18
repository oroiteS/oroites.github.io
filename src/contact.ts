/** Copy the profile address, or select it for manual copying when clipboard access is blocked. */
function initEmailCopy() {
  const button = document.querySelector<HTMLButtonElement>('#copy-email')!;
  const address = document.querySelector<HTMLInputElement>('.manual-email')!;
  const status = document.querySelector<HTMLElement>('.copy-status')!;
  let timer: number | undefined;

  button.hidden = false;
  button.addEventListener('click', async () => {
    window.clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(address.value);
      address.hidden = true;
      status.textContent = 'Copied!';
    } catch {
      address.hidden = false;
      address.focus();
      address.select();
      status.textContent = 'Copy manually';
    }
    timer = window.setTimeout(() => { status.textContent = ''; }, 2000);
  });
}

initEmailCopy();
