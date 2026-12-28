
// ======================================================
// RESISTOR SCANNER
// Photo recognition + native zoom + manual colour wheels
// ======================================================

// CLEAN UP OLD CONTROLS
document.getElementById("camera-controls")?.remove();
document.getElementById("capture-controls")?.remove();
document.getElementById("captured-preview")?.remove();
document.getElementById("switch-camera-btn")?.remove();

const startBtn = document.getElementById("start-btn");
const labelContainer = document.getElementById("label-container");
const webcam = document.getElementById("webcam");
const MODEL_URL = "./model/";

if (!startBtn || !labelContainer || !webcam) {
  throw new Error("Scanner HTML elements could not be found.");
}

// SETTINGS
const CONFIDENCE_WARNING_THRESHOLD = 0.70;
const WHEEL_ITEM_HEIGHT = 42;

// COLOUR DATABASE
const MULTIPLIER_COLORS = [
  { name: "Zwart", hex: "#171717", factor: 1 },
  { name: "Bruin", hex: "#8B4513", factor: 10 },
  { name: "Rood", hex: "#D32F2F", factor: 100 },
  { name: "Oranje", hex: "#F57C00", factor: 1000 },
  { name: "Geel", hex: "#FBC02D", factor: 10000 },
  { name: "Groen", hex: "#2E8B57", factor: 100000 },
  { name: "Blauw", hex: "#1976D2", factor: 1000000 },
  { name: "Violet", hex: "#7E57C2", factor: 10000000 },
  { name: "Grijs", hex: "#808080", factor: 100000000 },
  { name: "Wit", hex: "#F5F5F5", factor: 1000000000 },
  { name: "Goud", hex: "#D4AF37", factor: 0.1 },
  { name: "Zilver", hex: "#C0C0C0", factor: 0.01 }
];

const FIRST_DIGIT_COLORS = [
  { name: "Bruin", hex: "#8B4513", digit: 1 },
  { name: "Rood", hex: "#D32F2F", digit: 2 },
  { name: "Oranje", hex: "#F57C00", digit: 3 },
  { name: "Geel", hex: "#FBC02D", digit: 4 },
  { name: "Groen", hex: "#2E8B57", digit: 5 },
  { name: "Blauw", hex: "#1976D2", digit: 6 },
  { name: "Violet", hex: "#7E57C2", digit: 7 },
  { name: "Grijs", hex: "#808080", digit: 8 },
  { name: "Wit", hex: "#F5F5F5", digit: 9 }
];

const SECOND_DIGIT_COLORS = [
  { name: "Zwart", hex: "#171717", digit: 0 },
  ...FIRST_DIGIT_COLORS
];

// AI CLASS DATABASE
// Gold is the fixed fourth band (+/-5% assumption).

const RESISTORS = {
  "100": {
    value: "100 Ω",
    ohms: 100,
    bands: ["Bruin", "Zwart", "Bruin", "Goud"]
  },
  "220": {
    value: "220 Ω",
    ohms: 220,
    bands: ["Rood", "Rood", "Bruin", "Goud"]
  },
  "1k": {
    value: "1 kΩ",
    ohms: 1000,
    bands: ["Bruin", "Zwart", "Rood", "Goud"]
  },
  "2k20": {
    value: "2,2 kΩ",
    ohms: 2200,
    bands: ["Rood", "Rood", "Rood", "Goud"]
  },
  "4k7": {
    value: "4,7 kΩ",
    ohms: 4700,
    bands: ["Geel", "Violet", "Rood", "Goud"]
  },
  "10k": {
    value: "10 kΩ",
    ohms: 10000,
    bands: ["Bruin", "Zwart", "Oranje", "Goud"]
  },
  "22k": {
    value: "22 kΩ",
    ohms: 22000,
    bands: ["Rood", "Rood", "Oranje", "Goud"]
  },
  "47k": {
    value: "47 kΩ",
    ohms: 47000,
    bands: ["Geel", "Violet", "Oranje", "Goud"]
  }
};

const CLASS_ALIASES = {
  "2k2": "2k20",
  "2k20": "2k20",
  "2.2k": "2k20",
  "2,2k": "2k20"
};

// GLOBAL STATE
let model = null;
let stream = null;
let isRunning = false;
let isAnalyzing = false;
let zoomRange = null;

