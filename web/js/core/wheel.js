// Wheel odds, drawing, and animation. MIT License (see LICENSE).
var Wheel = (function () {
  // id, name, colour, text colour, points, seconds, weight
  var L = [
    ["very-easy","Very Easy","#8bd88b","#000",1,15,500],
    ["easy","Easy","#2e9e44","#fff",2,15,300],
    ["normal","Normal","#f2d024","#000",3,20,200],
    ["hard","Hard","#f28c1c","#000",4,20,150],
    ["very-hard","Very Hard","#e03131","#fff",5,25,100],
    ["extremely-hard","Extremely Hard","#8b1a1a","#fff",8,25,75],
    ["insanely-hard","Insanely Hard","#8e44c9","#fff",10,30,50],
    ["impossible","Impossible (Almost)","#000","#fff",15,30,25]
  ].map(function (a) {
    return { id:a[0], name:a[1], label:a[0]==="impossible"?"Impossible":a[1], color:a[2], ink:a[3], points:a[4], time:a[5], weight:a[6] };
  });
  var S = [["x2","2x",15],["x3","3x",10],["shield","Shield",37.5],["free","Free 5",5],["egg","?",0.01]].map(function (a) {
    return { id:a[0], name:a[1]==="?"?"Easter Egg":a[1], label:a[1], color:"#5b6170", ink:"#fff", weight:a[2] };
  });
  var slices = L.concat(S);
  var extras = PGPower.ids.filter(function (id) { return !PGPower.defaults.includes(id); }).map(function (id) {
    return { id: id, name: PGPower.label(id), label: PGPower.label(id), color: "#5b6170", ink: "#fff", weight: 0 };
  });
  function active(power) {
    if (!power) return slices;
    var chosen = PGPower.enabled(power);
    var rewards = S.slice(0, -1).concat(extras).filter(function (s) { return chosen.includes(s.id); });
    rewards.sort(function (a, b) { return PGPower.ids.indexOf(a.id) - PGPower.ids.indexOf(b.id); });
    return L.concat(rewards, S[S.length - 1]);
  }
  var total = slices.reduce(function (t, s) { return t + s.weight; }, 0);
  var egg = S[S.length - 1];
  var isLevel = function (id) { return L.some(function (lv) { return lv.id === id; }); };

  function eggChance(adv) {
    if (adv && adv.egg === false) return 0;
    var multiplier = adv && adv.eggMultiplier;
    if (!Number.isInteger(multiplier) || multiplier < 1 || multiplier > 1000) multiplier = 1;
    return egg.weight * multiplier / total;
  }

  function eggWeight(adv, normalized, power) {
    var chance = eggChance(adv), ordinaryWeight = active(power).reduce(function (sum, s) {
      return s.id === "egg" ? sum : sum + weight(s, false, normalized ? adv : null, power);
    }, 0);
    // Give the egg its target share while preserving the relative odds of all the other slices.
    return ordinaryWeight * chance / (1 - chance);
  }

  function weight(s, extreme, adv, power) {
    if (s.id === "egg") return eggWeight(adv, !!(adv && adv.weights), power);
    var i = L.findIndex(function (lv) { return lv.id === s.id; });
    if (i < 0 && power && !PGPower.enabled(power).includes(s.id)) return 0;
    if (!adv || !adv.weights) return extreme && i >= 0 ? L[L.length - 1 - i].weight : s.weight; // only the eight levels flip
    var id = extreme && i >= 0 ? L[L.length - 1 - i].id : s.id; // Extreme still flips the levels, the specials never change
    var w = adv.weights[id];
    return typeof w === "number" && isFinite(w) && w > 0 ? w : 0;
  }
  function pick(extreme, adv, power) {
    var choices = active(power);
    var weights = choices.map(function (slice) { return weight(slice, extreme, adv, power); });
    var sum = weights.reduce(function (total, value) { return total + value; }, 0);
    if (!(sum > 0)) return choices[0];
    var draw = Math.random() * sum, last = choices[0];
    for (var i = 0; i < choices.length; i++) {
      if (weights[i] > 0) last = choices[i];
      draw -= weights[i];
      if (draw < 0) return choices[i];
    }
    return last;
  }
  function percent(s, extreme, adv, power) {
    var sum = active(power).reduce(function (t, x) { return t + weight(x, extreme, adv, power); }, 0);
    return sum > 0 ? weight(s, extreme, adv, power) / sum * 100 : 0;
  }

  function eggOdds(adv) {
    var chance = eggChance(adv);
    return chance ? Math.round(1 / chance) : null;
  }

  // The slices to DRAW, with custom level colors applied (looks only: odds, points and seconds never change).
  // levelColors is { levelId: "#rrggbb" }; anything that is not a valid color is ignored.
  function getSlices(levelColors, power) {
    return active(power).map(function (s) {
      var c = isLevel(s.id) ? levelColors && levelColors[s.id] : power && power.colors && power.colors[s.id];
      var label = PGPower.freePoints(s.id, power) > 0 ? PGPower.label(s.id, power) : s.label;
      return Object.assign({}, s, typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? { color: c, ink: ink(c) } : {},
        { label: label, name: PGPower.freePoints(s.id, power) ? label : s.name });
    });
  }

  // Black or white text, whichever has more contrast on this color.
  function ink(hex) {
    var n = parseInt(hex.slice(1), 16);
    var v = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (x) { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); });
    var lum = .2126 * v[0] + .7152 * v[1] + .0722 * v[2];
    return lum > .179 ? "#000" : "#fff";
  }

  var graphics = new WeakMap();
  var standardMs = 4000, quizMs = 2000;

  function draw(element, slices, shortLabels) {
    var state = graphics.get(element) || { angle: 0 };
    var key = JSON.stringify(slices.map(function (slice) { return [slice.id, slice.color, slice.ink, slice.label]; }));
    if (key === state.key) return;
    state.key = key;
    graphics.set(element, state);

    var step = 360 / slices.length, radius = 96;
    function point(angle, r) {
      var t = (angle - 90) * Math.PI / 180;
      return (100 + r * Math.cos(t)).toFixed(2) + " " + (100 + r * Math.sin(t)).toFixed(2);
    }
    var shapes = slices.map(function (slice, index) {
      var angle = (index + 0.5) * step, label = shortLabels ? shortLabels[index] : slice.label;
      var pivot = point(angle, 58), rotation = shortLabels ? 0 : angle > 180 ? angle + 90 : angle - 90;
      return '<path d="M100 100L' + point(index * step, radius) + "A96 96 0 0 1 " +
        point((index + 1) * step, radius) + 'Z" fill="' + slice.color + '" stroke="var(--fg)" stroke-width=".6"/>' +
        '<text transform="translate(' + pivot + ") rotate(" + rotation + ')" text-anchor="middle" ' +
        'dy=".35em" font-size="' + (shortLabels ? 11 : 6.5) + '" fill="' + slice.ink + '">' + label + "</text>";
    });
    element.innerHTML = '<svg viewBox="0 0 200 200" aria-hidden="true">' + shapes.join("") + "</svg>";
  }

  function spin(element, index, count, quiz) {
    var state = graphics.get(element) || { angle: 0 };
    graphics.set(element, state);
    if (!Number.isInteger(index) || index < 0 || index >= count) return 0;
    var reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var duration = reduced ? 0 : quiz ? quizMs : standardMs;
    var curve = quiz ? [0.12, 0.55, 0.13, 1] : [0.15, 0.7, 0.1, 1];
    var from = state.angle, target = (360 - (index + 0.5) * 360 / count) % 360;
    var end = from + (quiz ? 1080 : 1800) + (target - from + 360) % 360;
    var rotate = function (angle) { return "rotate(" + angle + "deg)"; };
    if (state.animation) state.animation.cancel();
    clearTimeout(state.timer);
    element.style.transition = "none";
    element.style.transform = rotate(target);
    state.angle = target;
    if (!duration) return 0;
    var easing = "cubic-bezier(" + curve.join(",") + ")";
    if (typeof element.animate === "function") {
      state.animation = element.animate([{ transform: rotate(from) }, { transform: rotate(end) }], { duration: duration, easing: easing });
      state.animation.onfinish = function () { state.animation = null; };
    } else {
      element.style.transform = rotate(from);
      element.getBoundingClientRect();
      element.style.transition = "transform " + duration + "ms " + easing;
      element.style.transform = rotate(end);
      state.timer = setTimeout(function () {
        element.style.transition = "none";
        element.style.transform = rotate(target);
      }, duration);
    }
    PGAudio.spin(from, end, count, duration / 1000, curve);
    return duration;
  }

  return { slices: slices, total: total, pick: pick, percent: percent, weight: weight, getSlices: getSlices,
    active: active, draw: draw, spin: spin, quizMs: quizMs, eggChance: eggChance, eggOdds: eggOdds, EGG_WEIGHT: 100 * eggChance(null) / (1 - eggChance(null)) };
})();
