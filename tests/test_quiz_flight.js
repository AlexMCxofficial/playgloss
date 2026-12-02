// Gloss Flight scoring and terminal states. Run: node tests/test_quiz_flight.js
const assert = require("node:assert/strict");
const Flight = require("../web/js/online/quiz-flight");

for (const [score, medal] of [[0, ""], [9, ""], [10, "Bronze"], [19, "Bronze"], [20, "Silver"], [29, "Silver"], [30, "Gold"], [99, "Gold"]]) {
  assert.deepEqual(Flight.outcome(score), { title: "Game Over", medal });
}
assert.deepEqual(Flight.outcome(100), { title: "You Win", medal: "" });

const fall = Flight.createRun(() => 0.5);
for (let step = 0; step < 240; step++) fall.step();
assert.equal(fall.ended, true);
assert.equal(fall.score, 0);

const flight = Flight.createRun(() => 0.5);
for (let step = 0; step < 20_000 && !flight.ended; step++) {
  if (flight.y > 135 && flight.velocity >= 0) flight.flap();
  flight.step();
}
assert.equal(flight.ended, true);
assert.equal(flight.score, 100);
const finalPosition = flight.y;
flight.flap();
flight.step();
assert.equal(flight.y, finalPosition);
assert.equal(flight.score, 100);

console.log("ok  Gloss Flight medal thresholds, collision, and win at 100 gates");