// VIDEO SETUP
webcam.setAttribute("playsinline", "");
webcam.setAttribute("webkit-playsinline", "");
webcam.muted = true;
webcam.autoplay = true;
webcam.style.transform = "none";
webcam.style.width = "100%";
webcam.style.maxWidth = "100%";

// ---------- CAMERA GUIDANCE FRAME ----------


// ---------- CAMERA GUIDANCE FRAME ----------

const webcamFrameWrapper = document.createElement("div");
webcamFrameWrapper.className = "scanner-camera-frame";

webcamFrameWrapper.style.cssText = `
  position: relative;
  width: 100%;
  max-width: 500px;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  border-radius: 0;
  line-height: 0;
  margin: 0 auto;
  background: #111;
`;

webcam.parentNode.insertBefore(webcamFrameWrapper, webcam);
webcamFrameWrapper.appendChild(webcam);

webcam.style.display = "block";
webcam.style.position = "absolute";
webcam.style.top = "0";
webcam.style.left = "0";
webcam.style.width = "100%";
webcam.style.height = "100%";
webcam.style.objectFit = "cover";
webcam.style.objectPosition = "center";

// Central horizontal guide

const guideFrame = document.createElement("div");
guideFrame.id = "guide-frame";

guideFrame.style.cssText = `
  position: absolute;
  left: 10%;
  top: 36%;
  width: 80%;
  height: 28%;
  box-sizing: border-box;
  border: 2px solid rgba(255,255,255,0.9);
  border-radius: 0;
  box-shadow: 0 0 0 999px rgba(0,0,0,0.14);
  pointer-events: none;
  z-index: 5;
`;

webcamFrameWrapper.appendChild(guideFrame);
guideFrame.style.display = "none";

// Camera guidance text

const cameraHint = createElement(
  "div",
  "Centre the resistor • Keep it in focus • Use good lighting"
);

cameraHint.id = "camera-hint";
cameraHint.className = "scanner-camera-hint";
cameraHint.hidden = true;

webcamFrameWrapper.appendChild(cameraHint);

const originalWebcamDisplay = webcam.style.display;


const originalWebcamDisplay = webcam.style.display;

// GENERIC HELPERS
function createElement(tag, text, styles = {}) {
  const element = document.createElement(tag);

  if (text !== undefined && text !== null) {
    element.textContent = text;
  }

  Object.assign(element.style, styles);
  return element;
}

function normaliseClassName(name) {
  const compact = String(name)
    .trim()
    .toLowerCase()
    .replace(/\s/g, "");

  return CLASS_ALIASES[compact] || compact;
}

function formatResistance(ohms) {
  const formatter = new Intl.NumberFormat("nl-BE", {
    maximumFractionDigits: 2
  });

  if (ohms >= 1000000) {
    return `${formatter.format(ohms / 1000000)} MΩ`;
  }

  if (ohms >= 1000) {
    return `${formatter.format(ohms / 1000)} kΩ`;
  }

  return `${formatter.format(ohms)} Ω`;
}

// CAMERA CONTROLS

// CAMERA CONTROLS

const cameraControls = createElement("div");
cameraControls.id = "camera-controls";
cameraControls.className = "scanner-zoom";
cameraControls.hidden = true;

const zoomLabel = createElement("label", "Zoom");
zoomLabel.htmlFor = "zoom-select";
zoomLabel.className = "scanner-zoom-label";

const zoomValue = createElement("output", "1×");
zoomValue.className = "scanner-zoom-value";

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

const zoomStatus = createElement("span", "");
zoomStatus.id = "zoom-status";
zoomStatus.className = "scanner-zoom-status";
zoomStatus.setAttribute("aria-live", "polite");

cameraControls.append(
  zoomLabel,
  zoomValue,
  zoomSelect,
  zoomStatus
);

webcamFrameWrapper.appendChild(cameraControls);

// PHOTO CONTROLS

const captureControls = createElement("div");
captureControls.id = "capture-controls";
captureControls.className = "scanner-capture-controls";
captureControls.hidden = true;

function styleButton(button) {
  button.type = "button";
  button.className = "scanner-action-button";
}

// Take photo

const captureBtn = document.createElement("button");
captureBtn.id = "capture-btn";
captureBtn.textContent = "";
captureBtn.setAttribute("aria-label", "Take photo");
captureBtn.title = "Take photo";
captureBtn.disabled = true;

styleButton(captureBtn);
captureBtn.classList.add("scanner-shutter");

