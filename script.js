// ======================================================
// OHM — RESISTOR SCANNER
// Automatic camera, square capture, AI recognition and
// editable four-band colour code.
// ======================================================

(() => {
  "use strict";

  // ----------------------------------------------------
  // REQUIRED PAGE ELEMENTS
  // ----------------------------------------------------
  const startBtn = document.getElementById("start-btn");
  const scannerChoice = document.getElementById("scanner-choice");
  const startCameraBtn = document.getElementById("start-camera-btn");
  const manualEntryBtn = document.getElementById("manual-entry-btn");
  const labelContainer = document.getElementById("label-container");
  const webcam = document.getElementById("webcam");
  const inputSection = document.getElementById("input-section");
  const resultSection = document.getElementById("result-section");

  if (
    !startBtn || !scannerChoice || !startCameraBtn || !manualEntryBtn ||
    !labelContainer || !webcam || !inputSection || !resultSection
  ) {
    console.error("OHM scanner: required HTML elements are missing.");
    return;
  }

  // Remove controls left behind by an older version of the script.
  ["camera-controls", "capture-controls", "captured-preview", "switch-camera-btn"].forEach((id) => {
    document.getElementById(id)?.remove();
  });

  const MODEL_URL = "../model/";
  const ITEM_HEIGHT = 36;

  // Provisional threshold for the uncertainty warning.
  // Validate this value with real test photos before treating it as definitive.
  const UNCERTAIN_PREDICTION_THRESHOLD = 0.80;

  // Keep the camera and model idle until the user chooses photo scanning.
  inputSection.hidden = true;
  resultSection.hidden = true;
  startBtn.hidden = true;

  // ----------------------------------------------------
  // COLOUR DATA
  // ----------------------------------------------------
  const MULTIPLIER_COLORS = [
    { name: "Black", hex: "#171717", factor: 1 },
    { name: "Brown", hex: "#8B4513", factor: 10 },
    { name: "Red", hex: "#D32F2F", factor: 100 },
    { name: "Orange", hex: "#F57C00", factor: 1000 },
    { name: "Yellow", hex: "#FBC02D", factor: 10000 },
    { name: "Green", hex: "#2E8B57", factor: 100000 },
    { name: "Blue", hex: "#1976D2", factor: 1000000 },
    { name: "Violet", hex: "#7E57C2", factor: 10000000 },
    { name: "Grey", hex: "#808080", factor: 100000000 },
    { name: "White", hex: "#F5F5F5", factor: 1000000000 },
    { name: "Gold", hex: "#D4AF37", factor: 0.1 },
    { name: "Silver", hex: "#C0C0C0", factor: 0.01 }
  ];

  const FIRST_DIGIT_COLORS = [
    { name: "Brown", hex: "#8B4513", digit: 1 },
    { name: "Red", hex: "#D32F2F", digit: 2 },
    { name: "Orange", hex: "#F57C00", digit: 3 },
    { name: "Yellow", hex: "#FBC02D", digit: 4 },
    { name: "Green", hex: "#2E8B57", digit: 5 },
    { name: "Blue", hex: "#1976D2", digit: 6 },
    { name: "Violet", hex: "#7E57C2", digit: 7 },
    { name: "Grey", hex: "#808080", digit: 8 },
    { name: "White", hex: "#F5F5F5", digit: 9 }
  ];

  const SECOND_DIGIT_COLORS = [
    { name: "Black", hex: "#171717", digit: 0 },
    ...FIRST_DIGIT_COLORS
  ];

  // Teachable Machine classes and their four-band colour codes.
  const RESISTORS = {
    "100": {
      value: "100 Ω",
      ohms: 100,
      bands: ["Brown", "Black", "Brown", "Gold"]
    },
    "220": {
      value: "220 Ω",
      ohms: 220,
      bands: ["Red", "Red", "Brown", "Gold"]
    },
    "1k": {
      value: "1 kΩ",
      ohms: 1000,
      bands: ["Brown", "Black", "Red", "Gold"]
    },
    "2k20": {
      value: "2.2 kΩ",
      ohms: 2200,
      bands: ["Red", "Red", "Red", "Gold"]
    },
    "4k7": {
      value: "4.7 kΩ",
      ohms: 4700,
      bands: ["Yellow", "Violet", "Red", "Gold"]
    },
    "10k": {
      value: "10 kΩ",
      ohms: 10000,
      bands: ["Brown", "Black", "Orange", "Gold"]
    },
    "22k": {
      value: "22 kΩ",
      ohms: 22000,
      bands: ["Red", "Red", "Orange", "Gold"]
    },
    "47k": {
      value: "47 kΩ",
      ohms: 47000,
      bands: ["Yellow", "Violet", "Orange", "Gold"]
    }
  };

  const CLASS_ALIASES = {
    "2k2": "2k20",
    "2k20": "2k20",
    "2.2k": "2k20",
    "2,2k": "2k20"
  };

  // ----------------------------------------------------
  // STATE
  // ----------------------------------------------------
  let model = null;
  let stream = null;
  let zoomRange = null;
  let isRunning = false;
  let isAnalyzing = false;
  let startupPromise = null;

  // Prevent a browser autoplay request from racing with video.play().
  webcam.autoplay = false;
  webcam.removeAttribute("autoplay");
  webcam.muted = true;
  webcam.playsInline = true;
  webcam.setAttribute("playsinline", "");
  webcam.setAttribute("webkit-playsinline", "");
  webcam.style.width = "100%";
  webcam.style.height = "100%";
  webcam.style.objectFit = "cover";
  webcam.style.objectPosition = "center";

  // ----------------------------------------------------
  // SMALL DOM HELPERS
  // ----------------------------------------------------
  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function formatResistance(ohms) {
    const number = new Intl.NumberFormat("en-GB", {
      maximumFractionDigits: 2
    });

    if (ohms >= 1000000) return `${number.format(ohms / 1000000)} MΩ`;
    if (ohms >= 1000) return `${number.format(ohms / 1000)} kΩ`;
    return `${number.format(ohms)} Ω`;
  }

  function normaliseClassName(name) {
    const compact = String(name).trim().toLowerCase().replace(/\s/g, "");
    return CLASS_ALIASES[compact] || compact;
  }

  // ----------------------------------------------------
  // CAMERA VIEW AND GUIDANCE
  // ----------------------------------------------------
  const webcamFrameWrapper = makeElement("div", "scanner-camera-frame");
  const capturedCanvas = makeElement("canvas", "scanner-captured-preview");
  capturedCanvas.id = "captured-preview";
  capturedCanvas.hidden = true;

  const guideFrame = makeElement("div", "scanner-guide-frame");
  guideFrame.setAttribute("aria-hidden", "true");

  const cameraHint = makeElement(
    "div",
    "scanner-camera-hint",
    "Centre the resistor · Keep it in focus · Use good lighting"
  );

  inputSection.insertBefore(webcamFrameWrapper, webcam);
  webcamFrameWrapper.append(webcam, capturedCanvas, guideFrame, cameraHint);

  // Hide the unused template canvas. The captured image is drawn to our own canvas.
  const outputCanvas = document.getElementById("output-canvas");
  if (outputCanvas) outputCanvas.hidden = true;

  // ----------------------------------------------------
  // ZOOM CONTROL — BELOW THE SQUARE CAMERA VIEW
  // ----------------------------------------------------
  const cameraActionStack = makeElement("div", "scanner-camera-actions");
  cameraActionStack.id = "camera-action-stack";
  webcamFrameWrapper.insertAdjacentElement("afterend", cameraActionStack);

  const cameraControls = makeElement("section", "scanner-zoom");
  cameraControls.id = "camera-controls";
  cameraControls.hidden = true;

  const zoomHeading = makeElement("div", "scanner-zoom-heading");
  const zoomLabel = makeElement("label", "scanner-zoom-label", "Zoom");
  zoomLabel.htmlFor = "zoom-select";
  const zoomValue = makeElement("output", "scanner-zoom-value", "—");
  zoomValue.id = "zoom-value";
  zoomHeading.append(zoomLabel, zoomValue);

  const zoomSelect = document.createElement("input");
  zoomSelect.type = "range";
  zoomSelect.id = "zoom-select";
  zoomSelect.className = "scanner-zoom-slider";
  zoomSelect.min = "1";
  zoomSelect.max = "5";
  zoomSelect.step = "0.1";
  zoomSelect.value = "1";
  zoomSelect.disabled = true;
  zoomSelect.setAttribute("aria-label", "Camera zoom");

  const zoomStatus = makeElement("p", "scanner-zoom-status", "");
  zoomStatus.id = "zoom-status";
  cameraControls.append(zoomHeading, zoomSelect, zoomStatus);
  cameraActionStack.appendChild(cameraControls);

  // ----------------------------------------------------
  // PHOTO SHUTTER
  // ----------------------------------------------------
  const captureControls = makeElement("div", "scanner-capture-controls");
  captureControls.id = "capture-controls";
  captureControls.hidden = true;

  const captureBtn = document.createElement("button");
  captureBtn.type = "button";
  captureBtn.id = "capture-btn";
  captureBtn.className = "scanner-shutter";
  captureBtn.disabled = true;
  captureBtn.setAttribute("aria-label", "Take photo");
  captureBtn.title = "Take photo";

  const captureLabel = makeElement("span", "scanner-shutter-label", "Take photo");
  captureControls.append(captureBtn, captureLabel);
  cameraActionStack.appendChild(captureControls);

  // Status, prediction and the new-scan button are kept below the preview.
  const captureStatus = makeElement("p", "scanner-status", "");
  captureStatus.id = "capture-status";
  captureStatus.setAttribute("aria-live", "polite");
  resultSection.appendChild(captureStatus);

  const newScanBtn = document.createElement("button");
  newScanBtn.type = "button";
  newScanBtn.id = "new-scan-btn";
  newScanBtn.className = "scanner-new-scan";
  newScanBtn.textContent = "Scan another resistor";
  newScanBtn.hidden = true;
  resultSection.appendChild(newScanBtn);

  const backOptionsBtn = makeElement("button", "scanner-back-options", "Choose another method");
  backOptionsBtn.type = "button";
  backOptionsBtn.hidden = true;
  resultSection.appendChild(backOptionsBtn);

  startBtn.type = "button";
  startBtn.textContent = "Try again";
  startBtn.hidden = true;
  startBtn.classList.add("scanner-retry");

  // ----------------------------------------------------
  // MODEL
  // ----------------------------------------------------
  async function loadModel() {
    if (model) return model;

    if (typeof tmImage === "undefined") {
      throw new Error("The image recognition library could not be loaded.");
    }

    model = await tmImage.load(
      `${MODEL_URL}model.json`,
      `${MODEL_URL}metadata.json`
    );

    return model;
  }

  // ----------------------------------------------------
  // CAMERA STARTUP
  // ----------------------------------------------------
  async function waitForVideoMetadata(video, timeoutMs = 12000) {
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) return;

    await new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        cleanup();
        reject(new Error("The camera did not become ready in time."));
      }, timeoutMs);

      function cleanup() {
        window.clearTimeout(timeout);
        video.removeEventListener("loadedmetadata", onReady);
        video.removeEventListener("error", onError);
      }

      function onReady() {
        cleanup();
        resolve();
      }

      function onError() {
        cleanup();
        reject(new Error("The browser could not load the camera video."));
      }

      video.addEventListener("loadedmetadata", onReady, { once: true });
      video.addEventListener("error", onError, { once: true });
    });
  }

  async function openRearCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Camera access is not available in this browser.");
    }

    const baseVideo = {
      width: { ideal: 1920 },
      height: { ideal: 1080 }
    };

    let newStream;

    // Prefer the rear camera. If exact selection is unsupported, retry with a preference.
    try {
      newStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { ...baseVideo, facingMode: { exact: "environment" } }
      });
    } catch (firstError) {
      if (["NotAllowedError", "PermissionDeniedError", "NotReadableError"].includes(firstError.name)) {
        throw firstError;
      }

      newStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { ...baseVideo, facingMode: { ideal: "environment" } }
      });
    }

    const track = newStream.getVideoTracks()[0];
    if (!track) {
      newStream.getTracks().forEach((item) => item.stop());
      throw new Error("No camera video track was found.");
    }

    stream = newStream;
    webcam.srcObject = stream;

    try {
      await waitForVideoMetadata(webcam);
      await webcam.play();
    } catch (error) {
      newStream.getTracks().forEach((item) => item.stop());
      stream = null;
      webcam.srcObject = null;
      throw error;
    }

    return track;
  }

  // ----------------------------------------------------
  // NATIVE CAMERA ZOOM
  // ----------------------------------------------------
  function detectNativeZoom(track) {
    zoomRange = null;
    zoomSelect.disabled = true;
    zoomStatus.textContent = "";
    zoomValue.textContent = "—";

    let capabilities = {};
    try {
      capabilities = typeof track.getCapabilities === "function"
        ? track.getCapabilities()
        : {};
    } catch (error) {
      console.warn("Camera zoom capabilities are unavailable:", error);
    }

    const range = capabilities.zoom;
    if (!range || typeof range.min !== "number" || typeof range.max !== "number" || range.max <= range.min) {
      zoomStatus.textContent = "Zoom is not supported by this camera.";
      return false;
    }

    zoomRange = range;
    const step = Number(range.step) || 0.1;
    let defaultZoom = Math.min(range.max, Math.max(range.min, 1));

    if (step > 0) {
      defaultZoom = range.min + Math.round((defaultZoom - range.min) / step) * step;
    }

    zoomSelect.min = String(range.min);
    zoomSelect.max = String(range.max);
    zoomSelect.step = String(step);
    zoomSelect.value = String(defaultZoom);
    zoomSelect.disabled = false;
    zoomValue.textContent = `${defaultZoom.toFixed(1)}×`;
    return true;
  }

  async function applyHardwareZoom(value) {
    if (!stream || !zoomRange) return;

    const track = stream.getVideoTracks()[0];
    const min = zoomRange.min;
    const max = zoomRange.max;
    const step = Number(zoomRange.step) || 0;
    let actualZoom = Math.max(min, Math.min(max, Number(value)));

    if (step > 0) {
      actualZoom = min + Math.round((actualZoom - min) / step) * step;
    }

    try {
      await track.applyConstraints({ advanced: [{ zoom: actualZoom }] });
      zoomSelect.value = String(actualZoom);
      zoomValue.textContent = `${actualZoom.toFixed(1)}×`;
      zoomStatus.textContent = "";
    } catch (error) {
      console.warn("Could not change camera zoom:", error);
      zoomStatus.textContent = "Could not change zoom.";
    }
  }

  zoomSelect.addEventListener("input", () => {
    zoomValue.textContent = `${Number(zoomSelect.value).toFixed(1)}×`;
  });
  zoomSelect.addEventListener("change", () => applyHardwareZoom(zoomSelect.value));

  // ----------------------------------------------------
  // 3D-STYLE COLOUR WHEELS — SWATCHES ONLY, NO ARROWS
  // ----------------------------------------------------
   function createColorWheel(parent, title, colors, selectedName, onChange) {
    const group = makeElement("div", "scanner-wheel-group");
    const heading = makeElement("div", "scanner-wheel-title", title);
    const viewport = makeElement("div", "scanner-wheel-viewport");
    viewport.setAttribute("role", "group");
    viewport.setAttribute("aria-label", `${title} colour selector`);
    viewport.tabIndex = 0;

    const track = makeElement("div", "scanner-wheel-track");
    Object.assign(track.style, {
      display: "flex",
      flexDirection: "column",
      gap: "0",
      margin: "0",
      padding: "0",
      top: "0",
      left: "0",
      right: "0",
      position: "absolute",
      width: "100%",
      willChange: "transform"
    });

    // Force every colour row to use exactly the same height.
    colors.forEach((color) => {
      const item = makeElement("div", "scanner-wheel-item");
      item.style.setProperty("height", `${ITEM_HEIGHT}px`, "important");
      item.style.setProperty("min-height", `${ITEM_HEIGHT}px`, "important");
      item.style.setProperty("max-height", `${ITEM_HEIGHT}px`, "important");
      item.style.setProperty("flex", `0 0 ${ITEM_HEIGHT}px`, "important");
      item.style.setProperty("box-sizing", "border-box", "important");
      item.style.setProperty("margin", "0", "important");
      item.style.setProperty("padding", "0", "important");
      item.style.setProperty("display", "flex", "important");
      item.style.setProperty("align-items", "center", "important");
      item.style.setProperty("justify-content", "center", "important");

      const swatch = makeElement("span", "scanner-wheel-swatch");
      swatch.style.setProperty("--swatch-colour", color.hex);
      swatch.setAttribute("aria-hidden", "true");
      item.appendChild(swatch);
      track.appendChild(item);
    });

    const selection = makeElement("div", "scanner-wheel-selection");
    selection.setAttribute("aria-hidden", "true");
    selection.style.setProperty("height", `${ITEM_HEIGHT}px`, "important");
    selection.style.setProperty("box-sizing", "border-box", "important");
    viewport.append(track, selection);
    group.append(heading, viewport);
    parent.appendChild(group);

    let selectedIndex = colors.findIndex((color) => color.name === selectedName);
    if (selectedIndex < 0) selectedIndex = 0;

    function getViewportInnerHeight() {
      return viewport.clientHeight || 106;
    }

    function getSelectionTop() {
      return (getViewportInnerHeight() - ITEM_HEIGHT) / 2;
    }

    // Measure the selected row's actual position inside the track.
    // This avoids relying on an assumed row height or stale first-render layout.
    function getCenteredOffset(index) {
      const selectedItem = track.children[index];
      if (!selectedItem) return getSelectionTop();

      const trackRect = track.getBoundingClientRect();
      const itemRect = selectedItem.getBoundingClientRect();
      const itemTopInsideTrack = itemRect.top - trackRect.top;
      const itemCentreInsideTrack = itemTopInsideTrack + itemRect.height / 2;
      const targetCentre = getSelectionTop() + ITEM_HEIGHT / 2;

      return targetCentre - itemCentreInsideTrack;
    }

    function getRowHeight(index) {
      const row = track.children[index];
      const measured = row?.getBoundingClientRect().height || 0;
      return measured > 0 ? measured : ITEM_HEIGHT;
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

      // Keep a subtle cylindrical depth effect without moving the colour rows.
      Array.from(track.children).forEach((item, index) => {
        const distance = Math.abs(index - selectedIndex);
        item.style.opacity = distance === 0 ? "1" : distance === 1 ? "0.82" : "0.58";
      });
    }

    function setSelectedIndex(index, smooth = true, notify = true) {
      const next = Math.max(0, Math.min(colors.length - 1, index));
      const changed = next !== selectedIndex;
      selectedIndex = next;
      renderWheel(smooth);
      if (changed && notify) onChange(colors[selectedIndex]);
    }

    let dragStartY = null;
    let dragStartIndex = 0;
    let activePointerId = null;

    viewport.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      dragStartY = event.clientY;
      dragStartIndex = selectedIndex;
      activePointerId = event.pointerId;
      viewport.classList.add("is-dragging");
      track.style.transition = "none";

      try {
        viewport.setPointerCapture(event.pointerId);
      } catch (error) {
        console.debug("Pointer capture is unavailable:", error);
      }

      event.preventDefault();
    });

    viewport.addEventListener("pointermove", (event) => {
      if (dragStartY === null || event.pointerId !== activePointerId) return;
      const movement = event.clientY - dragStartY;
      const offset = getCenteredOffset(dragStartIndex) + movement;
      track.style.transform = `translate3d(0, ${offset}px, 0)`;
    });

    function finishDrag(event, commit) {
      if (dragStartY === null) return;
      if (event && event.pointerId !== activePointerId) return;

      let nextIndex = dragStartIndex;
      if (commit && event) {
        const movement = event.clientY - dragStartY;
        const rowHeight = getRowHeight(dragStartIndex);
        nextIndex = dragStartIndex - Math.round(movement / rowHeight);
      }

      dragStartY = null;
      activePointerId = null;
      viewport.classList.remove("is-dragging");
      setSelectedIndex(nextIndex, true, true);
    }

    viewport.addEventListener("pointerup", (event) => finishDrag(event, true));
    viewport.addEventListener("pointercancel", (event) => finishDrag(event, false));

    viewport.addEventListener("wheel", (event) => {
      event.preventDefault();
      setSelectedIndex(selectedIndex + (event.deltaY > 0 ? 1 : -1));
    }, { passive: false });

    viewport.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSelectedIndex(selectedIndex + 1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedIndex(selectedIndex - 1);
      }
    });

    // First position after CSS/layout is applied, then confirm after the next paint.
    renderWheel(false);
    requestAnimationFrame(() => {
      renderWheel(false);
      requestAnimationFrame(() => renderWheel(false));
    });

    window.addEventListener("resize", () => renderWheel(false), { passive: true });
  }
  function createFixedGoldBand(parent) {
    const group = makeElement("div", "scanner-wheel-group");
    const heading = makeElement("div", "scanner-wheel-title", "Band 4");
    const viewport = makeElement("div", "scanner-wheel-viewport scanner-wheel-fixed");
    const swatch = makeElement("span", "scanner-wheel-swatch");
    swatch.style.setProperty("--swatch-colour", "#D4AF37");
    viewport.appendChild(swatch);
    group.append(heading, viewport);
    parent.appendChild(group);
  }

  // ----------------------------------------------------
  // MANUAL COLOUR-CODE CORRECTION
  // ----------------------------------------------------
  function buildManualEditor(container, resistor, manualMode = false) {
    container.replaceChildren();

    const resultPanel = makeElement("section", "scanner-value-panel");
    const resultLabel = makeElement("div", "scanner-value-label", "RESISTANCE VALUE");
    const resultValue = makeElement("div", "scanner-value-number", formatResistance(resistor.ohms));
    resultPanel.append(resultLabel, resultValue);

    const correctionPanel = makeElement("section", "scanner-correction-panel");
    const correctionTitle = makeElement(
      "h2",
      "scanner-correction-title",
      manualMode ? "Enter colour code" : "Colour code correction"
    );
    const correctionHelp = makeElement(
      "p",
      "scanner-correction-help",
      manualMode
        ? "Select the colour of each band to calculate the resistor's resistance value."
        : "Check the detected colour bands. Adjust them if the resistance value needs correcting."
    );

    const wheelsRow = makeElement("div", "scanner-wheels-row");

    // Attach the wheel container BEFORE measuring wheel dimensions.
    // Otherwise the viewport has zero height during the first render,
    // which places the detected colour between two swatches initially.
    correctionPanel.append(correctionTitle, correctionHelp, wheelsRow);
    container.append(resultPanel, correctionPanel);

    const first = FIRST_DIGIT_COLORS.find((colour) => colour.name === resistor.bands[0]) || FIRST_DIGIT_COLORS[0];
    const second = SECOND_DIGIT_COLORS.find((colour) => colour.name === resistor.bands[1]) || SECOND_DIGIT_COLORS[0];
    const multiplier = MULTIPLIER_COLORS.find((colour) => colour.name === resistor.bands[2]) || MULTIPLIER_COLORS[1];

    let selectedFirst = first;
    let selectedSecond = second;
    let selectedMultiplier = multiplier;

    function updateResistance() {
      const ohms = (selectedFirst.digit * 10 + selectedSecond.digit) * selectedMultiplier.factor;
      resultValue.textContent = formatResistance(ohms);
    }

    createColorWheel(wheelsRow, "Band 1", FIRST_DIGIT_COLORS, first.name, (colour) => {
      selectedFirst = colour;
      updateResistance();
    });

    createColorWheel(wheelsRow, "Band 2", SECOND_DIGIT_COLORS, second.name, (colour) => {
      selectedSecond = colour;
      updateResistance();
    });

    createColorWheel(wheelsRow, "Band 3", MULTIPLIER_COLORS, multiplier.name, (colour) => {
      selectedMultiplier = colour;
      updateResistance();
    });

    createFixedGoldBand(wheelsRow);
  }

  function renderAiFeedback(probability) {
    const feedback = makeElement("div", "scanner-ai-feedback");
    const confidence = Number(probability);
    const isUncertain =
      Number.isFinite(confidence) &&
      confidence < UNCERTAIN_PREDICTION_THRESHOLD;

    if (isUncertain) {
      const warning = makeElement("div", "scanner-uncertain-warning");
      warning.setAttribute("role", "alert");

      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      icon.setAttribute("class", "scanner-warning-icon");
      icon.setAttribute("viewBox", "0 0 24 24");
      icon.setAttribute("aria-hidden", "true");

      const triangle = document.createElementNS("http://www.w3.org/2000/svg", "path");
      triangle.setAttribute("d", "M12 2.8 23 21H1L12 2.8Z");
      triangle.setAttribute("fill", "currentColor");

      const exclamation = document.createElementNS("http://www.w3.org/2000/svg", "path");
      exclamation.setAttribute("d", "M12 8.5v5.7");
      exclamation.setAttribute("stroke", "#fff");
      exclamation.setAttribute("stroke-width", "2");
      exclamation.setAttribute("stroke-linecap", "round");

      const exclamationDot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      exclamationDot.setAttribute("cx", "12");
      exclamationDot.setAttribute("cy", "17.2");
      exclamationDot.setAttribute("r", "1.1");
      exclamationDot.setAttribute("fill", "#fff");

      icon.append(triangle, exclamation, exclamationDot);

      const warningText = makeElement(
        "span",
        "",
        "Uncertain prediction — check colour bands."
      );
      warning.append(icon, warningText);
      feedback.appendChild(warning);
    }

    const disclaimer = makeElement(
      "p",
      "scanner-ai-disclaimer",
      "AI predictions can be inaccurate."
    );
    feedback.appendChild(disclaimer);

    // Keep the feedback between the predicted value and the colour controls.
    const correctionPanel = labelContainer.children[1] || null;
    labelContainer.insertBefore(feedback, correctionPanel);
  }

  function renderPrediction(predictions) {
    if (!Array.isArray(predictions) || predictions.length === 0) {
      throw new Error("The recognition model returned no results.");
    }

    const sorted = [...predictions].sort((a, b) => b.probability - a.probability);
    const best = sorted[0];
    const className = normaliseClassName(best.className);
    const resistor = RESISTORS[className];

    if (!resistor) {
      labelContainer.replaceChildren(
        makeElement("p", "scanner-error-message", "This resistor could not be identified. Try another photo with clear lighting.")
      );
      return false;
    }

    buildManualEditor(labelContainer, resistor);
    renderAiFeedback(best.probability);
    return true;
  }

  // ----------------------------------------------------
  // PHOTO CAPTURE — CENTRE-CROP TO A TRUE SQUARE
  // ----------------------------------------------------
  async function captureAndAnalyze() {
    if (!isRunning || isAnalyzing) return;

    if (webcam.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !webcam.videoWidth || !webcam.videoHeight) {
      captureStatus.textContent = "The camera is not ready yet. Please try again.";
      return;
    }

    isAnalyzing = true;
    captureBtn.disabled = true;
    zoomSelect.disabled = true;

    try {
      const sourceWidth = webcam.videoWidth;
      const sourceHeight = webcam.videoHeight;
      const cropSize = Math.min(sourceWidth, sourceHeight);
      const sourceX = Math.floor((sourceWidth - cropSize) / 2);
      const sourceY = Math.floor((sourceHeight - cropSize) / 2);

      capturedCanvas.width = cropSize;
      capturedCanvas.height = cropSize;
      const context = capturedCanvas.getContext("2d");
      if (!context) throw new Error("Could not prepare the photo for analysis.");

      context.drawImage(
        webcam,
        sourceX,
        sourceY,
        cropSize,
        cropSize,
        0,
        0,
        cropSize,
        cropSize
      );

      webcam.hidden = true;
      capturedCanvas.hidden = false;
      guideFrame.hidden = true;
      cameraHint.hidden = true;
      cameraControls.hidden = true;
      captureControls.hidden = true;

      labelContainer.replaceChildren();
      captureStatus.textContent = "Identifying resistor...";
      await loadModel();
      const predictions = await model.predict(capturedCanvas);
      renderPrediction(predictions);

      captureStatus.textContent = "";
      newScanBtn.hidden = false;
      backOptionsBtn.hidden = false;
    } catch (error) {
      console.error("Photo analysis failed:", error);
      captureStatus.textContent = `Analysis failed: ${error.message}`;
      newScanBtn.hidden = false;
      backOptionsBtn.hidden = false;
    } finally {
      isAnalyzing = false;
      captureBtn.disabled = false;
    }
  }

  // ----------------------------------------------------
  // START A NEW SCAN WITHOUT REOPENING THE CAMERA
  // ----------------------------------------------------
  function resetForNewScan() {
    if (!isRunning) return;

    capturedCanvas.hidden = true;
    webcam.hidden = false;
    guideFrame.hidden = false;
    cameraHint.hidden = false;
    cameraControls.hidden = false;
    captureControls.hidden = false;

    labelContainer.replaceChildren();
    captureStatus.textContent = "";
    newScanBtn.hidden = true;
    backOptionsBtn.hidden = true;

    captureBtn.disabled = false;
    zoomSelect.disabled = !zoomRange;
    isAnalyzing = false;
  }

  // ----------------------------------------------------
  // START SCANNER — LOCKED TO ONE STARTUP ATTEMPT
  // ----------------------------------------------------
  async function startScanner() {
    if (isRunning) return;
    if (startupPromise) return startupPromise;

    startupPromise = (async () => {
      startBtn.hidden = true;
      startBtn.disabled = true;
      captureStatus.textContent = "Preparing scanner...";
      cameraControls.hidden = true;
      captureControls.hidden = true;
      zoomSelect.disabled = true;

      try {
        await loadModel();
        captureStatus.textContent = "Opening camera...";
        const track = await openRearCamera();

        isRunning = true;
        detectNativeZoom(track);

        webcam.hidden = false;
        capturedCanvas.hidden = true;
        guideFrame.hidden = false;
        cameraHint.hidden = false;
        cameraControls.hidden = false;
        captureControls.hidden = false;
        captureBtn.disabled = false;
        captureStatus.textContent = "";
        labelContainer.replaceChildren();
        newScanBtn.hidden = true;
        backOptionsBtn.hidden = true;
      } catch (error) {
        console.error("Scanner startup failed:", error);
        if (stream) {
          stream.getTracks().forEach((trackItem) => trackItem.stop());
          stream = null;
        }
        webcam.pause();
        webcam.srcObject = null;
        isRunning = false;

        cameraControls.hidden = true;
        captureControls.hidden = true;
        guideFrame.hidden = true;
        cameraHint.hidden = true;
        startBtn.textContent = "Try again";
        startBtn.hidden = false;
        backOptionsBtn.hidden = false;
        captureStatus.textContent = `Camera unavailable: ${error.message}`;
      } finally {
        startBtn.disabled = false;
      }
    })();

    try {
      await startupPromise;
    } finally {
      startupPromise = null;
    }
  }

  // ----------------------------------------------------
  // STOP CAMERA ON PAGE EXIT
  // ----------------------------------------------------
  function stopVideoStream() {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }
    webcam.pause();
    webcam.srcObject = null;
  }

  function stopScanner() {
    isRunning = false;
    isAnalyzing = false;
    zoomRange = null;
    stopVideoStream();
  }

  // ----------------------------------------------------
  // SCANNER ENTRY OPTIONS
  // ----------------------------------------------------
  function openPhotoScanner() {
    scannerChoice.hidden = true;
    inputSection.hidden = false;
    resultSection.hidden = false;
    labelContainer.replaceChildren();
    captureStatus.textContent = "";
    newScanBtn.hidden = true;
    backOptionsBtn.hidden = true;
    startScanner();
  }

  function openManualEntry() {
    scannerChoice.hidden = true;
    inputSection.hidden = true;
    resultSection.hidden = false;
    captureStatus.textContent = "";
    newScanBtn.hidden = true;
    backOptionsBtn.hidden = false;

    const defaultResistor = {
      value: "100 Ω",
      ohms: 100,
      bands: ["Brown", "Black", "Brown", "Gold"]
    };

    buildManualEditor(labelContainer, defaultResistor, true);
  }

  function returnToOptions() {
    stopScanner();
    scannerChoice.hidden = false;
    inputSection.hidden = true;
    resultSection.hidden = true;
    startBtn.hidden = true;
    labelContainer.replaceChildren();
    captureStatus.textContent = "";
    newScanBtn.hidden = true;
    backOptionsBtn.hidden = true;
    startBtn.textContent = "Try again";
  }

  captureBtn.addEventListener("click", captureAndAnalyze);
  newScanBtn.addEventListener("click", resetForNewScan);
  startBtn.addEventListener("click", startScanner);
  startCameraBtn.addEventListener("click", openPhotoScanner);
  manualEntryBtn.addEventListener("click", openManualEntry);
  backOptionsBtn.addEventListener("click", returnToOptions);
  window.addEventListener("pagehide", stopScanner);
})();
