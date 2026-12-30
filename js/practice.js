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
    const modeButtons = Array.from(document.querySelectorAll("[data-quiz-mode]"));
    const modeLabel = document.getElementById("quiz-mode-label");
    const reverseCodeDisplay = document.getElementById("reverse-code-display");
    const reverseCodeBands = document.getElementById("reverse-code-bands");
    const reverseAnswerArea = document.getElementById("reverse-answer-area");
    const resistanceAnswerInput = document.getElementById("resistance-answer-input");
    const resistanceAnswerUnit = document.getElementById("resistance-answer-unit");

    if (
      !questionNumber ||
      !questionText ||
      !questionInstructions ||
      !wheelGrid ||
      !checkButton ||
      !showAnswerButton ||
      !nextButton ||
      !answerReveal ||
      !feedback ||
      !modeButtons.length ||
      !modeLabel ||
      !reverseCodeDisplay ||
      !reverseCodeBands ||
      !reverseAnswerArea ||
      !resistanceAnswerInput ||
      !resistanceAnswerUnit
    ) {
      showError("Some quiz elements are missing from practice.html.");
      return;
    }

    let currentQuestion = null;
    let currentMode = "build";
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

    function formatResistance(ohms) {
      const formatted = new Intl.NumberFormat("en-GB", {
        maximumFractionDigits: 2
      });

      if (ohms >= 1000000) return `${formatted.format(ohms / 1000000)} MΩ`;
      if (ohms >= 1000) return `${formatted.format(ohms / 1000)} kΩ`;
      return `${formatted.format(ohms)} Ω`;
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

    function renderQuestionBands(expected) {
      const labels = ["Band 1", "Band 2", "Multiplier", "Tolerance"];
      reverseCodeBands.replaceChildren();

      expected.forEach((colour, index) => {
        const item = createElement("div", "reverse-code-band");
        const label = createElement("span", "reverse-code-label", labels[index]);
        const swatch = createElement("span", "reverse-code-swatch");
        swatch.style.setProperty("--reverse-band-colour", colour.hex);
        swatch.setAttribute("aria-label", colour.name);
        item.append(label, swatch);
        reverseCodeBands.appendChild(item);
      });
    }

    function renderAnswer() {
      if (!currentQuestion) return;

      answerReveal.replaceChildren();

      if (currentMode === "read") {
        const title = createElement("h3", "answer-reveal-title", "Correct resistance value");
        const value = createElement(
          "p",
          "reverse-answer-reveal-value",
          formatResistance(currentQuestion.resistor.ohms)
        );
        answerReveal.append(title, value);
        feedback.textContent = "Answer revealed. Compare it with your result.";
      } else {
        const expected = getExpectedColours(currentQuestion);
        const labels = ["Band 1", "Band 2", "Multiplier", "Tolerance"];
        const title = createElement("h3", "answer-reveal-title", "Correct colour code");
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

        answerReveal.append(title, row);
        feedback.textContent = "Answer revealed. Compare the four bands with your selections.";
      }

      answerReveal.hidden = false;
      hasRevealedAnswer = true;
      showAnswerButton.disabled = true;
      showAnswerButton.textContent = "Answer shown";
      nextButton.hidden = false;
      feedback.className = "quiz-feedback neutral";
    }

    function newQuestion() {
      questionCount++;
      currentQuestion = generateQuestion();
      hasChecked = false;

      const resistor = currentQuestion.resistor;
      const tolerance = currentQuestion.tolerance;
      const expected = getExpectedColours(currentQuestion);

      questionNumber.textContent = `Question ${questionCount}`;
      feedback.textContent = "";
      feedback.className = "quiz-feedback";
      clearAnswerReveal();

      checkButton.disabled = false;
      checkButton.hidden = false;
      checkButton.textContent = "Check answer";
      nextButton.hidden = true;
      nextButton.textContent = "Next resistor";

      if (currentMode === "build") {
        modeLabel.textContent = "VALUE TO COLOUR CODE";
        questionText.textContent =
          `Which 4-band colour code represents ${resistor.label} with ${tolerance.label} tolerance?`;
        questionInstructions.textContent =
          "Adjust the four colour wheels to build the correct code.";

        wheelGrid.hidden = false;
        reverseCodeDisplay.hidden = true;
        reverseAnswerArea.hidden = true;
        reverseCodeBands.replaceChildren();
        resistanceAnswerInput.value = "";
        resistanceAnswerUnit.value = "1";

        wheelGrid.replaceChildren();
        wheels = [];

        const wheelDefinitions = [
          { title: "Band 1", options: DATA.firstDigitColors },
          { title: "Band 2", options: DATA.secondDigitColors },
          { title: "Multiplier", options: DATA.multiplierColors },
          { title: "Tolerance", options: DATA.toleranceColors }
        ];

        wheelDefinitions.forEach((definition, index) => {
          const shuffledOptions = shuffleArray(definition.options);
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
                feedback.textContent = "Selection changed. Check your answer again.";
                feedback.className = "quiz-feedback neutral";
                checkButton.disabled = false;
                checkButton.textContent = "Check again";
              }
            },
            initialIndex
          );

          wheels.push(wheel);
        });
      } else {
        modeLabel.textContent = "COLOUR CODE TO VALUE";
        questionText.textContent = "What resistance value does this colour code represent?";
        questionInstructions.textContent =
          "Read the four bands, enter the nominal resistance and select its unit.";

        wheelGrid.hidden = true;
        reverseCodeDisplay.hidden = false;
        reverseAnswerArea.hidden = false;
        renderQuestionBands(expected);
        resistanceAnswerInput.value = "";
        resistanceAnswerUnit.value = "1";
        wheels = [];
      }
    }

    function checkAnswer() {
      if (!currentQuestion) return;

      if (currentMode === "read") {
        const enteredValue = Number(resistanceAnswerInput.value);
        const unitMultiplier = Number(resistanceAnswerUnit.value);

        if (
          resistanceAnswerInput.value.trim() === "" ||
          !Number.isFinite(enteredValue) ||
          enteredValue < 0 ||
          !Number.isFinite(unitMultiplier)
        ) {
          feedback.textContent = "Enter a valid resistance value and choose its unit.";
          feedback.className = "quiz-feedback partial";
          return;
        }

        const enteredOhms = enteredValue * unitMultiplier;
        const expectedOhms = currentQuestion.resistor.ohms;
        const isCorrect = Math.abs(enteredOhms - expectedOhms) < Math.max(0.0001, expectedOhms * 0.000001);

        hasChecked = true;
        nextButton.hidden = false;

        if (isCorrect) {
          feedback.textContent = "Correct resistance value. Well done!";
          feedback.className = "quiz-feedback success";
          checkButton.disabled = true;
          checkButton.textContent = "Correct";
        } else {
          feedback.textContent = "That value is not quite right. Check the colour bands and try again.";
          feedback.className = "quiz-feedback partial";
          checkButton.disabled = false;
          checkButton.textContent = "Check again";
        }
        return;
      }

      if (wheels.length !== 4) return;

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
        feedback.textContent = "All four bands are correct. Well done!";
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

    function switchMode(nextMode) {
      if (nextMode !== "build" && nextMode !== "read") return;
      if (currentMode === nextMode) return;

      currentMode = nextMode;
      modeButtons.forEach(button => {
        const isActive = button.dataset.quizMode === currentMode;
        button.classList.toggle("active", isActive);
        button.setAttribute("aria-pressed", String(isActive));
      });

      resistorDeck = [];
      previousDigitPair = null;
      questionCount = 0;
      newQuestion();
    }

    function onReverseAnswerChanged() {
      if (!hasChecked) return;
      feedback.textContent = "Answer changed. Check it again.";
      feedback.className = "quiz-feedback neutral";
      checkButton.disabled = false;
      checkButton.textContent = "Check again";
    }

    modeButtons.forEach(button => {
      button.addEventListener("click", () => switchMode(button.dataset.quizMode));
    });
    resistanceAnswerInput.addEventListener("input", onReverseAnswerChanged);
    resistanceAnswerUnit.addEventListener("change", onReverseAnswerChanged);
    checkButton.addEventListener("click", checkAnswer);
    showAnswerButton.addEventListener("click", renderAnswer);
    nextButton.addEventListener("click", newQuestion);

    newQuestion();
  }
})();