// Text underneath the shutter

const captureLabel = createElement("span", "Take photo");
captureLabel.className = "scanner-shutter-label";

// Retake photo

const retakeBtn = document.createElement("button");
retakeBtn.id = "retake-btn";
retakeBtn.textContent = "Retake photo";
retakeBtn.disabled = true;
retakeBtn.style.display = "none";

styleButton(retakeBtn);
retakeBtn.classList.add("scanner-retake");

captureControls.append(
  captureBtn,
  captureLabel,
  retakeBtn
);

webcamFrameWrapper.insertAdjacentElement(
  "afterend",
  captureControls
);

// CAPTURED PHOTO PREVIEW

const capturedCanvas = document.createElement("canvas");
capturedCanvas.id = "captured-preview";

capturedCanvas.style.cssText = `
  display: none;
  width: 100%;
  max-width: 100%;
  height: auto;
  border-radius: 0;
  margin-top: 12px;
`;

webcamFrameWrapper.insertAdjacentElement(
  "afterend",
  capturedCanvas
);

// STATUS MESSAGE

const captureStatus = createElement("p", "");

captureStatus.id = "capture-status";
captureStatus.setAttribute("aria-live", "polite");

captureControls.insertAdjacentElement(
  "afterend",
  captureStatus
);


// MODEL
async function loadModel() {
  if (model) return;

  if (typeof tmImage === "undefined") {
    throw new Error("Teachable Machine library could not be loaded.");
  }

  model = await tmImage.load(
    MODEL_URL + "model.json",
    MODEL_URL + "metadata.json"
  );
}

// REAR CAMERA
async function openRearCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera access is not available in this browser.");
  }

  const newStream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { exact: "environment" },
      width: { ideal: 1920 },
      height: { ideal: 1080 }
    }
  });

  const track = newStream.getVideoTracks()[0];
  const facingMode = track.getSettings?.().facingMode;

  if (facingMode === "user") {
    newStream.getTracks().forEach(t => t.stop());
    throw new Error("The rear camera could not be selected.");
  }

  stream = newStream;
  webcam.srcObject = stream;

  await webcam.play();
  return track;
}

// NATIVE CAMERA ZOOM (PRESERVED)

function detectNativeZoom(track) {
  zoomRange = null;
  zoomSelect.disabled = true;
  zoomStatus.textContent = "";
  zoomValue.textContent = "—";

  let capabilities = {};

  try {
    capabilities = track.getCapabilities
      ? track.getCapabilities()
      : {};
  } catch (error) {
    console.warn("Could not read camera capabilities:", error);
  }

  if (
    !capabilities.zoom ||
    typeof capabilities.zoom.min !== "number" ||
    typeof capabilities.zoom.max !== "number" ||
    capabilities.zoom.max <= capabilities.zoom.min
  ) {
    zoomStatus.textContent = "Zoom unavailable";
    return false;
  }

  zoomRange = capabilities.zoom;

  const min = zoomRange.min;
  const max = zoomRange.max;
  const step = Number(zoomRange.step) || 0;

  let defaultZoom = Math.min(max, Math.max(min, 1));

  if (step > 0) {
    defaultZoom =
      min + Math.round((defaultZoom - min) / step) * step;
  }

  zoomSelect.min = String(min);
  zoomSelect.max = String(max);
  zoomSelect.step = step > 0 ? String(step) : "any";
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

  let actualZoom = Number(value);

  actualZoom = Math.max(min, Math.min(max, actualZoom));

  if (step > 0) {
    actualZoom =
      min + Math.round((actualZoom - min) / step) * step;
  }

  try {
    await track.applyConstraints({
      advanced: [{ zoom: actualZoom }]
    });

    zoomSelect.value = String(actualZoom);
    zoomValue.textContent = `${actualZoom.toFixed(1)}×`;
    zoomStatus.textContent = "";

  } catch (error) {
    console.error("Hardware zoom failed:", error);
    zoomStatus.textContent = "Could not change zoom.";
  }
}

zoomSelect.addEventListener("input", () => {
  zoomValue.textContent =
    `${Number(zoomSelect.value).toFixed(1)}×`;
});

zoomSelect.addEventListener("change", async () => {
  await applyHardwareZoom(zoomSelect.value);
});


// ======================================================
// SLOT-MACHINE COLOUR WHEEL
// ======================================================


