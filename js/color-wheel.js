// ======================================================
// OHM — QUIZ COLOUR WHEEL
// Uses the same proven geometry as the working scanner wheels.
// Fixed 36px rows, zero track spacing, measured centring,
// touch/mouse dragging, keyboard controls and validation.
// ======================================================

(() => {
  "use strict";

  const ITEM_HEIGHT = 36;
  const VIEWPORT_HEIGHT = ITEM_HEIGHT * 3;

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

    let dragStartY = null;
    let dragStartIndex = 0;
    let dragStartOffset = 0;
    let activePointerId = null;

    // Wheel group and heading.
    const group = makeElement("div", "quiz-wheel-group");
    const heading = makeElement("div", "quiz-wheel-title");
    heading.textContent = title;
    group.appendChild(heading);

    // Lock the viewport to the same three-row geometry as the scanner.
    const viewport = makeElement("div", "quiz-wheel-viewport");
    viewport.setAttribute("role", "listbox");
    viewport.setAttribute("aria-label", title);
    viewport.setAttribute("tabindex", "0");
    viewport.setAttribute("aria-orientation", "vertical");

    const importantStyles = (element, styles) => {
      Object.entries(styles).forEach(([property, value]) => {
        element.style.setProperty(property, value, "important");
      });
    };

    importantStyles(viewport, {
      position: "relative",
      height: `${VIEWPORT_HEIGHT}px`,
      "min-height": `${VIEWPORT_HEIGHT}px`,
      "max-height": `${VIEWPORT_HEIGHT}px`,
      padding: "0",
      "box-sizing": "border-box",
      overflow: "hidden",
      "touch-action": "none",
      "user-select": "none",
      "-webkit-user-select": "none"
    });

    // The track is a strict vertical flex column. This prevents inherited
    // grid/flex rules, margins or responsive CSS from changing row spacing.
    const track = makeElement("div", "quiz-wheel-track");
    importantStyles(track, {
      display: "flex",
      "flex-direction": "column",
      gap: "0",
      margin: "0",
      padding: "0",
      position: "absolute",
      top: "0",
      left: "0",
      right: "0",
      width: "100%",
      height: `${options.length * ITEM_HEIGHT}px`,
      "box-sizing": "border-box",
      "will-change": "transform",
      "pointer-events": "none"
    });

    options.forEach(option => {
      const item = makeElement("div", "quiz-wheel-item");
      item.setAttribute("role", "option");
      item.setAttribute("aria-label", option.name);
      item.setAttribute("aria-selected", "false");

      // Match the exact fixed row geometry used by the scanner.
      importantStyles(item, {
        display: "flex",
        "align-items": "center",
        "justify-content": "center",
        width: "100%",
        height: `${ITEM_HEIGHT}px`,
        "min-height": `${ITEM_HEIGHT}px`,
        "max-height": `${ITEM_HEIGHT}px`,
        flex: `0 0 ${ITEM_HEIGHT}px`,
        margin: "0",
        padding: "0",
        "box-sizing": "border-box"
      });

      const swatch = makeElement("span", "quiz-wheel-swatch");
      swatch.style.setProperty("--swatch-colour", option.hex);
      swatch.setAttribute("aria-hidden", "true");
      item.appendChild(swatch);
      track.appendChild(item);
    });

    // The selection window is aligned to the viewport's measured centre.
    const selection = makeElement("div", "quiz-wheel-selection");
    selection.setAttribute("aria-hidden", "true");
    importantStyles(selection, {
      position: "absolute",
      left: "3px",
      right: "3px",
      height: `${ITEM_HEIGHT}px`,
      "box-sizing": "border-box",
      "pointer-events": "none",
      "z-index": "3"
    });

    viewport.append(track, selection);
    group.appendChild(viewport);
    parent.appendChild(group);

    function getViewportInnerHeight() {
      // clientHeight excludes the border and is the coordinate space used
      // by absolutely positioned children inside this viewport.
      return viewport.clientHeight || (VIEWPORT_HEIGHT - 2);
    }

    function getSelectionTop() {
      return (getViewportInnerHeight() - ITEM_HEIGHT) / 2;
    }

    function getSelectedRowHeight(index) {
      const row = track.children[index];
      const measured = row?.getBoundingClientRect().height || 0;
      return measured > 0 ? measured : ITEM_HEIGHT;
    }

    // Measure the selected swatch itself (not just the row). This removes
    // any residual offset caused by swatch styling or row alignment rules.
    function getCenteredOffset(index) {
      const selectedItem = track.children[index];
      const selectedSwatch = selectedItem?.firstElementChild;
      if (!selectedItem || !selectedSwatch) return getSelectionTop();

      const trackRect = track.getBoundingClientRect();
      const swatchRect = selectedSwatch.getBoundingClientRect();
      const swatchCentreInsideTrack =
        (swatchRect.top - trackRect.top) + swatchRect.height / 2;
      const targetCentre = getSelectionTop() + ITEM_HEIGHT / 2;

      return targetCentre - swatchCentreInsideTrack;
    }

    function setStatus(status) {
      viewport.classList.remove("is-correct", "is-wrong");
      if (status === "correct") {
        viewport.classList.add("is-correct");
      } else if (status === "wrong") {
        viewport.classList.add("is-wrong");
      }
    }

    function renderWheel(smooth = true) {
      const selectionTop = getSelectionTop();
      selection.style.setProperty("top", `${selectionTop}px`, "important");
      selection.style.setProperty("height", `${ITEM_HEIGHT}px`, "important");

      const offset = getCenteredOffset(selectedIndex);
      track.style.transition = smooth
        ? "transform 170ms cubic-bezier(.2,.8,.2,1)"
        : "none";
      track.style.transform = `translate3d(0, ${offset}px, 0)`;

      Array.from(track.children).forEach((item, index) => {
        const distance = Math.abs(index - selectedIndex);
        item.style.opacity = distance === 0 ? "1" : distance === 1 ? "0.82" : "0.58";
        item.setAttribute("aria-selected", index === selectedIndex ? "true" : "false");
      });

      viewport.setAttribute("aria-valuetext", options[selectedIndex].name);
    }

    function setIndex(index, smooth = true, notify = true) {
      const nextIndex = Math.max(0, Math.min(options.length - 1, index));
      const changed = nextIndex !== selectedIndex;
      selectedIndex = nextIndex;
      renderWheel(smooth);

      if (changed) {
        setStatus(null);
        if (notify && typeof onChange === "function") {
          onChange(options[selectedIndex]);
        }
      }
    }

    // Pointer drag: always start from the actual measured centre.
    viewport.addEventListener("pointerdown", event => {
      if (event.pointerType === "mouse" && event.button !== 0) return;

      renderWheel(false);
      dragStartY = event.clientY;
      dragStartIndex = selectedIndex;
      dragStartOffset = getCenteredOffset(dragStartIndex);
      activePointerId = event.pointerId;

      viewport.classList.add("is-dragging");
      track.style.transition = "none";

      try {
        viewport.setPointerCapture(event.pointerId);
      } catch (error) {
        // Pointer capture is not available in every browser.
      }

      event.preventDefault();
    });

    viewport.addEventListener("pointermove", event => {
      if (dragStartY === null || event.pointerId !== activePointerId) return;

      const movement = event.clientY - dragStartY;
      track.style.transform = `translate3d(0, ${dragStartOffset + movement}px, 0)`;
      event.preventDefault();
    });

    function finishDrag(event, commit = true) {
      if (dragStartY === null) return;
      if (event && event.pointerId !== activePointerId) return;

      let nextIndex = dragStartIndex;
      if (commit && event) {
        const movement = event.clientY - dragStartY;
        const rowHeight = getSelectedRowHeight(dragStartIndex);
        nextIndex = dragStartIndex - Math.round(movement / rowHeight);
      }

      dragStartY = null;
      activePointerId = null;
      viewport.classList.remove("is-dragging");
      setIndex(nextIndex, true, true);
    }

    viewport.addEventListener("pointerup", event => finishDrag(event, true));
    viewport.addEventListener("pointercancel", event => finishDrag(event, false));

    viewport.addEventListener("wheel", event => {
      event.preventDefault();
      setIndex(selectedIndex + (event.deltaY > 0 ? 1 : -1));
    }, { passive: false });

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

    // Initial placement after insertion, then re-check after mobile Safari's
    // deferred layout/paint. Same two-frame confirmation used by the scanner.
    renderWheel(false);
    window.requestAnimationFrame(() => {
      renderWheel(false);
      window.requestAnimationFrame(() => renderWheel(false));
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
        renderWheel(false);
      }
    };
  };
})();
