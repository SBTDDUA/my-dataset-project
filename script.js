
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
const cameraControls = createElement("div", undefined, {
  display: "flex",
  flexDirection: "column",
  gap: "8px",
  margin: "15px 0"
});

cameraControls.id = "camera-controls";

const zoomLabel = createElement(
  "label",
  "Camera zoom:",
  { fontWeight: "600" }
);

const zoomSelect = document.createElement("select");
zoomSelect.id = "zoom-select";

[1, 2, 3, 4, 5].forEach(value => {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = `${value}×`;
  zoomSelect.appendChild(option);
});

zoomSelect.value = "1";
zoomSelect.disabled = true;

zoomSelect.style.cssText = `
  padding: 12px;
  border-radius: 8px;
  border: 1px solid #ccc;
  font-size: 16px;
  width: 100%;
  background: white;
`;

const zoomStatus = createElement("p", "", {
  fontSize: "13px",
  margin: "0"
});

zoomStatus.id = "zoom-status";
zoomStatus.setAttribute("aria-live", "polite");

cameraControls.append(zoomLabel, zoomSelect, zoomStatus);
startBtn.insertAdjacentElement("afterend", cameraControls);

// PHOTO CONTROLS
const captureControls = createElement("div", undefined, {
  display: "flex",
  flexWrap: "wrap",
  gap: "10px",
  margin: "15px 0"
});

captureControls.id = "capture-controls";

function styleButton(button, background) {
  button.type = "button";
  button.style.cssText = `
    padding: 13px 18px;
    border: none;
    border-radius: 9px;
    background: ${background};
    color: white;
    font-size: 16px;
    font-weight: 600;
    cursor: pointer;
    flex: 1;
  `;
}

const captureBtn = document.createElement("button");
captureBtn.id = "capture-btn";
captureBtn.textContent = "📸 Maak foto";
captureBtn.disabled = true;
styleButton(captureBtn, "#2563eb");

const retakeBtn = document.createElement("button");
retakeBtn.id = "retake-btn";
retakeBtn.textContent = "↻ Opnieuw proberen";
retakeBtn.disabled = true;
retakeBtn.style.display = "none";
styleButton(retakeBtn, "#475569");

captureControls.append(captureBtn, retakeBtn);
cameraControls.insertAdjacentElement("afterend", captureControls);

// CAPTURED PHOTO PREVIEW
const capturedCanvas = document.createElement("canvas");
capturedCanvas.id = "captured-preview";

capturedCanvas.style.cssText = `
  display: none;
  width: 100%;
  max-width: 100%;
  height: auto;
  border-radius: 10px;
  margin-top: 12px;
`;

webcam.insertAdjacentElement("afterend", capturedCanvas);

// STATUS MESSAGE
const captureStatus = createElement("p", "", {
  fontSize: "14px",
  lineHeight: "1.5",
  margin: "10px 0",
  color: "#555"
});