function createColorWheel(parent, title, colors, selectedName, onChange) {
  const ITEM_HEIGHT = 42;
  const VIEW_HEIGHT = ITEM_HEIGHT * 3;

  const group = createElement("div", undefined, {
    flex: "1 1 0",
    minWidth: "0",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "5px"
  });

  group.appendChild(createElement("div", title, {
    fontSize: "12px",
    fontWeight: "700",
    textAlign: "center",
    minHeight: "30px"
  }));

  // Arrow buttons
  function makeArrow(symbol, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = symbol;
    button.setAttribute("aria-label", label);

    button.style.cssText = `
      width: 100%;
      max-width: 90px;
      height: 30px;
      border: none;
      border-radius: 6px;
      background: #e2e8f0;
      color: #334155;
      font-size: 17px;
      font-weight: bold;
      cursor: pointer;
      touch-action: manipulation;
    `;

    return button;
  }

  const upButton = makeArrow("▲", `Vorige kleur: ${title}`);
  const downButton = makeArrow("▼", `Volgende kleur: ${title}`);

  // Wheel viewport
  const viewport = createElement("div", undefined, {
    position: "relative",
    width: "100%",
    maxWidth: "112px",
    height: `${VIEW_HEIGHT}px`,
    overflow: "hidden",
    borderRadius: "10px",
    background: "#f1f5f9",
    border: "1px solid #cbd5e1",
    touchAction: "none",
    userSelect: "none",
    WebkitUserSelect: "none",
    cursor: "grab"
  });

  // Moving track
  const track = createElement("div", undefined, {
    position: "absolute",
    top: "0",
    left: "0",
    right: "0",
    width: "100%",
    pointerEvents: "none",
    willChange: "transform"
  });

  track.style.height = `${colors.length * ITEM_HEIGHT}px`;

  // Build all colour options
  colors.forEach(color => {
    const item = createElement("div", undefined, {
      height: `${ITEM_HEIGHT}px`,
      boxSizing: "border-box",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "5px",
      padding: "0 3px",
      fontSize: "11px",
      fontWeight: "500",
      whiteSpace: "nowrap"
    });

    const swatch = createElement("span", undefined, {
      display: "inline-block",
      flex: "0 0 17px",
      width: "17px",
      height: "25px",
      borderRadius: "4px",
      background: color.hex,
      border: "1px solid rgba(0,0,0,0.2)"
    });

    const name = createElement("span", color.name, {
      overflow: "hidden",
      textOverflow: "ellipsis"
    });

    item.append(swatch, name);
    track.appendChild(item);
  });

  viewport.appendChild(track);

  // Highlight the currently selected colour
  const selectionWindow = createElement("div", undefined, {
    position: "absolute",
    top: `${ITEM_HEIGHT}px`,
    left: "2px",
    right: "2px",
    height: `${ITEM_HEIGHT}px`,
    borderTop: "2px solid #2563eb",
    borderBottom: "2px solid #2563eb",
    borderRadius: "5px",
    background: "rgba(37,99,235,0.05)",
    pointerEvents: "none",
    boxSizing: "border-box"
  });

  viewport.appendChild(selectionWindow);

  group.append(
    upButton,
    viewport,
    downButton
  );

  parent.appendChild(group);

  // Initial selection
  let selectedIndex = colors.findIndex(
    color => color.name === selectedName
  );

  if (selectedIndex < 0) selectedIndex = 0;

  // Position the selected item in the centre
  function renderWheel(smooth = true) {
    const offset =
      ITEM_HEIGHT - selectedIndex * ITEM_HEIGHT;

    track.style.transition = smooth
      ? "transform 160ms ease-out"
      : "none";

    track.style.transform = `translateY(${offset}px)`;
  }

  // Change selected colour
  function setSelectedIndex(index, smooth = true, notify = true) {
    const newIndex = Math.max(
      0,
      Math.min(colors.length - 1, index)
    );

    const changed = newIndex !== selectedIndex;

    selectedIndex = newIndex;
    renderWheel(smooth);

    if (changed && notify) {
      onChange(colors[selectedIndex]);
    }
  }

  // Arrow controls
  upButton.addEventListener("click", () => {
    setSelectedIndex(selectedIndex - 1);
  });

  downButton.addEventListener("click", () => {
    setSelectedIndex(selectedIndex + 1);
  });

  // Touch and mouse dragging
  let dragStartY = null;
  let dragStartIndex = 0;
  let activePointerId = null;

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

    // Move the entire colour strip with the finger.
    track.style.transform = `translateY(${offset}px)`;
  });

  function finishDrag(event, commit = true) {
    if (
      dragStartY === null ||
      (event && event.pointerId !== activePointerId)
    ) {
      return;
    }

    let newIndex = dragStartIndex;

    if (commit && event) {
      const movement = event.clientY - dragStartY;
      const steps = Math.round(movement / ITEM_HEIGHT);

      newIndex = dragStartIndex - steps;
    }

    dragStartY = null;
    activePointerId = null;

    viewport.style.cursor = "grab";

    // Snap to the closest colour.
    setSelectedIndex(newIndex, true, true);
  }

  viewport.addEventListener("pointerup", event => {
    finishDrag(event, true);
  });

  viewport.addEventListener("pointercancel", event => {
    finishDrag(event, false);
  });

  // Support mouse-wheel scrolling as well.
  viewport.addEventListener("wheel", event => {
    event.preventDefault();

    setSelectedIndex(
      selectedIndex + (event.deltaY > 0 ? 1 : -1)
    );
  }, { passive: false });

  // Initial position
  renderWheel(false);

  // Interface used by the reset button.
  return {
    setColor(name, smooth = false) {
      const index = colors.findIndex(
        color => color.name === name
      );

      if (index >= 0) {
        setSelectedIndex(index, smooth, true);
      }
    }
  };
}

