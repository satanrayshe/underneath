# Underneath

A right answer can hide a wrong idea. Underneath is a small web app that asks three things for every question (your answer, your reason, and how sure you are) and then reports which right answers were understood, which were guessed, and which named misconceptions are sitting under the rest.

**Live:** https://satanrayshe.github.io/underneath/

![The report: quiz score next to what was understood](docs/report.png)

## The problem

A mark for a correct answer treats three students the same:

- one who understands,
- one who guessed,
- one who used a rule that happens to work on this question and will fail on the next.

Take "Which is larger, 0.45 or 0.6?". A student who answers 0.6 because "shorter decimals are always larger" gets the mark. The same rule tells them 0.3 is larger than 0.35. An answer-only quiz cannot see the difference, so the idea survives until it costs them later.

## What it does

**For a learner**

- Three built-in diagnostics of six questions each: forces and motion, fractions and decimals, chance.
- Each question has three tiers: answer, reason, confidence. Nothing is marked until the end.
- The report puts two numbers side by side: what a quiz would have reported, and how many answers were right, for a sound reason, with confidence.
- Each misconception found gets a card: the learner's own words, why the idea is tempting, what holds up instead, a new question to check it, and where the idea is documented.
- Three of the cards include a small experiment to run against your own prediction: a puck on ice with adjustable friction, a decimal comparer, and a coin flipper that counts what follows five heads in a row.

**For a teacher**

- Students send a short result code from the end of their report. Paste the codes into the teacher page to see which misconceptions the class shares, how each question split, and each student's quiz score next to their understood count.
- A "sample class" button fills the page with generated data so the view can be explored without students. It is labelled as sample data.
- Load your own question set from a JSON file. The file is validated before it is accepted. `examples/template.json` is a starting point.

Everything runs in the browser. There is no server, no account and no analytics. Result codes contain only the set id, the choices made and an optional nickname.

## How responses are classified

| Answer | Reason | Confidence | Reported as |
| --- | --- | --- | --- |
| right | right | sure | Understood |
| right | right | guessing | Right, but guessed |
| right | wrong | any | Right answer, wrong reason |
| wrong | right | any | Right reason, wrong answer |
| wrong | wrong | sure | Misconception |
| wrong | wrong | guessing | Not learned yet |

"Sure" means fairly sure or certain. The quiz score counts the first three rows; only the first counts as understood.

Wrong answers and wrong reasons are tagged with the misconception they express. Every misconception in the built-in sets is tested by at least two questions. It is reported as *strong* evidence when chosen with confidence on two or more questions, *likely* when chosen with confidence once or while guessing twice, and *possible* when chosen once while guessing.

The format is the three-tier diagnostic test from science education research: answer plus reason (Treagust, 1988) with a confidence tier to separate a held belief from a lack of knowledge (Hasan, Bagayoko & Kelley, 1999; Peşman & Eryılmaz, 2010).

## Question sets

| Set | Misconceptions it looks for | Based on |
| --- | --- | --- |
| Forces and motion | motion needs a force; heavier things fall faster; the bigger or more active object pushes harder | Clement (1982); Halloun & Hestenes (1985); Hestenes, Wells & Swackhamer (1992) |
| Fractions and decimals | a longer decimal is larger; a shorter decimal is larger; multiplying makes bigger; a fraction is two separate whole numbers | Resnick et al. (1989); Fischbein et al. (1985); Ni & Zhou (2005) |
| Chance | it is due; it is all chance so everything is equally likely; random results should look random | Tversky & Kahneman (1974); Lecoutre (1992) |

Full references are in each file under `data/` and on the Method page of the app.

### Writing your own set

A set is one JSON file:

```json
{
  "id": "my-set",
  "title": "Seasons",
  "misconceptions": {
    "closer-in-summer": {
      "name": "Summer happens when Earth is closer to the Sun",
      "belief": "What the learner believes.",
      "tempting": "Why it is attractive. (optional)",
      "actually": "What holds up instead.",
      "source": "Where it is documented. (optional)",
      "check": { "stem": "A new question", "options": [{ "text": "...", "correct": true, "feedback": "..." }, { "text": "...", "feedback": "..." }] }
    }
  },
  "items": [
    {
      "id": "why-summer",
      "stem": "Why is it warmer in summer than in winter?",
      "answers": [
        { "text": "Earth is closer to the Sun in summer.", "m": "closer-in-summer" },
        { "text": "Your half of Earth is tilted towards the Sun.", "correct": true }
      ],
      "reasons": [
        { "text": "Sunlight arrives more directly and for longer each day.", "correct": true },
        { "text": "The nearer you are to something hot, the hotter you get.", "m": "closer-in-summer" }
      ]
    }
  ]
}
```

Rules checked on load: exactly one correct option in each tier, every `m` points at a defined misconception, every misconception is used, item ids are unique. An untagged wrong option can carry a `note` that is shown in the report.

## Limits

- Six questions are a first screen. They point at an idea; they do not prove it.
- A multiple-choice reason tier can only offer the ideas its author thought of.
- The built-in questions were written for this project and modelled on published findings. They have not been validated the way a research instrument is (student interviews, reliability statistics), and the app has not yet been trialled with a class.
- Confidence is self-reported.

## Run it locally

Requires Node 20 or newer. There are no dependencies to install.

```
npm start     # serves the app at http://127.0.0.1:5173/
npm test      # 32 tests: scoring logic, result codes, class aggregation, content checks
```

The app is plain HTML, CSS and ES modules with no build step, so any static host works.

## Layout

```
index.html          page shell
css/styles.css      styles, including print
js/engine.js        classification, summaries, result codes, set validation (no DOM)
js/app.js           views and routing
js/sims.js          the three experiments
js/sample.js        deterministic sample class
data/*.json         built-in question sets
examples/           template for a custom set
tests/              node:test suites
```

## References

- Clement, J. (1982). Students' preconceptions in introductory mechanics. *American Journal of Physics, 50*(1), 66-71.
- Fischbein, E., Deri, M., Nello, M. S., & Marino, M. S. (1985). The role of implicit models in solving verbal problems in multiplication and division. *Journal for Research in Mathematics Education, 16*(1), 3-17.
- Halloun, I. A., & Hestenes, D. (1985). Common sense concepts about motion. *American Journal of Physics, 53*(11), 1056-1065.
- Hasan, S., Bagayoko, D., & Kelley, E. L. (1999). Misconceptions and the Certainty of Response Index (CRI). *Physics Education, 34*(5), 294-299.
- Hestenes, D., Wells, M., & Swackhamer, G. (1992). Force Concept Inventory. *The Physics Teacher, 30*(3), 141-158.
- Lecoutre, M.-P. (1992). Cognitive models and problem spaces in "purely random" situations. *Educational Studies in Mathematics, 23*(6), 557-568.
- Ni, Y., & Zhou, Y.-D. (2005). Teaching and learning fraction and rational numbers: The origins and implications of whole number bias. *Educational Psychologist, 40*(1), 27-52.
- Peşman, H., & Eryılmaz, A. (2010). Development of a three-tier test to assess misconceptions about simple electric circuits. *The Journal of Educational Research, 103*(3), 208-222.
- Resnick, L. B., Nesher, P., Leonard, F., Magone, M., Omanson, S., & Peled, I. (1989). Conceptual bases of arithmetic errors: The case of decimal fractions. *Journal for Research in Mathematics Education, 20*(1), 8-27.
- Treagust, D. F. (1988). Development and use of diagnostic tests to evaluate students' misconceptions in science. *International Journal of Science Education, 10*(2), 159-169.
- Tversky, A., & Kahneman, D. (1974). Judgment under uncertainty: Heuristics and biases. *Science, 185*(4157), 1124-1131.

## Licence

MIT