captureStatus.id = "capture-status";
captureStatus.setAttribute("aria-live", "polite");
captureControls.insertAdjacentElement("afterend", captureStatus);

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
    typeof capabilities.zoom.max !== "number"
  ) {
    zoomStatus.textContent =
      "Echte camerazoom wordt niet aangeboden door deze browser.";

    return false;
  }

  zoomRange = capabilities.zoom;

  const min = zoomRange.min;
  const max = zoomRange.max;

  Array.from(zoomSelect.options).forEach(option => {
    const value = Number(option.value);
    option.disabled = value < min || value > max;
  });

  const availableOptions = Array.from(zoomSelect.options)
    .filter(option => !option.disabled);

  if (availableOptions.length === 0) {
    zoomRange = null;
    zoomStatus.textContent =
      "Deze camera biedt niet de gekozen zoomstanden aan.";

    return false;
  }

  const defaultOption = availableOptions.find(
    option => Number(option.value) === 1
  ) || availableOptions[0];

  zoomSelect.value = defaultOption.value;
  zoomSelect.disabled = false;

  zoomStatus.textContent =
    "Echte camerazoom beschikbaar. Kies je gewenste vergroting.";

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

    zoomStatus.textContent =
      `Echte camerazoom ingesteld op ${actualZoom.toFixed(1)}×.`;

  } catch (error) {
    console.error("Hardware zoom failed:", error);

    zoomStatus.textContent =
      "Deze zoomstand kon niet door de camera worden ingesteld.";
  }
}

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
  if (!resistor) return;

  const section = createElement("section", undefined, {
    marginTop: "22px",
    paddingTop: "16px",
    borderTop: "1px solid #e5e7eb"
  });

  section.appendChild(createElement(
    "h3",
    "Pas de kleurcode handmatig aan",
    {
      margin: "0 0 5px",
      fontSize: "18px"
    }
  ));

  section.appendChild(createElement(
    "p",
    "Scroll elke kolom omhoog of omlaag, zoals een slotmachine. De waarde past zich automatisch aan.",
    {
      margin: "0 0 14px",
      fontSize: "13px",
      lineHeight: "1.5",
      color: "#64748b"
    }
  ));

  const wheelsRow = createElement("div", undefined, {
    display: "flex",
    gap: "8px",
    alignItems: "flex-start",
    justifyContent: "space-between"
  });

  section.appendChild(wheelsRow);

  // Start with the colour code suggested by the AI.
  let first = FIRST_DIGIT_COLORS.find(
    c => c.name === resistor.bands[0]
  ) || FIRST_DIGIT_COLORS[0];

  let second = SECOND_DIGIT_COLORS.find(
    c => c.name === resistor.bands[1]
  ) || SECOND_DIGIT_COLORS[0];

  let multiplier = MULTIPLIER_COLORS.find(
    c => c.name === resistor.bands[2]
  ) || MULTIPLIER_COLORS[1];

  // Result panel
  const preview = createElement("div", undefined, {
    marginTop: "16px",
    padding: "13px",
    borderRadius: "10px",
    background: "#f8fafc",
    border: "1px solid #e2e8f0"
  });

  const manualValueTitle = createElement(
    "div",
    "Handmatig ingestelde waarde",
    {
      fontSize: "12px",
      fontWeight: "700",
      color: "#64748b",
      marginBottom: "5px"
    }
  );

  const manualValue = createElement("div", "", {
    fontSize: "27px",
    fontWeight: "700",
    color: "#166534"
  });

  const manualOhms = createElement("div", "", {
    fontSize: "13px",
    color: "#64748b",
    marginTop: "2px"
  });

  const manualBands = createElement("div", undefined, {
    display: "flex",
    gap: "8px",
    marginTop: "14px",
    justifyContent: "space-between"
  });

  const manualNote = createElement("p", "", {
    margin: "12px 0 0",
    fontSize: "12px",
    color: "#64748b",
    lineHeight: "1.5"
  });

  preview.append(
    manualValueTitle,
    manualValue,
    manualOhms,
    manualBands,
    manualNote
  );

  section.appendChild(preview);

  const resetButton = document.createElement("button");
  resetButton.type = "button";
  resetButton.textContent = "↺ Herstel AI-kleurcode";

  resetButton.style.cssText = `
    width: 100%;
    margin-top: 12px;
    padding: 11px;
    border-radius: 8px;
    border: 1px solid #cbd5e1;
    background: white;
    color: #334155;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
  `;

  section.appendChild(resetButton);
  card.appendChild(section);

  let wheels = [];

  // Calculate resistance from the selected colours.
  function updateManualResult() {
    const ohms =
      (first.digit * 10 + second.digit) * multiplier.factor;

    manualValue.textContent = formatResistance(ohms);

    manualOhms.textContent =
      `${new Intl.NumberFormat("nl-BE", {
        maximumFractionDigits: 2
      }).format(ohms)} Ohm`;

    // Display all four bands.
    const selectedBands = [
      first,
      second,
      {
        name: multiplier.name,
        hex: multiplier.hex
      },
      {
        name: "Goud",
        hex: "#D4AF37"
      }
    ];

    manualBands.replaceChildren();

    selectedBands.forEach((band, index) => {
      const bandBox = createElement("div", undefined, {
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        flex: "1",
        minWidth: "0",
        gap: "5px"
      });

      bandBox.appendChild(createElement("div", undefined, {
        width: "100%",
        height: "36px",
        borderRadius: "5px",
        background: band.hex,
        border: "1px solid rgba(0,0,0,0.14)"
      }));

      bandBox.appendChild(createElement("span", band.name, {
        fontSize: "11px",
        fontWeight: "600",
        textAlign: "center"
      }));

      bandBox.appendChild(createElement("span", `Band ${index + 1}`, {
        fontSize: "10px",
        color: "#64748b"
      }));

      manualBands.appendChild(bandBox);
    });

    manualNote.textContent =
      "De vierde band blijft goud (vaste aanname: ±5% tolerantie). " +
      "De handmatige waarde is berekend uit de gekozen kleuren en kan afwijken van de AI-voorspelling hierboven.";
  }

  // First colour wheel: first digit.
  wheels.push(createColorWheel(
    wheelsRow,
    "1e cijfer",
    FIRST_DIGIT_COLORS,
    first.name,
    color => {
      first = color;
      updateManualResult();
    }
  ));

  // Second colour wheel: second digit.
  wheels.push(createColorWheel(
    wheelsRow,
    "2e cijfer",
    SECOND_DIGIT_COLORS,
    second.name,
    color => {
      second = color;
      updateManualResult();
    }
  ));

  // Third colour wheel: multiplier.
  wheels.push(createColorWheel(
    wheelsRow,
    "Vermenigvuldiger",
    MULTIPLIER_COLORS,
    multiplier.name,
    color => {
      multiplier = color;
      updateManualResult();
    }
  ));

  updateManualResult();

  // Restore the original AI colour code.
  resetButton.addEventListener("click", () => {
    wheels[0].setColor(resistor.bands[0], true);
    wheels[1].setColor(resistor.bands[1], true);
    wheels[2].setColor(resistor.bands[2], true);
  });
}