// ======================================================
// MANUAL RESISTOR EDITOR
// ======================================================

function buildManualEditor(card, resistor) {

  const section = createElement("section", undefined, {
    marginTop: "15px",
    padding: "14px",
    borderRadius: "12px",
    background: "#ffffff",
    color: "#222"
  });

  section.appendChild(createElement(
    "h3",
    "Kleurcode",
    {
      textAlign: "center",
      fontSize: "19px",
      margin: "0 0 5px"
    }
  ));

  section.appendChild(createElement(
    "p",
    "Veeg omhoog of omlaag om de kleuren aan te passen.",
    {
      textAlign: "center",
      fontSize: "12px",
      color: "#777",
      margin: "0 0 15px"
    }
  ));

  // Four bands displayed side by side
  const wheelsRow = createElement("div", undefined, {
    display: "grid",
    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
    gap: "6px",
    width: "100%",
    alignItems: "start"
  });

  let first = FIRST_DIGIT_COLORS.find(
    c => c.name === resistor.bands[0]
  ) || FIRST_DIGIT_COLORS[0];

  let second = SECOND_DIGIT_COLORS.find(
    c => c.name === resistor.bands[1]
  ) || SECOND_DIGIT_COLORS[0];

  let multiplier = MULTIPLIER_COLORS.find(
    c => c.name === resistor.bands[2]
  ) || MULTIPLIER_COLORS[1];

  // First three editable bands
  createColorWheel(
    wheelsRow,
    "Band 1",
    FIRST_DIGIT_COLORS,
    first.name,
    color => {
      first = color;
      updateResistance();
    }
  );

  createColorWheel(
    wheelsRow,
    "Band 2",
    SECOND_DIGIT_COLORS,
    second.name,
    color => {
      second = color;
      updateResistance();
    }
  );

  createColorWheel(
    wheelsRow,
    "Band 3",
    MULTIPLIER_COLORS,
    multiplier.name,
    color => {
      multiplier = color;
      updateResistance();
    }
  );

  // Fourth band: fixed gold
  const goldGroup = createElement("div", undefined, {
    minWidth: "0",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "5px"
  });

  goldGroup.appendChild(createElement(
    "div",
    "Band 4",
    {
      fontSize: "12px",
      fontWeight: "700",
      minHeight: "30px",
      textAlign: "center"
    }
  ));

  goldGroup.appendChild(createElement(
    "div",
    "VAST",
    {
      height: "30px",
      fontSize: "10px",
      fontWeight: "700",
      color: "#888",
      display: "flex",
      alignItems: "center"
    }
  ));

  const goldViewport = createElement("div", undefined, {
    height: "126px",
    width: "100%",
    maxWidth: "112px",
    background: "#f1f5f9",
    border: "1px solid #cbd5e1",
    borderRadius: "10px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center"
  });

  const goldBand = createElement("div", undefined, {
    width: "70%",
    height: "42px",
    background: "#D4AF37",
    borderRadius: "5px",
    border: "2px solid #2563eb"
  });

  goldViewport.appendChild(goldBand);
  goldGroup.appendChild(goldViewport);

  goldGroup.appendChild(createElement(
    "div",
    "Goud",
    {
      height: "30px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: "11px",
      fontWeight: "600"
    }
  ));

  wheelsRow.appendChild(goldGroup);
  section.appendChild(wheelsRow);

  // The one and only final resistance result
  const resultPanel = createElement("div", undefined, {
    marginTop: "22px",
    padding: "18px",
    textAlign: "center",
    background: "#f1f5f9",
    borderRadius: "12px"
  });

  resultPanel.appendChild(createElement(
    "div",
    "WEERSTANDSWAARDE",
    {
      fontSize: "11px",
      fontWeight: "700",
      letterSpacing: "1px",
      color: "#64748b",
      marginBottom: "7px"
    }
  ));

  const finalValue = createElement("div", "", {
    fontSize: "34px",
    fontWeight: "700",
    color: "#166534"
  });

  resultPanel.appendChild(finalValue);
  section.appendChild(resultPanel);

  // Calculate the resistance from the selected colours
  function updateResistance() {
    const ohms =
      (first.digit * 10 + second.digit) * multiplier.factor;

    finalValue.textContent = formatResistance(ohms);
  }

  updateResistance();

  card.appendChild(section);
}

