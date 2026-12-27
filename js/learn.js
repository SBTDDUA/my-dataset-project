
// ======================================================
// RESISTOR LAB — LEARNING MODULE
// Tabs, interactive colour codes and image fallbacks
// ======================================================

document.addEventListener("DOMContentLoaded", function () {

  // --------------------------------------------------
  // CHAPTER NAVIGATION
  // --------------------------------------------------

  const tabs = document.querySelectorAll(".learn-tab");
  const panels = document.querySelectorAll(".learn-panel");

  tabs.forEach(tab => {

    tab.addEventListener("click", () => {

      const selectedTab = tab.dataset.tab;

      tabs.forEach(button => {
        const active = button === tab;

        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", String(active));
      });

      panels.forEach(panel => {
        const active = panel.id === `panel-${selectedTab}`;

        panel.classList.toggle("active", active);
        panel.hidden = !active;
      });

    });

  });

  // --------------------------------------------------
  // COLOUR CODE EXAMPLES
  // --------------------------------------------------

  const examples = {

    4: {
      result: "4.7 kΩ ±5%",
      bands: [
        {
          name: "Yellow",
          hex: "#FBC02D",
          role: "First significant digit",
          detail: "Yellow represents the number 4."
        },
        {
          name: "Violet",
          hex: "#7E57C2",
          role: "Second significant digit",
          detail: "Violet represents the number 7."
        },
        {
          name: "Red",
          hex: "#D32F2F",
          role: "Multiplier",
          detail: "Red means multiply by 100."
        },
        {
          name: "Gold",
          hex: "#D4AF37",
          role: "Tolerance",
          detail: "Gold represents a tolerance of ±5%."
        }
      ],
      guide: [
        "Yellow = 4",
        "Violet = 7",
        "Red = ×100",
        "Gold = ±5%"
      ]
    },

    5: {
      result: "4.70 kΩ ±1%",
      bands: [
        {
          name: "Yellow",
          hex: "#FBC02D",
          role: "First significant digit",
          detail: "Yellow represents the number 4."
        },
        {
          name: "Violet",
          hex: "#7E57C2",
          role: "Second significant digit",
          detail: "Violet represents the number 7."
        },
        {
          name: "Black",
          hex: "#171717",
          role: "Third significant digit",
          detail: "Black represents the number 0."
        },
        {
          name: "Brown",
          hex: "#8B4513",
          role: "Multiplier",
          detail: "Brown means multiply by 10."
        },
        {
          name: "Brown",
          hex: "#8B4513",
          role: "Tolerance",
          detail: "Brown represents a tolerance of ±1%."
        }
      ],
      guide: [
        "Yellow – Violet – Black = 470",
        "Brown = ×10",
        "Brown = ±1%"
      ]
    },

    6: {
      result: "4.70 kΩ ±1% · 50 ppm/°C",
      bands: [
        {
          name: "Yellow",
          hex: "#FBC02D",
          role: "First significant digit",
          detail: "Yellow represents the number 4."
        },
        {
          name: "Violet",
          hex: "#7E57C2",
          role: "Second significant digit",
          detail: "Violet represents the number 7."
        },
        {
          name: "Black",
          hex: "#171717",
          role: "Third significant digit",
          detail: "Black represents the number 0."
        },
        {
          name: "Brown",
          hex: "#8B4513",
          role: "Multiplier",
          detail: "Brown means multiply by 10."
        },
        {
          name: "Brown",
          hex: "#8B4513",
          role: "Tolerance",
          detail: "Brown represents a tolerance of ±1%."
        },
        {
          name: "Red",
          hex: "#D32F2F",
          role: "Temperature coefficient",
          detail: "Red represents 50 ppm/°C."
        }
      ],
      guide: [
        "Yellow – Violet – Black = 470",
        "Brown = ×10",
        "Brown = ±1%",
        "Red = 50 ppm/°C"
      ]
    }

  };

  const resistorBody = document.getElementById("resistor-body");
  const bandDetail = document.getElementById("band-detail");
  const exampleResult = document.getElementById("example-result");
  const bandGuide = document.getElementById("band-guide-content");
  const bandButtons = document.querySelectorAll(".band-count-btn");

  // --------------------------------------------------
  // DISPLAY A COLOUR CODE EXAMPLE
  // --------------------------------------------------

  function showBandExample(count) {

    const example = examples[count];

    if (!example || !resistorBody) return;

    resistorBody.replaceChildren();

    exampleResult.textContent = example.result;

    bandDetail.textContent =
      "Tap a colour band to see what it represents.";

    // Adapt spacing for the number of bands.
    const spacing = count === 6 ? "5px" : "9px";
    resistorBody.style.gap = spacing;

    // Draw the resistor bands.
    example.bands.forEach((band, index) => {

      const bandButton = document.createElement("button");

      bandButton.type = "button";
      bandButton.className = "demo-band";

      bandButton.style.backgroundColor = band.hex;

      bandButton.setAttribute(
        "aria-label",
        `Band ${index + 1}: ${band.name}`
      );

      bandButton.title = `${band.name} — ${band.role}`;

      bandButton.addEventListener("click", () => {

        resistorBody
          .querySelectorAll(".demo-band")
          .forEach(button => {
            button.classList.remove("selected-band");
          });

        bandButton.classList.add("selected-band");

        bandDetail.textContent =
          `Band ${index + 1} · ${band.role}: ${band.detail}`;

      });

      resistorBody.appendChild(bandButton);

    });

    // Explain the example in short steps.
    bandGuide.replaceChildren();

    example.guide.forEach((line, index) => {

      const guideItem = document.createElement("div");
      guideItem.className = "guide-item";

      const number = document.createElement("span");
      number.className = "guide-number";
      number.textContent = index + 1;

      const text = document.createElement("span");
      text.textContent = line;

      guideItem.append(number, text);
      bandGuide.appendChild(guideItem);

    });

  }

  // Band count buttons.
  bandButtons.forEach(button => {

    button.addEventListener("click", () => {

      const count = button.dataset.bandCount;

      bandButtons.forEach(other => {
        other.classList.toggle("active", other === button);
      });

      showBandExample(count);

    });

  });

  // Initial example: 4 bands.
  showBandExample(4);

  // --------------------------------------------------
  // COLOUR DIGIT REFERENCE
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

  const colourGrid =
    document.getElementById("colour-reference-grid");

  if (colourGrid) {

    digitColours.forEach(colour => {

      const item = document.createElement("div");
      item.className = "colour-reference-item";

      const swatch = document.createElement("span");
      swatch.className = "reference-swatch";
      swatch.style.backgroundColor = colour.hex;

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

    function showFallback() {
      image.hidden = true;

      const fallback = image.nextElementSibling;

      if (fallback) {
        fallback.hidden = false;
      }
    }

    image.addEventListener("error", showFallback);

    // Also check images that already failed to load.
    if (image.complete && image.naturalWidth === 0) {
      showFallback();
    }

  });

});
