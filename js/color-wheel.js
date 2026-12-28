// ======================================================
// OHM — QUIZ COLOUR WHEEL
// Glossy resistor-style wheels with touch and mouse drag.
// Alignment is measured from the rendered CSS dimensions,
// so desktop and mobile item heights always stay in sync.
// ======================================================

(function () {
  const DEFAULT_ITEM_HEIGHT = 48;
  const DEFAULT_VIEW_HEIGHT = DEFAULT_ITEM_HEIGHT * 3;

  function makeElement(tag, className) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    return element;
  }

  window.createColorWheel = function (
    parent,
    title,
    options,
    onChange,
    initialIndex = 0
  ) {
    if (!parent || !Array.isArray(options) || options.length === 0) {
      throw new Error("A colour wheel needs a parent and at least one colour.");
    }

    let selectedIndex = Math.max(
      0,
      Math.min(options.length - 1, Number(initialIndex) || 0)
    );

    let rowHeight = DEFAULT_ITEM_HEIGHT;
    let selectionTop = (DEFAULT_VIEW_HEIGHT - DEFAULT_ITEM_HEIGHT) / 2;
    let dragStartY = null;
    let dragStartIndex = 0;
    let activePointerId = null;

    // Wheel group and heading
    const group = makeElement("div", "quiz-wheel-group");

    const heading = makeElement("div", "quiz-wheel-title");
    heading.textContent = title;
    group.appendChild(heading);

    // Recessed wheel viewport
    const viewport = makeElement("div", "quiz-wheel-viewport");
    viewport.setAttribute("role", "listbox");
    viewport.setAttribute("aria-label", title);
    viewport.setAttribute("tabindex", "0");
    viewport.setAttribute("aria-orientation", "vertical");

    // Moving colour track
    const track = makeElement("div", "quiz-wheel-track");

    options.forEach(option => {
      const item = makeElement("div", "quiz-wheel-item");
      item.setAttribute("role", "option");
      item.setAttribute("aria-label", option.name);
      item.setAttribute("aria-selected", "false");

      const swatch = makeElement("span", "quiz-wheel-swatch");
      swatch.style.setProperty("--swatch-colour", option.hex);
      swatch.setAttribute("aria-hidden", "true");

      item.appendChild(swatch);
      track.appendChild(item);
    });

    viewport.appendChild(track);

    // Fixed centre selection frame. Its exact dimensions are set after
    // measuring the real rendered item and viewport heights below.
    const selection = makeElement("div", "quiz-wheel-selection");
    selection.style.boxSizing = "border-box";
    selection.style.right = "3px";
    selection.style.left = "3px";
    selection.style.transform = "none";
    viewport.appendChild(selection);

    group.appendChild(viewport);
    parent.appendChild(group);

    function setStatus(status) {
      viewport.classList.remove("is-correct", "is-wrong");

      if (status === "correct") {
        viewport.classList.add("is-correct");
      } else if (status === "wrong") {
        viewport.classList.add("is-wrong");
      }
    }

    function render(smooth = true) {
      const offset = selectionTop - selectedIndex * rowHeight;

      track.style.transition = smooth
        ? "transform 150ms cubic-bezier(0.2, 0.75, 0.25, 1)"
        : "none";

      track.style.transform = `translate3d(0, ${offset}px, 0)`;

      const items = track.children;
      for (let i = 0; i < items.length; i++) {
        items[i].setAttribute(
          "aria-selected",
          i === selectedIndex ? "true" : "false"
        );
      }

      viewport.setAttribute("aria-valuetext", options[selectedIndex].name);
    }

    // Measure the actual CSS dimensions. On mobile the CSS uses 46px rows,
    // while desktop uses 48px. Never assume a fixed JS row height.
    function measureAndRender(smooth = false) {
      const firstItem = track.firstElementChild;
      if (!firstItem) return;

      const measuredRowHeight = firstItem.getBoundingClientRect().height;
      const measuredViewportHeight = viewport.clientHeight;

      if (measuredRowHeight > 0 && measuredViewportHeight > 0) {
        rowHeight = measuredRowHeight;
        selectionTop = (measuredViewportHeight - rowHeight) / 2;

        track.style.height = `${options.length * rowHeight}px`;
        selection.style.top = `${selectionTop}px`;
        selection.style.height = `${rowHeight}px`;

        render(smooth);
      }
    }

    function setIndex(index, smooth = true, notify = true) {
      const nextIndex = Math.max(
        0,
        Math.min(options.length - 1, index)
      );

      if (nextIndex === selectedIndex) {
        render(smooth);
        return;
      }

      selectedIndex = nextIndex;
      render(smooth);
      setStatus(null);

      if (notify && typeof onChange === "function") {
        onChange(options[selectedIndex]);
      }
    }

    // Drag handling for touch and mouse
    viewport.addEventListener("pointerdown", event => {
      if (event.pointerType === "mouse" && event.button !== 0) return;

      // Re-measure immediately before dragging in case layout changed.
      measureAndRender(false);

      dragStartY = event.clientY;
      dragStartIndex = selectedIndex;
      activePointerId = event.pointerId;

      viewport.classList.add("is-dragging");
      track.style.transition = "none";

      try {
        viewport.setPointerCapture(event.pointerId);
      } catch (error) {
        // Pointer capture may not be available in every browser.
      }

      event.preventDefault();
    });

    viewport.addEventListener("pointermove", event => {
      if (
        dragStartY === null ||
        event.pointerId !== activePointerId
      ) {
        return;
      }

      const movement = event.clientY - dragStartY;
      const offset =
        selectionTop - dragStartIndex * rowHeight + movement;

      track.style.transform = `translate3d(0, ${offset}px, 0)`;
      event.preventDefault();
    });

    function finishDrag(event, commit = true) {
      if (
        dragStartY === null ||
        !event ||
        event.pointerId !== activePointerId
      ) {
        return;
      }

      const movement = event.clientY - dragStartY;
      const steps = commit
        ? Math.round(movement / rowHeight)
        : 0;
      const nextIndex = dragStartIndex - steps;

      dragStartY = null;
      activePointerId = null;
      viewport.classList.remove("is-dragging");

      setIndex(nextIndex, true, true);
    }

    viewport.addEventListener("pointerup", event => {
      finishDrag(event, true);
    });

    viewport.addEventListener("pointercancel", event => {
      finishDrag(event, false);
    });

    // Desktop mouse wheel support
    viewport.addEventListener("wheel", event => {
      event.preventDefault();
      setIndex(
        selectedIndex + (event.deltaY > 0 ? 1 : -1),
        true,
        true
      );
    }, { passive: false });

    // Keyboard support
    viewport.addEventListener("keydown", event => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setIndex(selectedIndex + 1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setIndex(selectedIndex - 1);
      } else if (event.key === "Home") {
        event.preventDefault();
        setIndex(0);
      } else if (event.key === "End") {
        event.preventDefault();
        setIndex(options.length - 1);
      }
    });

    // First measurement after insertion, then one more on the next frame
    // to cover mobile Safari's deferred layout calculation.
    track.style.height = `${options.length * DEFAULT_ITEM_HEIGHT}px`;
    selection.style.top = `${selectionTop}px`;
    selection.style.height = `${rowHeight}px`;
    measureAndRender(false);

    window.requestAnimationFrame(() => {
      measureAndRender(false);
    });

    return {
      getSelected() {
        return options[selectedIndex];
      },

      setStatus,

      setSelected(name, smooth = true) {
        const index = options.findIndex(option => option.name === name);
        if (index >= 0) setIndex(index, smooth, false);
      },

      refreshLayout() {
        measureAndRender(false);
      }
    };
  };
})();
