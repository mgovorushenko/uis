(() => {
  const icon = new URL("../assets/icons/cancel_20.svg", document.currentScript.src);
  const dialog = document.createElement("dialog");
  dialog.className = "unsaved-changes";
  dialog.setAttribute("aria-labelledby", "unsaved-changes-title");
  dialog.setAttribute("aria-describedby", "unsaved-changes-message");
  dialog.innerHTML = `
    <form method="dialog">
      <header class="unsaved-changes-header">
        <h2 id="unsaved-changes-title">Изменения не сохранены</h2>
        <button class="unsaved-changes-close" value="cancel" aria-label="Закрыть">
          <img src="${icon}" width="20" height="20" alt="">
        </button>
      </header>
      <p id="unsaved-changes-message">Внесенные изменения не будут сохранены. Вы&nbsp;точно хотите выйти?</p>
      <footer class="unsaved-changes-actions">
        <button value="discard">Выйти</button>
        <button value="cancel" autofocus>Отменить</button>
      </footer>
    </form>`;
  document.body.append(dialog);

  let discard;
  let navigationGuard;
  dialog.addEventListener("close", () => {
    const action = discard;
    discard = undefined;
    if (dialog.returnValue === "discard") action?.();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close("cancel");
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") event.stopPropagation();
  });

  function updateLanguage() {
    const english = document.documentElement.lang === 'en';
    dialog.querySelector('h2').textContent = english ? 'Unsaved changes' : 'Изменения не сохранены';
    dialog.querySelector('p').textContent = english ? 'Your changes will not be saved. Are you sure you want to leave?'
      : 'Внесенные изменения не будут сохранены. Вы точно хотите выйти?';
    dialog.querySelector('.unsaved-changes-close').setAttribute('aria-label', english ? 'Close' : 'Закрыть');
    dialog.querySelector('footer [value="discard"]').textContent = english ? 'Leave' : 'Выйти';
    dialog.querySelector('footer [value="cancel"]').textContent = english ? 'Cancel' : 'Отменить';
  }

  function confirm(action) {
    if (dialog.open || discard) return;
    discard = action;
    dialog.returnValue = "cancel";
    updateLanguage();
    dialog.showModal();
  }

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest("a[href]");
    if (!link || link.download || (link.target && link.target !== "_self")) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
    const guard = navigationGuard;
    if (!guard?.isDirty()) return;
    event.preventDefault();
    confirm(() => {
      guard.allowUnload = true;
      guard.onDiscard?.();
      location.assign(url.href);
    });
  });

  function warnOnUnload(event) {
    if (navigationGuard?.allowUnload || !navigationGuard?.isDirty()) return;
    event.preventDefault();
    event.returnValue = true;
  }

  window.unsavedChanges = {
    confirm,
    isOpen: () => dialog.open,
    isDirty: () => Boolean(navigationGuard?.isDirty()),
    guardNavigation(isDirty, onDiscard, {warnOnUnload: warn = false} = {}) {
      const guard = { isDirty, onDiscard };
      navigationGuard = guard;
      const shouldWarn = warn && isDirty();
      if (shouldWarn) window.addEventListener("beforeunload", warnOnUnload);
      return () => {
        if (shouldWarn) window.removeEventListener("beforeunload", warnOnUnload);
        if (navigationGuard === guard) navigationGuard = undefined;
      };
    },
  };
})();
