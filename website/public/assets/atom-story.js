(() => {
  const roots = Array.from(document.querySelectorAll("[data-atom-story]"));
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  for (const root of roots) {
    const buttons = Array.from(root.querySelectorAll("[data-story-stage]"));
    const panels = Array.from(root.querySelectorAll("[data-story-panel]"));
    const toggle = root.querySelector("[data-story-toggle]");
    if (!buttons.length || !panels.length) continue;

    let activeIndex = 0;
    let userSelected = false;
    let paused = reduceMotion;

    const setPaused = (nextPaused) => {
      paused = nextPaused;
      if (!toggle) return;
      toggle.setAttribute("aria-pressed", String(paused));
      toggle.textContent = paused ? "继续" : "暂停";
    };

    const setStage = (stageId) => {
      const nextIndex = buttons.findIndex((button) => button.dataset.storyStage === stageId);
      if (nextIndex >= 0) activeIndex = nextIndex;
      root.dataset.stage = stageId;
      for (const button of buttons) {
        button.setAttribute("aria-selected", String(button.dataset.storyStage === stageId));
      }
      for (const panel of panels) {
        panel.hidden = panel.dataset.storyPanel !== stageId;
      }
    };

    for (const button of buttons) {
      button.addEventListener("click", () => {
        userSelected = true;
        setPaused(true);
        setStage(button.dataset.storyStage);
      });
    }

    toggle?.addEventListener("click", () => {
      if (paused || userSelected) {
        userSelected = false;
        setPaused(false);
      } else {
        setPaused(true);
      }
    });

    setStage(buttons[0].dataset.storyStage);
    setPaused(paused);

    if (!reduceMotion) {
      window.setInterval(() => {
        if (paused || userSelected || document.hidden) return;
        activeIndex = (activeIndex + 1) % buttons.length;
        setStage(buttons[activeIndex].dataset.storyStage);
      }, 4200);
    }
  }
})();
