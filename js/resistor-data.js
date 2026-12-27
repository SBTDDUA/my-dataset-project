
// ======================================================
// RESISTOR LAB — SHARED RESISTOR DATA
// Common nominal values and 4-band colour codes
// ======================================================

(function () {

  const digitColors = [
    { name: "Black", hex: "#171717", digit: 0 },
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

  const firstDigitColors = digitColors.filter(
    color => color.digit !== 0
  );

  const secondDigitColors = [...digitColors];

  const multiplierColors = [
    { name: "Black", hex: "#171717", multiplier: 1 },
    { name: "Brown", hex: "#8B4513", multiplier: 10 },
    { name: "Red", hex: "#D32F2F", multiplier: 100 },
    { name: "Orange", hex: "#F57C00", multiplier: 1000 },
    { name: "Yellow", hex: "#FBC02D", multiplier: 10000 },
    { name: "Green", hex: "#2E8B57", multiplier: 100000 },
    { name: "Blue", hex: "#1976D2", multiplier: 1000000 },
    { name: "Violet", hex: "#7E57C2", multiplier: 10000000 },
    { name: "Grey", hex: "#808080", multiplier: 100000000 },
    { name: "White", hex: "#F5F5F5", multiplier: 1000000000 },
    { name: "Gold", hex: "#D4AF37", multiplier: 0.1 },
    { name: "Silver", hex: "#C0C0C0", multiplier: 0.01 }
  ];

  // Tolerance bands used in the quiz.
  const toleranceColors = [
    { name: "Brown", hex: "#8B4513", tolerance: 1, label: "±1%" },
    { name: "Red", hex: "#D32F2F", tolerance: 2, label: "±2%" },
    { name: "Green", hex: "#2E8B57", tolerance: 0.5, label: "±0.5%" },
    { name: "Blue", hex: "#1976D2", tolerance: 0.25, label: "±0.25%" },
    { name: "Violet", hex: "#7E57C2", tolerance: 0.1, label: "±0.1%" },
    { name: "Grey", hex: "#808080", tolerance: 0.05, label: "±0.05%" },
    { name: "Gold", hex: "#D4AF37", tolerance: 5, label: "±5%" },
    { name: "Silver", hex: "#C0C0C0", tolerance: 10, label: "±10%" }
  ];

  // Curated selection of familiar E12 values.
  // Each value is represented by its 4-band colour code.
  const resistors = [
    { ohms: 100, label: "100 Ω", first: "Brown", second: "Black", multiplier: "Brown" },
    { ohms: 150, label: "150 Ω", first: "Brown", second: "Green", multiplier: "Brown" },
    { ohms: 220, label: "220 Ω", first: "Red", second: "Red", multiplier: "Brown" },
    { ohms: 330, label: "330 Ω", first: "Orange", second: "Orange", multiplier: "Brown" },
    { ohms: 470, label: "470 Ω", first: "Yellow", second: "Violet", multiplier: "Brown" },
    { ohms: 680, label: "680 Ω", first: "Blue", second: "Grey", multiplier: "Brown" },

    { ohms: 1000, label: "1 kΩ", first: "Brown", second: "Black", multiplier: "Red" },
    { ohms: 1500, label: "1.5 kΩ", first: "Brown", second: "Green", multiplier: "Red" },
    { ohms: 2200, label: "2.2 kΩ", first: "Red", second: "Red", multiplier: "Red" },
    { ohms: 3300, label: "3.3 kΩ", first: "Orange", second: "Orange", multiplier: "Red" },
    { ohms: 4700, label: "4.7 kΩ", first: "Yellow", second: "Violet", multiplier: "Red" },
    { ohms: 6800, label: "6.8 kΩ", first: "Blue", second: "Grey", multiplier: "Red" },

    { ohms: 10000, label: "10 kΩ", first: "Brown", second: "Black", multiplier: "Orange" },
    { ohms: 15000, label: "15 kΩ", first: "Brown", second: "Green", multiplier: "Orange" },
    { ohms: 22000, label: "22 kΩ", first: "Red", second: "Red", multiplier: "Orange" },
    { ohms: 33000, label: "33 kΩ", first: "Orange", second: "Orange", multiplier: "Orange" },
    { ohms: 47000, label: "47 kΩ", first: "Yellow", second: "Violet", multiplier: "Orange" },
    { ohms: 68000, label: "68 kΩ", first: "Blue", second: "Grey", multiplier: "Orange" },

    { ohms: 100000, label: "100 kΩ", first: "Brown", second: "Black", multiplier: "Yellow" },
    { ohms: 220000, label: "220 kΩ", first: "Red", second: "Red", multiplier: "Yellow" },
    { ohms: 470000, label: "470 kΩ", first: "Yellow", second: "Violet", multiplier: "Yellow" },
    { ohms: 1000000, label: "1 MΩ", first: "Brown", second: "Black", multiplier: "Green" }
  ];

  window.ResistorQuizData = {
    firstDigitColors,
    secondDigitColors,
    multiplierColors,
    toleranceColors,
    resistors
  };

})();

