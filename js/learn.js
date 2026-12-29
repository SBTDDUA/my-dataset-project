// ======================================================
// OHM — LEARNING MODULE
// Interactive colour codes, band guide and image fallbacks
// ======================================================

document.addEventListener("DOMContentLoaded", () => {

  // --------------------------------------------------
  // CHAPTER NAVIGATION
  // --------------------------------------------------

  const tabs = document.querySelectorAll(".learn-tab");
  const panels = document.querySelectorAll(".learn-panel");

  function activateTab(tab) {
    if (!tab) return;

    const targetId = `panel-${tab.dataset.tab}`;
    const targetPanel = document.getElementById(targetId);

    if (!targetPanel) {
      console.error("Learning panel not found:", targetId);
      return;
    }

    tabs.forEach(button => {
      const active = button === tab;

      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });

    panels.forEach(panel => {
      const active = panel === targetPanel;

      panel.classList.toggle("active", active);
      panel.hidden = !active;
      panel.style.display = active ? "block" : "none";
    });
  }

  // Switch tabs when clicked.
  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      activateTab(tab);
    });
  });

  // Synchronise the selected tab and its panel on page load.
  const initialTab =
    document.querySelector(".learn-tab.active") || tabs[0];

  activateTab(initialTab);


  // --------------------------------------------------
  // INTERACTIVE COLOUR CODE EXAMPLES
  // --------------------------------------------------
  const examples = {
    4: {
      result: "4.7 kΩ ±5%",
      bands: [
        { name: "Yellow", hex: "#FBC02D", role: "First significant digit", detail: "Yellow represents the number 4." },
        { name: "Violet", hex: "#7E57C2", role: "Second significant digit", detail: "Violet represents the number 7." },
        { name: "Red", hex: "#D32F2F", role: "Multiplier", detail: "Red means multiply by 100." },
        { name: "Gold", hex: "#D4AF37", role: "Tolerance", detail: "Gold represents a tolerance of ±5%." }
      ],
      guide: [
        "Yellow = 4 · First significant digit",
        "Violet = 7 · Second significant digit",
        "Red = ×100 · Multiplier",
        "Gold = ±5% · Tolerance"
      ]
    },
    5: {
      result: "4.70 kΩ ±1%",
      bands: [
        { name: "Yellow", hex: "#FBC02D", role: "First significant digit", detail: "Yellow represents the number 4." },
        { name: "Violet", hex: "#7E57C2", role: "Second significant digit", detail: "Violet represents the number 7." },
        { name: "Black", hex: "#171717", role: "Third significant digit", detail: "Black represents the number 0." },
        { name: "Brown", hex: "#8B4513", role: "Multiplier", detail: "Brown means multiply by 10." },
        { name: "Brown", hex: "#8B4513", role: "Tolerance", detail: "Brown represents a tolerance of ±1%." }
      ],
      guide: [
        "Yellow = 4 · First significant digit",
        "Violet = 7 · Second significant digit",
        "Black = 0 · Third significant digit",
        "Brown = ×10 · Multiplier",
        "Brown = ±1% · Tolerance"
      ]
    },
    6: {
      result: "4.70 kΩ ±1% · 50 ppm/°C",
      bands: [
        { name: "Yellow", hex: "#FBC02D", role: "First significant digit", detail: "Yellow represents the number 4." },
        { name: "Violet", hex: "#7E57C2", role: "Second significant digit", detail: "Violet represents the number 7." },
        { name: "Black", hex: "#171717", role: "Third significant digit", detail: "Black represents the number 0." },
        { name: "Brown", hex: "#8B4513", role: "Multiplier", detail: "Brown means multiply by 10." },
        { name: "Brown", hex: "#8B4513", role: "Tolerance", detail: "Brown represents a tolerance of ±1%." },
        { name: "Red", hex: "#D32F2F", role: "Temperature coefficient", detail: "50 ppm/°C means the resistance changes by about 50 parts per million of its nominal value for every 1°C change in temperature." }
      ],
      guide: [
        "Yellow = 4 · First significant digit",
        "Violet = 7 · Second significant digit",
        "Black = 0 · Third significant digit",
        "Brown = ×10 · Multiplier",
        "Brown = ±1% · Tolerance",
        "Red = 50 ppm/°C · Temperature coefficient"
      ]
    }
  };

  const resistorBody = document.getElementById("resistor-body");
  const bandDetail = document.getElementById("band-detail");
  const exampleResult = document.getElementById("example-result");
  const bandGuide = document.getElementById("band-guide-content");
  const bandButtons = [...document.querySelectorAll(".band-count-btn")];

  function showBandExample(count) {
    const example = examples[count];
    if (!example || !resistorBody || !bandDetail || !exampleResult || !bandGuide) return;

    resistorBody.replaceChildren();
    resistorBody.classList.remove("bands-4", "bands-5", "bands-6");
    resistorBody.classList.add(`bands-${count}`);
    resistorBody.dataset.bandCount = String(count);

    exampleResult.textContent = example.result;
    bandDetail.textContent = "Select a colour band to see its function.";

    example.bands.forEach((band, index) => {
      const bandButton = document.createElement("button");
      bandButton.type = "button";
      bandButton.className = "demo-band";
      bandButton.style.setProperty("--band-colour", band.hex);
      bandButton.setAttribute("aria-label", `Band ${index + 1}: ${band.name}`);
      bandButton.title = `${band.name} — ${band.role}`;
      bandButton.setAttribute("aria-pressed", "false");

      bandButton.addEventListener("click", () => {
        resistorBody.querySelectorAll(".demo-band").forEach(button => {
          button.classList.remove("selected-band");
          button.setAttribute("aria-pressed", "false");
        });

        bandButton.classList.add("selected-band");
        bandButton.setAttribute("aria-pressed", "true");
        bandDetail.textContent = `Band ${index + 1} · ${band.role}: ${band.detail}`;
      });

      resistorBody.appendChild(bandButton);
    });

    bandGuide.replaceChildren();
    example.guide.forEach((line, index) => {
      const item = document.createElement("div");
      item.className = "guide-item";

      const number = document.createElement("span");
      number.className = "guide-number";
      number.textContent = String(index + 1);

      const text = document.createElement("span");
      text.className = "guide-text";
      text.textContent = line;

      item.append(number, text);
      bandGuide.appendChild(item);
    });
  }

  bandButtons.forEach(button => {
    button.addEventListener("click", () => {
      const count = Number(button.dataset.bandCount);

      bandButtons.forEach(other => {
        const active = other === button;
        other.classList.toggle("active", active);
        other.setAttribute("aria-pressed", String(active));
      });

      showBandExample(count);
    });
  });

  showBandExample(4);

  // --------------------------------------------------
  // COLOUR DIGIT REFERENCE
  // Keep the existing ten-colour reference and values.
  // --------------------------------------------------
  const digitColours = [
    { name: "Black", hex: "#171717", value: "0" },
    { name: "Brown", hex: "#8B4513", value: "1" },
    { name: "Red", hex: "#D32F2F", value: "2" },
    { name: "Orange", hex: "#F57C00", value: "3" },
    { name: "Yellow", hex: "#FBC02D", value: "4" },
    { name: "Green", hex: "#2E8B57", value: "5" },
    { name: "Blue", hex: "#1976D2", value: "6" },
    { name: "Violet", hex: "#7E57C2", value: "7" },
    { name: "Grey", hex: "#808080", value: "8" },
    { name: "White", hex: "#F5F5F5", value: "9" }
  ];

  const colourGrid = document.getElementById("colour-reference-grid");
  if (colourGrid) {
    colourGrid.replaceChildren();

    digitColours.forEach(colour => {
      const item = document.createElement("div");
      item.className = "colour-reference-item";

      const swatch = document.createElement("span");
      swatch.className = "reference-swatch";
      swatch.style.backgroundColor = colour.hex;
      swatch.setAttribute("aria-hidden", "true");

      const name = document.createElement("span");
      name.textContent = colour.name;

      const value = document.createElement("strong");
      value.textContent = colour.value;

      item.append(swatch, name, value);
      colourGrid.appendChild(item);
    });
  }

  // --------------------------------------------------
  // IMAGE FALLBACKS
  // --------------------------------------------------
  document.querySelectorAll(".type-photo img").forEach(image => {
    const showFallback = () => {
      image.hidden = true;
      const fallback = image.nextElementSibling;
      if (fallback) fallback.hidden = false;
    };

    image.addEventListener("error", showFallback);
    if (image.complete && image.naturalWidth === 0) showFallback();
  });
});
