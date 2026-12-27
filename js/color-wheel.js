
// ======================================================
// RESISTOR LAB — REUSABLE COLOUR WHEEL
// Touch, mouse drag, arrows and individual validation
// ======================================================

(function () {

  const ITEM_HEIGHT = 44;
  const VIEW_HEIGHT = ITEM_HEIGHT * 3;

  function makeElement(tag, text, styles = {}) {
    const element = document.createElement(tag);

    if (text !== undefined) {
      element.textContent = text;
    }

    Object.assign(element.style, styles);
    return element;
  }

  window.createColorWheel = function (
    parent,
    title,
    options,
    onChange
  ) {

    let selectedIndex = 0;
    let dragStartY = null;
    let dragStartIndex = 0;
    let activePointerId = null;

    // Main wheel container
    const group = makeElement("div", undefined, {
      minWidth: "0",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      flex: "1"
    });

    const heading = makeElement("div", title, {
      fontSize: "12px",
      fontWeight: "700",
      minHeight: "32px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      textAlign: "center"
    });

    group.appendChild(heading);

    // Arrow buttons
    function makeArrow(text, label) {
      const button = document.createElement("button");

      button.type = "button";
      button.textContent = text;
      button.setAttribute("aria-label", label);

      button.style.cssText = `
        width: 100%;
        height: 27px;
        border: none;
        border-radius: 6px;
        background: #e2e8f0;
        color: #334155;
        font-size: 15px;
        font-weight: bold;
        cursor: pointer;
        touch-action: manipulation;
      `;

      return button;
    }

    const upButton = makeArrow("▲", `Previous ${title}`);
    const downButton = makeArrow("▼", `Next ${title}`);

    // Wheel viewport
    const viewport = makeElement("div", undefined, {
      position: "relative",
      width: "100%",
      height: `${VIEW_HEIGHT}px`,
      boxSizing: "border-box",
      overflow: "hidden",
      borderRadius: "9px",
      background: "#f1f5f9",
      border: "2px solid #cbd5e1",
      touchAction: "none",
      userSelect: "none",
      WebkitUserSelect: "none",
      cursor: "grab"
    });

    viewport.setAttribute("role", "listbox");
    viewport.setAttribute("aria-label", title);

    // Moving list of colours
    const track = makeElement("div", undefined, {
      position: "absolute",
      top: "0",
      left: "0",
      right: "0",
      width: "100%",
      willChange: "transform",
      pointerEvents: "none"
    });

    options.forEach(option => {
      const item = makeElement("div", undefined, {
        height: `${ITEM_HEIGHT}px`,
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "4px",
        padding: "0 2px",
        fontSize: "11px",
        fontWeight: "600",
        whiteSpace: "nowrap"
      });

      const swatch = makeElement("span", undefined, {
        width: "15px",
        height: "24px",
        flex: "0 0 15px",
        display: "inline-block",
        background: option.hex,
        borderRadius: "3px",
        border: "1px solid rgba(0,0,0,0.2)"
      });

      const label = makeElement("span", option.name, {
        overflow: "hidden",
        textOverflow: "ellipsis"
      });

      item.append(swatch, label);
      track.appendChild(item);
    });

    track.style.height =
      `${options.length * ITEM_HEIGHT}px`;

    viewport.appendChild(track);

    // Central selection indicator
    const selectionFrame = makeElement("div", undefined, {
      position: "absolute",
      top: `${ITEM_HEIGHT}px`,
      left: "2px",
      right: "2px",
      height: `${ITEM_HEIGHT}px`,
      boxSizing: "border-box",
      borderTop: "2px solid #94a3b8",
      borderBottom: "2px solid #94a3b8",
      background: "rgba(255,255,255,0.12)",
      pointerEvents: "none"
    });

    viewport.appendChild(selectionFrame);

    group.append(upButton, viewport, downButton);
    parent.appendChild(group);

    // Position selected item in the middle.
    function render(smooth = true) {
      const offset =
        ITEM_HEIGHT - selectedIndex * ITEM_HEIGHT;

      track.style.transition = smooth
        ? "transform 140ms ease-out"
        : "none";

      track.style.transform =
        `translateY(${offset}px)`;
    }

    // Set selected item
    function setIndex(index, smooth = true) {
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

      // Reset validation when this wheel changes.
      setStatus(null);

      if (typeof onChange === "function") {
        onChange(options[selectedIndex]);
      }
    }

    // Up/down buttons
    upButton.addEventListener("click", () => {
      setIndex(selectedIndex - 1);
    });

    downButton.addEventListener("click", () => {
      setIndex(selectedIndex + 1);
    });

    // Pointer drag — works with touch and mouse
    viewport.addEventListener("pointerdown", event => {

      if (event.pointerType === "mouse" && event.button !== 0) {
        return;
      }

      dragStartY = event.clientY;
      dragStartIndex = selectedIndex;
      activePointerId = event.pointerId;

      viewport.style.cursor = "grabbing";
      track.style.transition = "none";

      try {
        viewport.setPointerCapture(event.pointerId);
      } catch (error) {
        console.warn("Pointer capture unavailable:", error);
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
        ITEM_HEIGHT -
        dragStartIndex * ITEM_HEIGHT +
        movement;

      track.style.transform =
        `translateY(${offset}px)`;

      event.preventDefault();
    });

    function finishDrag(event, commit = true) {

      if (
        dragStartY === null ||
        event.pointerId !== activePointerId
      ) {
        return;
      }

      const movement = event.clientY - dragStartY;

      const steps = commit
        ? Math.round(movement / ITEM_HEIGHT)
        : 0;

      const newIndex = dragStartIndex - steps;

      dragStartY = null;
      activePointerId = null;

      viewport.style.cursor = "grab";

      setIndex(newIndex, true);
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
        selectedIndex + (event.deltaY > 0 ? 1 : -1)
      );
    }, { passive: false });

    // Validation status: correct, wrong or neutral
    function setStatus(status) {

      let colour = "#cbd5e1";
      let background = "rgba(255,255,255,0.12)";

      if (status === "correct") {
        colour = "#16a34a";
        background = "rgba(22,163,74,0.10)";
      }

      if (status === "wrong") {
        colour = "#dc2626";
        background = "rgba(220,38,38,0.10)";
      }

      viewport.style.borderColor = colour;
      selectionFrame.style.borderTopColor = colour;
      selectionFrame.style.borderBottomColor = colour;
      selectionFrame.style.background = background;
    }

    // Initial empty selection
    render(false);

    return {
      getSelected() {
        return options[selectedIndex];
      },

      setStatus,

      reset() {
        setIndex(0, false);
        setStatus(null);
      }
    };
  };

})();