// ======================================================
// DISPLAY AI PREDICTION
// ======================================================

function renderPrediction(predictions) {

  if (!Array.isArray(predictions) || predictions.length === 0) {
    throw new Error("No predictions returned.");
  }

  const sorted = [...predictions].sort(
    (a, b) => b.probability - a.probability
  );

  const best = sorted[0];

  const className = normaliseClassName(best.className);
  const resistor = RESISTORS[className];

  const card = createElement("div", undefined, {
    width: "100%",
    boxSizing: "border-box",
    marginTop: "14px"
  });

  if (!resistor) {
    card.appendChild(createElement(
      "p",
      "De herkende weerstand kon niet worden vertaald. Controleer je modelklassen.",
      {
        color: "#b45309",
        padding: "12px"
      }
    ));
  } else {
    // AI result is used only to initialise the editable colour code.
    // The user sees only one final resistance value.
    buildManualEditor(card, resistor);
  }

  labelContainer.style.width = "100%";
  labelContainer.style.textAlign = "left";
  labelContainer.replaceChildren(card);
}

// TAKE PHOTO AND ANALYSE

// ---------- CAMERA SHUTTER SOUND ----------

let shutterAudioContext = null;

function playShutterSound() {
  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    if (!shutterAudioContext) {
      shutterAudioContext = new AudioContextClass();
    }

    if (shutterAudioContext.state === "suspended") {
      shutterAudioContext.resume();
    }

    const now = shutterAudioContext.currentTime;

    const oscillator = shutterAudioContext.createOscillator();
    const gain = shutterAudioContext.createGain();

    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(1100, now);
    oscillator.frequency.exponentialRampToValueAtTime(
      500,
      now + 0.07
    );

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    oscillator.connect(gain);
    gain.connect(shutterAudioContext.destination);

    oscillator.start(now);
    oscillator.stop(now + 0.09);

  } catch (error) {
    console.log("Shutter sound unavailable:", error);
  }
}

async function captureAndAnalyze() {
  if (!isRunning || isAnalyzing) return;

  if (
    webcam.readyState < 2 ||
    !webcam.videoWidth ||
    !webcam.videoHeight
  ) {
    captureStatus.textContent =
      "De camera is nog niet klaar. Probeer opnieuw.";
    return;
  }

  isAnalyzing = true;
  captureBtn.disabled = true;
  retakeBtn.disabled = true;
  zoomSelect.disabled = true;

  try {
    capturedCanvas.width = webcam.videoWidth;
    capturedCanvas.height = webcam.videoHeight;

    const context = capturedCanvas.getContext("2d");

    if (!context) {
      throw new Error("Could not create the photo canvas.");
    }
playShutterSound();
    context.drawImage(
      webcam,
      0,
      0,
      capturedCanvas.width,
      capturedCanvas.height
    );

webcamFrameWrapper.style.display = "none";
cameraHint.hidden = true;
capturedCanvas.style.display = "block";

    captureStatus.textContent =
      "Foto genomen. De AI analyseert de weerstand...";

    labelContainer.textContent = "Bezig met analyseren...";

    const predictions = await model.predict(capturedCanvas);
    renderPrediction(predictions);

    captureStatus.textContent =
      "Analyse voltooid. Je kunt de kleurcode hieronder handmatig aanpassen.";

    captureBtn.style.display = "none";
    captureLabel.style.display = "none";
    retakeBtn.style.display = "block";

  } catch (error) {
    console.error("Photo analysis failed:", error);

    captureStatus.textContent =
      `Er ging iets mis tijdens de analyse: ${error.message}`;

    labelContainer.textContent =
      "De foto kon niet worden geanalyseerd. Probeer opnieuw.";

    captureBtn.style.display = "none";
    retakeBtn.style.display = "block";

  } finally {
    isAnalyzing = false;
    retakeBtn.disabled = false;
  }
}