// ======================================================
// DISPLAY AI PREDICTION
// ======================================================

function renderPrediction(predictions) {
  if (!Array.isArray(predictions) || predictions.length === 0) {
    throw new Error("The model returned no predictions.");
  }

  const sorted = [...predictions].sort(
    (a, b) => b.probability - a.probability
  );

  const best = sorted[0];
  const className = normaliseClassName(best.className);
  const resistor = RESISTORS[className];
  const percentage = best.probability * 100;

  const card = createElement("div", undefined, {
    padding: "16px",
    marginTop: "14px",
    borderRadius: "12px",
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    color: "#222"
  });

  card.appendChild(createElement("p", "AI-HERKENNING", {
    fontSize: "11px",
    fontWeight: "700",
    letterSpacing: "1px",
    color: "#777",
    margin: "0 0 8px"
  }));

  card.appendChild(createElement(
    "h2",
    resistor ? resistor.value : best.className,
    {
      fontSize: "32px",
      fontWeight: "700",
      margin: "0 0 6px",
      color: "#166534"
    }
  ));

  if (resistor) {
    card.appendChild(createElement(
      "p",
      `${resistor.ohms.toLocaleString("nl-BE")} Ohm`,
      {
        fontSize: "15px",
        margin: "0 0 16px",
        color: "#666"
      }
    ));
  } else {
    card.appendChild(createElement(
      "p",
      `Onbekende modelklasse: ${best.className}`,
      {
        fontSize: "13px",
        color: "#b45309"
      }
    ));
  }

  card.appendChild(createElement(
    "p",
    `Modelscore: ${percentage.toFixed(1)}%`,
    {
      fontWeight: "600",
      margin: "10px 0 7px"
    }
  ));

  const scoreBackground = createElement("div", undefined, {
    height: "9px",
    background: "#e5e7eb",
    borderRadius: "20px",
    overflow: "hidden"
  });

  scoreBackground.appendChild(createElement("div", undefined, {
    height: "100%",
    width: `${Math.min(100, Math.max(0, percentage))}%`,
    background: percentage >= CONFIDENCE_WARNING_THRESHOLD * 100
      ? "#16a34a"
      : "#d97706",
    borderRadius: "20px"
  }));

  card.appendChild(scoreBackground);

  if (best.probability < CONFIDENCE_WARNING_THRESHOLD) {
    card.appendChild(createElement(
      "p",
      "⚠️ Onzekere herkenning. Controleer de kleurcode eventueel handmatig hieronder.",
      {
        margin: "12px 0",
        padding: "10px",
        background: "#fff7ed",
        borderRadius: "8px",
        color: "#9a3412",
        fontSize: "13px"
      }
    ));
  }

  if (resistor) {
    buildManualEditor(card, resistor);
  } else {
    card.appendChild(createElement(
      "p",
      "Voor deze modelklasse is nog geen startkleurcode ingesteld.",
      {
        fontSize: "13px",
        color: "#b45309"
      }
    ));
  }

  // All AI predictions remain available.
  const details = createElement("details", undefined, {
    marginTop: "20px",
    borderTop: "1px solid #e5e7eb",
    paddingTop: "12px"
  });

  details.appendChild(createElement(
    "summary",
    "Bekijk alle AI-voorspellingen",
    {
      cursor: "pointer",
      fontWeight: "600",
      fontSize: "13px"
    }
  ));

  const predictionList = createElement("div", undefined, {
    marginTop: "12px"
  });

  sorted.forEach(prediction => {
    predictionList.appendChild(createElement(
      "p",
      `${prediction.className}: ${(prediction.probability * 100).toFixed(1)}%`,
      {
        fontSize: "13px",
        margin: "7px 0",
        color: "#555"
      }
    ));
  });

  details.appendChild(predictionList);
  card.appendChild(details);

  labelContainer.replaceChildren(card);
}

