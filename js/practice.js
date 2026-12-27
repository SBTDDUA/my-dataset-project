
// ======================================================
// RESISTOR LAB — PRACTICE QUIZ
// Random 4-band resistor questions
// ======================================================

(function () {

  document.addEventListener("DOMContentLoaded", initQuiz);

  function initQuiz() {

    const DATA = window.ResistorQuizData;

    // Check whether the required files were loaded.
    if (!DATA || typeof window.createColorWheel !== "function") {
      showError("Quiz files could not be loaded. Please check the script paths.");
      return;
    }

    const questionNumber = document.getElementById("question-number");
    const questionText = document.getElementById("question-text");
    const questionInstructions = document.getElementById("question-instructions");
    const wheelGrid = document.getElementById("wheel-grid");
    const checkButton = document.getElementById("check-answer-btn");
    const nextButton = document.getElementById("next-question-btn");
    const feedback = document.getElementById("quiz-feedback");

    if (
      !questionNumber ||
      !questionText ||
      !questionInstructions ||
      !wheelGrid ||
      !checkButton ||
      !nextButton ||
      !feedback
    ) {
      showError("Some quiz elements are missing from practice.html.");
      return;
    }

    const PLACEHOLDER = {
      name: "Choose",
      hex: "#CBD5E1"
    };

let currentQuestion = null;
let wheels = [];
let questionCount = 0;

// Randomised deck of resistor values
let resistorDeck = [];

// Remember the first two bands of the previous question
let previousDigitPair = null;
    
    let hasChecked = false;

    // --------------------------------------------------
    // RANDOM QUESTION GENERATOR
    // --------------------------------------------------

    
// --------------------------------------------------
// RANDOM QUESTION GENERATOR
// Each resistor appears once per shuffled round.
// The first two digit bands must change every time.
// --------------------------------------------------

function randomItem(array) {
  return array[Math.floor(Math.random() * array.length)];
}

// Fisher-Yates shuffle
function shuffleArray(array) {
  const shuffled = [...array];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    [shuffled[i], shuffled[j]] =
      [shuffled[j], shuffled[i]];
  }

  return shuffled;
}

// Identify the two significant digit bands.
function getDigitPair(resistor) {
  return `${resistor.first}|${resistor.second}`;
}

// Create a shuffled deck where adjacent resistors
// never have the same first AND second digit bands.
function buildResistorDeck(previousPair) {

  // Group resistors by their first two colour bands.
  const grouped = new Map();

  DATA.resistors.forEach(resistor => {

    const key = getDigitPair(resistor);

    if (!grouped.has(key)) {
      grouped.set(key, []);
    }

    grouped.get(key).push(resistor);

  });

  // Shuffle the resistors inside each group.
  const groups = Array.from(grouped.entries()).map(
    ([key, items]) => ({
      key,
      items: shuffleArray(items)
    })
  );

  const failedStates = new Set();

  // Find a valid random order of colour-band groups.
  function findGroupOrder(counts, previousIndex) {

    const remaining = counts.reduce(
      (sum, count) => sum + count,
      0
    );

    if (remaining === 0) {
      return [];
    }

    const state = `${counts.join(",")}|${previousIndex}`;

    if (failedStates.has(state)) {
      return null;
    }

    // Never choose the group from the previous question.
    let candidates = counts
      .map((count, index) => ({ count, index }))
      .filter(item =>
        item.count > 0 &&
        item.index !== previousIndex
      );

    // Randomise choices, while prioritising larger groups.
    candidates = shuffleArray(candidates);

    candidates.sort((a, b) => b.count - a.count);

    for (const candidate of candidates) {

      counts[candidate.index]--;

      const rest = findGroupOrder(
        counts,
        candidate.index
      );

      counts[candidate.index]++;

      if (rest !== null) {
        return [candidate.index, ...rest];
      }
    }

    failedStates.add(state);

    return null;
  }

  // Also avoid matching the last question of the previous round.
  const previousIndex = groups.findIndex(
    group => group.key === previousPair
  );

  const groupOrder = findGroupOrder(
    groups.map(group => group.items.length),
    previousIndex
  );

  if (groupOrder === null) {
    throw new Error(
      "Could not create a valid random resistor sequence."
    );
  }

  // Build the final deck.
  const remainingItems = groups.map(
    group => [...group.items]
  );

  return groupOrder.map(groupIndex =>
    remainingItems[groupIndex].pop()
  );
}

// Select the next question.
function generateQuestion() {

  // Create a new shuffled round when the deck is empty.
  if (resistorDeck.length === 0) {
    resistorDeck = buildResistorDeck(previousDigitPair);
  }

  // Every resistor is used once per round.
  const resistor = resistorDeck.shift();

  // Remember its first two digit bands.
  previousDigitPair = getDigitPair(resistor);

  // Tolerance is independently randomised.
  const tolerance = randomItem(DATA.toleranceColors);

  return {
    resistor,
    tolerance,
    key: `${resistor.ohms}-${tolerance.name}`
  };
}

    // --------------------------------------------------
    // EXPECTED ANSWER
    // --------------------------------------------------

    function getExpectedColours(question) {

      const resistor = question.resistor;

      return [
        DATA.firstDigitColors.find(
          colour => colour.name === resistor.first
        ),

        DATA.secondDigitColors.find(
          colour => colour.name === resistor.second
        ),

        DATA.multiplierColors.find(
          colour => colour.name === resistor.multiplier
        ),

        question.tolerance
      ];
    }

    // --------------------------------------------------
    // CREATE A NEW QUESTION
    // --------------------------------------------------

    function newQuestion() {

      questionCount++;

      currentQuestion = generateQuestion();

      hasChecked = false;

      const resistor = currentQuestion.resistor;
      const tolerance = currentQuestion.tolerance;

      questionNumber.textContent =
        `Question ${questionCount}`;

      questionText.textContent =
        `Which 4-band colour code represents ${resistor.label} with ${tolerance.label} tolerance?`;

      questionInstructions.textContent =
        "Choose the first digit, second digit, multiplier and tolerance.";

      feedback.textContent = "";
      feedback.className = "quiz-feedback";

      checkButton.disabled = false;
checkButton.hidden = false;
checkButton.textContent = "Check answer";
    

      nextButton.hidden = true;

      wheelGrid.replaceChildren();
      wheels = [];

      // Create four independent colour wheels.
      const wheelDefinitions = [
        {
          title: "Digit 1",
          options: DATA.firstDigitColors
        },
        {
          title: "Digit 2",
          options: DATA.secondDigitColors
        },
        {
          title: "Multiplier",
          options: DATA.multiplierColors
        },
        {
          title: "Tolerance",
          options: DATA.toleranceColors
        }
      ];

      wheelDefinitions.forEach(definition => {

        const options = [
          PLACEHOLDER,
          ...definition.options
        ];

        const wheel = window.createColorWheel(
          wheelGrid,
          definition.title,
          options,
          () => {

            // Changing a wheel clears its previous result.
            if (hasChecked) {
              feedback.textContent =
                "Answer changed. Check again to see whether it is correct.";

              feedback.className = "quiz-feedback neutral";

              checkButton.disabled = false;
              checkButton.textContent = "Check again";
            }

          }
        );

        wheels.push(wheel);

      });

    }

    // --------------------------------------------------
    // CHECK THE FOUR COLOURS
    // --------------------------------------------------

    function checkAnswer() {

      if (!currentQuestion || wheels.length !== 4) return;

      const expected = getExpectedColours(currentQuestion);

      let correctCount = 0;

      wheels.forEach((wheel, index) => {

        const selected = wheel.getSelected();

        const isCorrect =
          selected &&
          selected.name === expected[index].name;

        if (isCorrect) {
          correctCount++;
          wheel.setStatus("correct");
        } else {
          wheel.setStatus("wrong");
        }

      });

      hasChecked = true;

      // Allow the user to continue after checking.
      nextButton.hidden = false;

      if (correctCount === 4) {

        feedback.textContent =
          "Excellent! All four colour bands are correct. Well done!";

        feedback.className = "quiz-feedback success";

        checkButton.disabled = true;

        nextButton.textContent = "Next resistor →";

      } else {

        feedback.textContent =
          `${correctCount} out of 4 bands correct. ` +
          "Green wheels are correct. Adjust only the red wheels and try again.";

        feedback.className = "quiz-feedback partial";

        checkButton.disabled = false;
        checkButton.textContent = "Check again";

        nextButton.textContent = "Next resistor →";

      }

    }

    // --------------------------------------------------
    // ERROR MESSAGE
    // --------------------------------------------------

    function showError(message) {

      const feedbackElement =
        document.getElementById("quiz-feedback");

      if (feedbackElement) {
        feedbackElement.textContent = message;
        feedbackElement.className = "quiz-feedback partial";
      }

      console.error(message);
    }

    // --------------------------------------------------
    // BUTTON EVENTS
    // --------------------------------------------------

    checkButton.addEventListener("click", checkAnswer);

    nextButton.addEventListener("click", newQuestion);

    // Start the quiz immediately.
    newQuestion();

  }

})();
