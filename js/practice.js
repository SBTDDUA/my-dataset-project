// ======================================================
// OHM — FOUR-BAND RESISTOR QUIZ
// Random resistor questions, shuffled colour wheels,
// answer reveal and individual wheel feedback.
// ======================================================

(function () {
  document.addEventListener("DOMContentLoaded", initQuiz);

  function initQuiz() {
    const DATA = window.ResistorQuizData;

    if (!DATA || typeof window.createColorWheel !== "function") {
      showError("Quiz files could not be loaded. Check the script paths and refresh the page.");
      return;
    }

    const questionNumber = document.getElementById("question-number");
    const questionText = document.getElementById("question-text");
    const questionInstructions = document.getElementById("question-instructions");
    const wheelGrid = document.getElementById("wheel-grid");
    const checkButton = document.getElementById("check-answer-btn");
    const showAnswerButton = document.getElementById("show-answer-btn");
    const nextButton = document.getElementById("next-question-btn");
    const answerReveal = document.getElementById("answer-reveal");
    const feedback = document.getElementById("quiz-feedback");

    if (
      !questionNumber ||
      !questionText ||
      !questionInstructions ||
      !wheelGrid ||
      !checkButton ||
      !showAnswerButton ||
      !nextButton ||
      !answerReveal ||
      !feedback
    ) {
      showError("Some quiz elements are missing from practice.html.");
      return;
    }

    let currentQuestion = null;
    let wheels = [];
    let questionCount = 0;
    let resistorDeck = [];
    let previousDigitPair = null;
    let hasChecked = false;
    let hasRevealedAnswer = false;

    function randomItem(array) {
      return array[Math.floor(Math.random() * array.length)];
    }

    // Fisher-Yates shuffle. Returns a new array without changing source data.
    function shuffleArray(array) {
      const shuffled = [...array];

      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      return shuffled;
    }

    function getDigitPair(resistor) {
      return `${resistor.first}|${resistor.second}`;
    }

    // Every resistor appears once per round, with no identical adjacent
    // pair of significant digit bands.
    function buildResistorDeck(previousPair) {
      const grouped = new Map();

      DATA.resistors.forEach(resistor => {
        const key = getDigitPair(resistor);
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(resistor);
      });

      const groups = Array.from(grouped.entries()).map(([key, items]) => ({
        key,
        items: shuffleArray(items)
      }));

      const failedStates = new Set();

      function findGroupOrder(counts, previousIndex) {
        const remaining = counts.reduce((sum, count) => sum + count, 0);
        if (remaining === 0) return [];

        const state = `${counts.join(",")}|${previousIndex}`;
        if (failedStates.has(state)) return null;

        let candidates = counts
          .map((count, index) => ({ count, index }))
          .filter(item => item.count > 0 && item.index !== previousIndex);

        candidates = shuffleArray(candidates);
        candidates.sort((a, b) => b.count - a.count);

        for (const candidate of candidates) {
          counts[candidate.index]--;

          const rest = findGroupOrder(counts, candidate.index);

          counts[candidate.index]++;

          if (rest !== null) {
            return [candidate.index, ...rest];
          }
        }

        failedStates.add(state);
        return null;
      }

      const previousIndex = groups.findIndex(group => group.key === previousPair);
      const groupOrder = findGroupOrder(
        groups.map(group => group.items.length),
        previousIndex
      );

      if (groupOrder === null) {
        throw new Error("Could not create a valid random resistor sequence.");
      }

      const remainingItems = groups.map(group => [...group.items]);
      return groupOrder.map(groupIndex => remainingItems[groupIndex].pop());
    }

    function generateQuestion() {
      if (resistorDeck.length === 0) {
        resistorDeck = buildResistorDeck(previousDigitPair);
      }

      const resistor = resistorDeck.shift();
      previousDigitPair = getDigitPair(resistor);

      // Tolerance is randomised independently from the resistor value.
      const tolerance = randomItem(DATA.toleranceColors);

      return {
        resistor,
        tolerance
      };
    }

    function getExpectedColours(question) {
      const resistor = question.resistor;

      return [
        DATA.firstDigitColors.find(colour => colour.name === resistor.first),
        DATA.secondDigitColors.find(colour => colour.name === resistor.second),
        DATA.multiplierColors.find(colour => colour.name === resistor.multiplier),
        question.tolerance
      ];
    }

    function createElement(tag, className, text) {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== undefined) element.textContent = text;
      return element;
    }

    function clearAnswerReveal() {
      answerReveal.replaceChildren();
      answerReveal.hidden = true;
      hasRevealedAnswer = false;
      showAnswerButton.disabled = false;
      showAnswerButton.textContent = "Show answer";
    }

    function renderAnswer() {
      if (!currentQuestion) return;

      const expected = getExpectedColours(currentQuestion);
      const labels = ["Band 1", "Band 2", "Multiplier", "Tolerance"];

      answerReveal.replaceChildren();

      const title = createElement("h3", "answer-reveal-title", "Correct colour code");
      answerReveal.appendChild(title);

      const row = createElement("div", "answer-reveal-grid");

      expected.forEach((colour, index) => {
        const item = createElement("div", "answer-reveal-item");
        const label = createElement("span", "answer-reveal-band", labels[index]);
        const swatch = createElement("span", "answer-reveal-swatch");
        swatch.style.setProperty("--answer-colour", colour.hex);
        swatch.setAttribute("aria-label", colour.name);
        const name = createElement("span", "answer-reveal-name", colour.name);
        const detailText = index === 3 ? colour.label : "";
        const detail = createElement("span", "answer-reveal-detail", detailText);

        item.append(label, swatch, name);
        if (detailText) item.appendChild(detail);
        row.appendChild(item);
      });

      answerReveal.appendChild(row);
      answerReveal.hidden = false;
      hasRevealedAnswer = true;
      showAnswerButton.disabled = true;
      showAnswerButton.textContent = "Answer shown";
      nextButton.hidden = false;

      feedback.textContent = "Answer revealed. Compare the four bands with your selections.";
      feedback.className = "quiz-feedback neutral";
    }

    function newQuestion() {
      questionCount++;
      currentQuestion = generateQuestion();
      hasChecked = false;

      const resistor = currentQuestion.resistor;
      const tolerance = currentQuestion.tolerance;

      questionNumber.textContent = `Question ${questionCount}`;
      questionText.textContent =
        `Which 4-band colour code represents ${resistor.label} with ${tolerance.label} tolerance?`;

      questionInstructions.textContent =
        "Adjust the four colour wheels to build the correct code.";

      feedback.textContent = "";
      feedback.className = "quiz-feedback";
      clearAnswerReveal();

      checkButton.disabled = false;
      checkButton.hidden = false;
      checkButton.textContent = "Check answer";
      nextButton.hidden = true;
      nextButton.textContent = "Next resistor";

      wheelGrid.replaceChildren();
      wheels = [];

      const expected = getExpectedColours(currentQuestion);

      const wheelDefinitions = [
        { title: "Band 1", options: DATA.firstDigitColors },
        { title: "Band 2", options: DATA.secondDigitColors },
        { title: "Multiplier", options: DATA.multiplierColors },
        { title: "Tolerance", options: DATA.toleranceColors }
      ];

      wheelDefinitions.forEach((definition, index) => {
        // Each wheel gets its own random colour order for every question.
        const shuffledOptions = shuffleArray(definition.options);

        // Start on a random incorrect colour. This avoids giving away
        // the answer through a fixed starting position.
        const incorrectOptions = shuffledOptions.filter(
          option => option.name !== expected[index].name
        );
        const startingColour = randomItem(incorrectOptions);
        const initialIndex = shuffledOptions.findIndex(
          option => option.name === startingColour.name
        );

        const wheel = window.createColorWheel(
          wheelGrid,
          definition.title,
          shuffledOptions,
          () => {
            if (hasChecked) {
              feedback.textContent =
                "Selection changed. Check your answer again.";
              feedback.className = "quiz-feedback neutral";
              checkButton.disabled = false;
              checkButton.textContent = "Check again";
            }
          },
          initialIndex
        );

        wheels.push(wheel);
      });
    }

    function checkAnswer() {
      if (!currentQuestion || wheels.length !== 4) return;

      const expected = getExpectedColours(currentQuestion);
      let correctCount = 0;

      wheels.forEach((wheel, index) => {
        const selected = wheel.getSelected();
        const isCorrect = selected && selected.name === expected[index].name;

        if (isCorrect) {
          correctCount++;
          wheel.setStatus("correct");
        } else {
          wheel.setStatus("wrong");
        }
      });

      hasChecked = true;
      nextButton.hidden = false;

      if (correctCount === 4) {
        feedback.textContent =
          "All four bands are correct. Well done!";
        feedback.className = "quiz-feedback success";
        checkButton.disabled = true;
        checkButton.textContent = "Correct";
      } else {
        feedback.textContent =
          `${correctCount} of 4 bands correct. Green wheels are correct; adjust the red wheels and try again.`;
        feedback.className = "quiz-feedback partial";
        checkButton.disabled = false;
        checkButton.textContent = "Check again";
      }
    }

    function showError(message) {
      const feedbackElement = document.getElementById("quiz-feedback");
      if (feedbackElement) {
        feedbackElement.textContent = message;
        feedbackElement.className = "quiz-feedback partial";
      }
      console.error(message);
    }

    checkButton.addEventListener("click", checkAnswer);
    showAnswerButton.addEventListener("click", renderAnswer);
    nextButton.addEventListener("click", newQuestion);

    newQuestion();
  }
})();