// TAKE PHOTO AND ANALYSE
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

    context.drawImage(
      webcam,
      0,
      0,
      capturedCanvas.width,
      capturedCanvas.height
    );

    webcam.style.display = "none";
    capturedCanvas.style.display = "block";

    captureStatus.textContent =
      "Foto genomen. De AI analyseert de weerstand...";

    labelContainer.textContent = "Bezig met analyseren...";

    const predictions = await model.predict(capturedCanvas);
    renderPrediction(predictions);

    captureStatus.textContent =
      "Analyse voltooid. Je kunt de kleurcode hieronder handmatig aanpassen.";

    captureBtn.style.display = "none";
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
  webcam.style.display = originalWebcamDisplay;

  captureBtn.style.display = "block";
  captureBtn.disabled = false;

  retakeBtn.style.display = "none";
  retakeBtn.disabled = true;

  zoomSelect.disabled = !zoomRange;

  labelContainer.textContent = "";

  captureStatus.textContent =
    "Richt je camera op een weerstand en maak een nieuwe foto.";
}

// START SCANNER
async function startScanner() {
  startBtn.disabled = true;
  captureBtn.disabled = true;
  zoomSelect.disabled = true;

  captureStatus.textContent = "AI-model wordt geladen...";

  try {
    await loadModel();

    captureStatus.textContent = "Achtercamera wordt gestart...";

    const track = await openRearCamera();

    isRunning = true;
    startBtn.textContent = "Stop camera";

    detectNativeZoom(track);

    capturedCanvas.style.display = "none";
    webcam.style.display = originalWebcamDisplay;

    captureBtn.style.display = "block";
    captureBtn.disabled = false;

    retakeBtn.style.display = "none";
    retakeBtn.disabled = true;

    labelContainer.textContent = "";

    captureStatus.textContent =
      "Camera klaar! Stel je weerstand scherp en druk op Maak foto.";

  } catch (error) {
    console.error("Scanner startup failed:", error);

    stopVideoStream();

    isRunning = false;
    startBtn.textContent = "Start";

    captureBtn.disabled = true;
    zoomSelect.disabled = true;

    captureStatus.textContent =
      `Camera kon niet worden gestart: ${error.message}`;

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