// RETAKE PHOTO

function retakePhoto() {
  if (!isRunning) return;

  capturedCanvas.style.display = "none";
  webcamFrameWrapper.style.display = "block";

  webcam.style.display = originalWebcamDisplay || "block";
  guideFrame.style.display = "block";
  cameraHint.hidden = false;

  captureBtn.style.display = "block";
  captureBtn.disabled = false;
  captureLabel.style.display = "block";

  retakeBtn.style.display = "none";
  retakeBtn.disabled = true;

  zoomSelect.disabled = !zoomRange;

  labelContainer.textContent = "";
  captureStatus.textContent = "Ready for another photo.";
}

// START SCANNER

async function startScanner() {
  startBtn.hidden = true;
  startBtn.disabled = true;

  captureBtn.disabled = true;
  zoomSelect.disabled = true;

  cameraHint.hidden = true;
  webcamFrameWrapper.style.display = "block";

  captureStatus.textContent = "Loading model...";

  try {
    await loadModel();

    captureStatus.textContent = "Opening camera...";

    const track = await openRearCamera();

    isRunning = true;

    detectNativeZoom(track);

    webcamFrameWrapper.style.display = "block";
    capturedCanvas.style.display = "none";
    webcam.style.display = originalWebcamDisplay;

    guideFrame.style.display = "block";
    cameraHint.hidden = false;

    cameraControls.hidden = false;
    captureControls.hidden = false;

    captureBtn.style.display = "block";
    captureBtn.disabled = false;
    captureLabel.style.display = "block";

    retakeBtn.style.display = "none";
    retakeBtn.disabled = true;

    labelContainer.textContent = "";
    captureStatus.textContent = "";

  } catch (error) {
    console.error("Scanner startup failed:", error);

    stopVideoStream();

    isRunning = false;

    guideFrame.style.display = "none";
    cameraHint.hidden = true;

    cameraControls.hidden = true;
    captureControls.hidden = true;

    startBtn.textContent = "Try again";
    startBtn.hidden = false;

    captureBtn.disabled = true;
    zoomSelect.disabled = true;

    captureStatus.textContent =
      `Camera unavailable: ${error.message}`;

  } finally {
    startBtn.disabled = false;
  }
}


// STOP CAMERA
function stopVideoStream() {
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }

  webcam.pause();
  webcam.srcObject = null;
}

function stopScanner() {
  guideFrame.style.display = "none";
  isRunning = false;
  isAnalyzing = false;

  stopVideoStream();

  zoomRange = null;

  startBtn.textContent = "Start";

  captureBtn.disabled = true;
  captureBtn.style.display = "block";

  retakeBtn.disabled = true;
  retakeBtn.style.display = "none";

  zoomSelect.disabled = true;

  capturedCanvas.style.display = "none";
  webcam.style.display = originalWebcamDisplay;

  labelContainer.textContent = "";

  zoomStatus.textContent = "Camera gestopt.";

  captureStatus.textContent =
    "Start de camera opnieuw om een weerstand te scannen.";
}

// BUTTON EVENTS
startBtn.addEventListener("click", () => {
  if (isRunning) {
    stopScanner();
  } else {
    startScanner();
  }
});

captureBtn.addEventListener("click", captureAndAnalyze);
retakeBtn.addEventListener("click", retakePhoto);

window.addEventListener("pagehide", stopScanner);
// Automatically start the scanner when the page opens
startBtn.hidden = true;
startScanner();
